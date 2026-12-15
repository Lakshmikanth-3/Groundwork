use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked},
};

use crate::{
    constants::*,
    error::ErrorCode,
    price_note::{read_price_note, tokens_for_usd},
    state::*,
};

// ---------------------------------------------------------------- config

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,
    /// Only the program's upgrade authority (the deployer) may set the admin and price signer,
    /// so nobody can front-run initialization after a deploy.
    #[account(
        seeds = [crate::ID.as_ref()],
        bump,
        seeds::program = anchor_lang::solana_program::bpf_loader_upgradeable::ID,
        constraint = program_data.upgrade_authority_address == Some(admin.key()) @ ErrorCode::Unauthorized,
    )]
    pub program_data: Account<'info, ProgramData>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_config(
    ctx: Context<InitializeConfig>,
    price_signer: Pubkey,
    max_price_age_secs: i64,
    dispute_window_secs: i64,
) -> Result<()> {
    require!(max_price_age_secs > 0 && dispute_window_secs >= 0, ErrorCode::InvalidJob);
    ctx.accounts.config.set_inner(Config {
        admin: ctx.accounts.admin.key(),
        price_signer,
        max_price_age_secs,
        dispute_window_secs,
        bump: ctx.bumps.config,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
}

pub fn handle_update_config(
    ctx: Context<UpdateConfig>,
    price_signer: Pubkey,
    max_price_age_secs: i64,
    dispute_window_secs: i64,
) -> Result<()> {
    require!(max_price_age_secs > 0 && dispute_window_secs >= 0, ErrorCode::InvalidJob);
    let config = &mut ctx.accounts.config;
    config.price_signer = price_signer;
    config.max_price_age_secs = max_price_age_secs;
    config.dispute_window_secs = dispute_window_secs;
    Ok(())
}

// ---------------------------------------------------------------- create_job

#[derive(Accounts)]
#[instruction(job_id: u64)]
pub struct CreateJob<'info> {
    #[account(mut)]
    pub poster: Signer<'info>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = mint, token::authority = poster, token::token_program = token_program)]
    pub poster_token_account: InterfaceAccount<'info, TokenAccount>,
    #[account(
        init,
        payer = poster,
        space = 8 + Job::INIT_SPACE,
        seeds = [JOB_SEED, poster.key().as_ref(), &job_id.to_le_bytes()],
        bump
    )]
    pub job: Account<'info, Job>,
    #[account(
        init,
        payer = poster,
        associated_token::mint = mint,
        associated_token::authority = job,
        associated_token::token_program = token_program
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[allow(clippy::too_many_arguments)]
pub fn handle_create_job(
    ctx: Context<CreateJob>,
    job_id: u64,
    usd_price_micro: u64,
    tokens_per_slot: u64,
    slots: u16,
    deadline: i64,
    geo_commit: [u8; 32],
    proof_type: ProofType,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    require!(usd_price_micro > 0 && tokens_per_slot > 0 && slots > 0, ErrorCode::InvalidJob);
    require!(deadline > now, ErrorCode::InvalidJob);

    let deposit = tokens_per_slot.checked_mul(slots as u64).ok_or(ErrorCode::Overflow)?;
    let decimals = ctx.accounts.mint.decimals;

    transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.poster_token_account.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.poster.to_account_info(),
            },
        ),
        deposit,
        decimals,
    )?;

    ctx.accounts.job.set_inner(Job {
        poster: ctx.accounts.poster.key(),
        mint: ctx.accounts.mint.key(),
        job_id,
        usd_price_micro,
        tokens_per_slot,
        slots_total: slots,
        slots_taken: 0,
        slots_paid: 0,
        open_claims: 0,
        deadline,
        geo_commit,
        proof_type,
        decimals,
        bump: ctx.bumps.job,
    });
    Ok(())
}

// ---------------------------------------------------------------- accept_slot

#[derive(Accounts)]
#[instruction(identity: Pubkey)]
pub struct AcceptSlot<'info> {
    #[account(mut)]
    pub worker: Signer<'info>,
    #[account(mut)]
    pub job: Account<'info, Job>,
    /// Seeded by identity: a second claim on the same job by the same Seeker
    /// (same SGT mint) fails because this account already exists.
    #[account(
        init,
        payer = worker,
        space = 8 + Claim::INIT_SPACE,
        seeds = [CLAIM_SEED, job.key().as_ref(), identity.as_ref()],
        bump
    )]
    pub claim: Account<'info, Claim>,
    /// The worker's Seeker Genesis Token account, when the worker has one.
    /// Its mint must then be the first remaining account.
    pub sgt_token_account: Option<InterfaceAccount<'info, TokenAccount>>,
    pub system_program: Program<'info, System>,
}

