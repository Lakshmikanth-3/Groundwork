pub mod constants;
pub mod error;
pub mod instructions;
pub mod price_note;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ");

#[program]
pub mod groundwork {
    use super::*;

    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        price_signer: Pubkey,
        max_price_age_secs: i64,
        dispute_window_secs: i64,
    ) -> Result<()> {
        handle_initialize_config(ctx, price_signer, max_price_age_secs, dispute_window_secs)
    }

    pub fn update_config(
        ctx: Context<UpdateConfig>,
        price_signer: Pubkey,
        max_price_age_secs: i64,
        dispute_window_secs: i64,
    ) -> Result<()> {
        handle_update_config(ctx, price_signer, max_price_age_secs, dispute_window_secs)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_job(
        ctx: Context<CreateJob>,
        job_id: u64,
        usd_price_micro: u64,
        tokens_per_slot: u64,
        slots: u16,
        deadline: i64,
        geo_commit: [u8; 32],
        proof_type: ProofType,
    ) -> Result<()> {
        handle_create_job(ctx, job_id, usd_price_micro, tokens_per_slot, slots, deadline, geo_commit, proof_type)
    }

    pub fn accept_slot(ctx: Context<AcceptSlot>, identity: Pubkey) -> Result<()> {
        handle_accept_slot(ctx, identity)
    }

    pub fn submit_claim(ctx: Context<SubmitClaim>, photo_hash: [u8; 32]) -> Result<()> {
        handle_submit_claim(ctx, photo_hash)
    }

    pub fn approve(ctx: Context<PosterReview>) -> Result<()> {
        handle_approve(ctx)
    }

    pub fn dispute(ctx: Context<PosterReview>) -> Result<()> {
        handle_dispute(ctx)
    }

    pub fn resolve_dispute(ctx: Context<ResolveDispute>, pay_worker: bool) -> Result<()> {
        handle_resolve_dispute(ctx, pay_worker)
    }

    pub fn release_after_timeout(ctx: Context<ReleaseAfterTimeout>) -> Result<()> {
        handle_release_after_timeout(ctx)
    }

    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        handle_settle(ctx)
    }

    pub fn refund_unclaimed(ctx: Context<RefundUnclaimed>) -> Result<()> {
        handle_refund_unclaimed(ctx)
    }
}
