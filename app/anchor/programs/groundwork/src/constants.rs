use anchor_lang::prelude::*;

#[constant]
pub const CONFIG_SEED: &[u8] = b"config";
#[constant]
pub const JOB_SEED: &[u8] = b"job";
#[constant]
pub const CLAIM_SEED: &[u8] = b"claim";

/// Mint authority of every Seeker Genesis Token. Only Solana Mobile can sign for it:
/// https://docs.solanamobile.com/marketing/engaging-seeker-users
pub const SGT_MINT_AUTHORITY: Pubkey = pubkey!("GT2zuHVaZQYZSyQMgJPLzvkmyztfyXg2NJunqFp4p3A4");

/// Price notes carry the USD price of one whole token scaled by 1e12,
/// so tokens worth a fraction of a cent are still priced exactly.
pub const PRICE_SCALE: u128 = 1_000_000_000_000;
/// Job prices are stored in micro-USD (1e-6 USD).
pub const USD_SCALE: u128 = 1_000_000;

/// A disputed claim waits this many dispute windows for the reviewer (7 x 24 h in
/// production). With no ruling by then, anyone can release it to the worker.
pub const REVIEW_WINDOWS: i64 = 7;

/// Platform fee taken from each payout, in basis points (200 = 2%). It goes to the config admin.
#[constant]
pub const PLATFORM_FEE_BPS: u64 = 200;

/// Price-note message: job (32) | mint (32) | price_e12 (u64 LE) | timestamp (i64 LE).
pub const PRICE_NOTE_LEN: usize = 32 + 32 + 8 + 8;

/// Notes dated this far in the future are refused (clock drift allowance).
pub const MAX_FUTURE_SKEW_SECS: i64 = 60;