pub fn handle_accept_slot(ctx: Context<AcceptSlot>, identity: Pubkey) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let worker = ctx.accounts.worker.key();
    let job = &mut ctx.accounts.job;
    require!(now <= job.deadline, ErrorCode::DeadlinePassed);
    require!(job.slots_taken < job.slots_total, ErrorCode::NoSlotsLeft);

    let sgt_verified = match &ctx.accounts.sgt_token_account {
        Some(sgt) => {
            require_keys_eq!(sgt.owner, worker, ErrorCode::InvalidSgtAccount);
            require!(sgt.amount == 1, ErrorCode::InvalidSgtAccount);
            require_keys_eq!(sgt.mint, identity, ErrorCode::InvalidIdentity);
            // Without this, anyone could mint their own "Seeker" tokens and take every slot.
            let mint = ctx.remaining_accounts.first().ok_or(ErrorCode::InvalidIdentity)?;
            require_genuine_sgt(mint, &identity)?;
            true
        }
        None => {
            require_keys_eq!(identity, worker, ErrorCode::InvalidIdentity);
            false
        }
    };

    job.slots_taken = job.slots_taken.checked_add(1).ok_or(ErrorCode::Overflow)?;
    ctx.accounts.claim.set_inner(Claim {
        job: job.key(),
        worker,
        identity,
        sgt_verified,
        status: ClaimStatus::Accepted,
        photo_hash: [0; 32],
        accepted_at: now,
        submitted_at: 0,
        paid_tokens: 0,
        paid_price_e12: 0,
        bump: ctx.bumps.claim,
    });
    Ok(())
}

/// A Token-2022 mint whose mint authority is Solana Mobile's.
fn require_genuine_sgt(mint: &AccountInfo, identity: &Pubkey) -> Result<()> {
    require_keys_eq!(*mint.key, *identity, ErrorCode::InvalidIdentity);
    require_keys_eq!(*mint.owner, anchor_spl::token_2022::ID, ErrorCode::InvalidIdentity);
    // Mint layout starts with COption<Pubkey> mint_authority: 4-byte tag, then the key.
    let data = mint.try_borrow_data()?;
    require!(
        data.len() >= 36 && data[0..4] == [1, 0, 0, 0] && data[4..36] == SGT_MINT_AUTHORITY.to_bytes(),
        ErrorCode::InvalidIdentity
    );
    Ok(())
}

// ---------------------------------------------------------------- submit_claim

#[derive(Accounts)]
pub struct SubmitClaim<'info> {
    pub worker: Signer<'info>,
    #[account(mut)]
    pub job: Account<'info, Job>,
    #[account(mut, has_one = job, has_one = worker)]
    pub claim: Account<'info, Claim>,
}

pub fn handle_submit_claim(ctx: Context<SubmitClaim>, photo_hash: [u8; 32]) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let job = &mut ctx.accounts.job;
    let claim = &mut ctx.accounts.claim;
    require!(now <= job.deadline, ErrorCode::DeadlinePassed);
    require!(claim.status == ClaimStatus::Accepted, ErrorCode::InvalidClaimState);
    claim.photo_hash = photo_hash;
    claim.submitted_at = now;
    claim.status = ClaimStatus::Submitted;
    job.open_claims = job.open_claims.checked_add(1).ok_or(ErrorCode::Overflow)?;
    Ok(())
}

// ---------------------------------------------------------------- approve / dispute

#[derive(Accounts)]
pub struct PosterReview<'info> {
    pub poster: Signer<'info>,
    #[account(mut, has_one = poster)]
    pub job: Account<'info, Job>,
    #[account(mut, has_one = job)]
    pub claim: Account<'info, Claim>,
}

pub fn handle_approve(ctx: Context<PosterReview>) -> Result<()> {
    let claim = &mut ctx.accounts.claim;
    require!(claim.status == ClaimStatus::Submitted, ErrorCode::InvalidClaimState);
    claim.status = ClaimStatus::Approved;
    Ok(())
}

