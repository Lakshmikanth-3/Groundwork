use anchor_lang::prelude::*;

/// Global settings, set once by the deployer.
#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    /// Ed25519 key of the backend that signs price notes from CoinGecko data.
    pub price_signer: Pubkey,
    /// Oldest acceptable price note, in seconds.
    pub max_price_age_secs: i64,
    /// Seconds after submission before anyone can release an unanswered claim.
    pub dispute_window_secs: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ProofType {
    Photo,
    PhotoWithCode,
}

#[account]
#[derive(InitSpace)]
pub struct Job {
    pub poster: Pubkey,
    pub mint: Pubkey,
    pub job_id: u64,
    /// Pay per slot in micro-USD.
    pub usd_price_micro: u64,
    /// Tokens escrowed per slot (dollar price at post time + volatility buffer,
    /// capped by the backend at ~2% pool price impact). Also the payout cap.
    pub tokens_per_slot: u64,
    pub slots_total: u16,
    pub slots_taken: u16,
    pub slots_paid: u16,
    /// Claims submitted, approved or under review; their tokens stay reserved.
    pub open_claims: u16,
    pub deadline: i64,
    /// sha256 of the job's geohash + salt, so the exact pin can be proven later.
    pub geo_commit: [u8; 32],
    pub proof_type: ProofType,
    pub decimals: u8,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ClaimStatus {
    Accepted,
    Submitted,
    Approved,
    /// Final state from before disputes were reviewed. Its tokens were already freed.
    Disputed,
    Paid,
    /// Disputed by the poster; tokens stay reserved until the reviewer rules.
    UnderReview,
    /// The reviewer sided with the poster; tokens return on refund.
    Rejected,
}

/// One per (job, identity). Identity is the worker's Seeker Genesis Token mint
/// when present, so the same Seeker cannot claim a job twice from another wallet.
#[account]
#[derive(InitSpace)]
pub struct Claim {
    pub job: Pubkey,
    pub worker: Pubkey,
    pub identity: Pubkey,
    pub sgt_verified: bool,
    pub status: ClaimStatus,
    pub photo_hash: [u8; 32],
    pub accepted_at: i64,
    /// When the proof was submitted, or when the poster disputed it: the current wait starts here.
    pub submitted_at: i64,
    /// What the worker received, after the platform fee.
    pub paid_tokens: u64,
    pub paid_price_e12: u64,
    pub bump: u8,
}