pub fn handle_dispute(ctx: Context<PosterReview>) -> Result<()> {
    let claim = &mut ctx.accounts.claim;
    require!(claim.status == ClaimStatus::Submitted, ErrorCode::InvalidClaimState);
    // open_claims is unchanged: the poster cannot refund these tokens while the claim is reviewed.
    claim.status = ClaimStatus::UnderReview;
    claim.submitted_at = Clock::get()?.unix_timestamp;
    Ok(())
}

// ---------------------------------------------------------------- resolve_dispute

#[derive(Accounts)]
pub struct ResolveDispute<'info> {
    /// The reviewer is the config admin.
    pub admin: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub job: Account<'info, Job>,
    #[account(mut, has_one = job)]
    pub claim: Account<'info, Claim>,
}

pub fn handle_resolve_dispute(ctx: Context<ResolveDispute>, pay_worker: bool) -> Result<()> {
    let job = &mut ctx.accounts.job;
    let claim = &mut ctx.accounts.claim;
    require!(claim.status == ClaimStatus::UnderReview, ErrorCode::InvalidClaimState);
    if pay_worker {
        claim.status = ClaimStatus::Approved; // settle pays it
    } else {
        claim.status = ClaimStatus::Rejected;
        job.open_claims = job.open_claims.checked_sub(1).ok_or(ErrorCode::Overflow)?;
    }
    emit!(DisputeResolved { job: job.key(), worker: claim.worker, pay_worker });
    Ok(())
}

#[event]
pub struct DisputeResolved {
    pub job: Pubkey,
    pub worker: Pubkey,
    pub pay_worker: bool,
}

// ---------------------------------------------------------------- release_after_timeout

#[derive(Accounts)]
pub struct ReleaseAfterTimeout<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    pub job: Account<'info, Job>,
    #[account(mut, has_one = job)]
    pub claim: Account<'info, Claim>,
}

pub fn handle_release_after_timeout(ctx: Context<ReleaseAfterTimeout>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let claim = &mut ctx.accounts.claim;
    let window = ctx.accounts.config.dispute_window_secs;
    // An unanswered claim waits one window; a disputed one waits for the reviewer first.
    let (wait, too_early) = match claim.status {
        ClaimStatus::Submitted => (window, ErrorCode::DisputeWindowOpen),
        ClaimStatus::UnderReview => {
            (window.checked_mul(REVIEW_WINDOWS).ok_or(ErrorCode::Overflow)?, ErrorCode::ReviewWindowOpen)
        }
        _ => return err!(ErrorCode::InvalidClaimState),
    };
    let opens_at = claim.submitted_at.checked_add(wait).ok_or(ErrorCode::Overflow)?;
    if now < opens_at {
        return Err(too_early.into());
    }
    claim.status = ClaimStatus::Approved;
    Ok(())
}

// ---------------------------------------------------------------- settle

#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, has_one = mint, has_one = poster)]
    pub job: Account<'info, Job>,
    #[account(mut, has_one = job, has_one = worker)]
    pub claim: Account<'info, Claim>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = job,
        associated_token::token_program = token_program
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    /// CHECK: checked against claim.worker by has_one.
    pub worker: UncheckedAccount<'info>,
    #[account(
        init_if_needed,
        payer = payer,
        associated_token::mint = mint,
        associated_token::authority = worker,
        associated_token::token_program = token_program
    )]
    pub worker_token_account: InterfaceAccount<'info, TokenAccount>,
    /// CHECK: checked against job.poster by has_one.
    pub poster: UncheckedAccount<'info>,
    #[account(
        init_if_needed,
        payer = payer,
        associated_token::mint = mint,
        associated_token::authority = poster,
        associated_token::token_program = token_program
    )]
    pub poster_token_account: InterfaceAccount<'info, TokenAccount>,
    /// CHECK: the company wallet that collects the platform fee.
    #[account(address = config.admin)]
    pub treasury: UncheckedAccount<'info>,
    /// `dup`: the company wallet may also be the worker or the poster of a job.
    #[account(
        init_if_needed,
        dup,
        payer = payer,
        associated_token::mint = mint,
        associated_token::authority = treasury,
        associated_token::token_program = token_program
    )]
    pub treasury_token_account: InterfaceAccount<'info, TokenAccount>,
    /// CHECK: address-constrained to the instructions sysvar.
    #[account(address = solana_sdk_ids::sysvar::instructions::ID)]
    pub instructions_sysvar: UncheckedAccount<'info>,
    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_settle(ctx: Context<Settle>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let config = &ctx.accounts.config;
    let job_key = ctx.accounts.job.key();

    let note = read_price_note(&ctx.accounts.instructions_sysvar.to_account_info(), &config.price_signer)?;
    require_keys_eq!(note.job, job_key, ErrorCode::PriceNoteMismatch);
    require_keys_eq!(note.mint, ctx.accounts.job.mint, ErrorCode::PriceNoteMismatch);
    require!(
        note.timestamp <= now + MAX_FUTURE_SKEW_SECS && now - note.timestamp <= config.max_price_age_secs,
        ErrorCode::StalePriceNote
    );
    require!(ctx.accounts.claim.status == ClaimStatus::Approved, ErrorCode::InvalidClaimState);

    let job = &ctx.accounts.job;
    let payout = tokens_for_usd(job.usd_price_micro, note.price_e12, job.decimals)?;
    require!(payout <= job.tokens_per_slot, ErrorCode::PayoutAboveCap);
    let surplus = job.tokens_per_slot - payout;
    // Split the dollar payout: the platform fee to the company, the rest to the worker.
    let fee = (payout as u128 * PLATFORM_FEE_BPS as u128 / 10_000) as u64;
    let worker_gets = payout - fee;

    let poster = job.poster;
    let id_bytes = job.job_id.to_le_bytes();
    let seeds: &[&[u8]] = &[JOB_SEED, poster.as_ref(), &id_bytes, &[job.bump]];
    let signer = &[seeds];
    let decimals = job.decimals;

    let a = &ctx.accounts;
    for (to, amount) in [
        (a.worker_token_account.to_account_info(), worker_gets),
        (a.treasury_token_account.to_account_info(), fee),
        (a.poster_token_account.to_account_info(), surplus),
    ] {
        if amount == 0 {
            continue;
        }
        transfer_checked(
            CpiContext::new_with_signer(
                a.token_program.key(),
                TransferChecked {
                    from: a.vault.to_account_info(),
                    mint: a.mint.to_account_info(),
                    to,
                    authority: a.job.to_account_info(),
                },
                signer,
            ),
            amount,
            decimals,
        )?;
    }

    let claim = &mut ctx.accounts.claim;
    claim.status = ClaimStatus::Paid;
    claim.paid_tokens = worker_gets;
    claim.paid_price_e12 = note.price_e12;

    let job = &mut ctx.accounts.job;
    job.slots_paid = job.slots_paid.checked_add(1).ok_or(ErrorCode::Overflow)?;
    job.open_claims = job.open_claims.checked_sub(1).ok_or(ErrorCode::Overflow)?;

    emit!(Settled { job: job_key, worker: claim.worker, payout: worker_gets, fee, surplus, price_e12: note.price_e12 });
    Ok(())
}

#[event]
pub struct Settled {
    pub job: Pubkey,
    pub worker: Pubkey,
    pub payout: u64,
    pub fee: u64,
    pub surplus: u64,
    pub price_e12: u64,
}

// ---------------------------------------------------------------- refund_unclaimed

#[derive(Accounts)]
pub struct RefundUnclaimed<'info> {
    pub poster: Signer<'info>,
    #[account(mut, has_one = poster, has_one = mint)]
    pub job: Account<'info, Job>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = job,
        associated_token::token_program = token_program
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, token::mint = mint, token::authority = poster, token::token_program = token_program)]
    pub poster_token_account: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_refund_unclaimed(ctx: Context<RefundUnclaimed>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let job = &ctx.accounts.job;
    require!(now > job.deadline, ErrorCode::DeadlineNotPassed);

    // Keep tokens for claims still waiting on approval or settlement.
    let reserved = job.tokens_per_slot.checked_mul(job.open_claims as u64).ok_or(ErrorCode::Overflow)?;
    let refund = ctx.accounts.vault.amount.saturating_sub(reserved);
    require!(refund > 0, ErrorCode::NothingToRefund);

    let poster = job.poster;
    let id_bytes = job.job_id.to_le_bytes();
    let seeds: &[&[u8]] = &[JOB_SEED, poster.as_ref(), &id_bytes, &[job.bump]];
    transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.vault.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.poster_token_account.to_account_info(),
                authority: ctx.accounts.job.to_account_info(),
            },
            &[seeds],
        ),
        refund,
        job.decimals,
    )?;
    Ok(())
}
