//! Verifies a backend-signed price note through the Ed25519 precompile.
//!
//! The transaction must place an Ed25519 signature-check instruction directly
//! before `settle`. The runtime has already verified that signature; here we
//! check *what* was signed and *by whom*, by reading that instruction back from
//! the instructions sysvar.

use anchor_lang::prelude::*;
use solana_instructions_sysvar::{load_current_index_checked, load_instruction_at_checked};

use crate::{constants::*, error::ErrorCode};

pub struct PriceNote {
    pub job: Pubkey,
    pub mint: Pubkey,
    pub price_e12: u64,
    pub timestamp: i64,
}

const HEADER_LEN: usize = 2;
const OFFSETS_LEN: usize = 14;
const PUBKEY_LEN: usize = 32;
const SIGNATURE_LEN: usize = 64;

fn read_u16(data: &[u8], at: usize) -> Result<u16> {
    let bytes = data.get(at..at + 2).ok_or(ErrorCode::MalformedPriceNote)?;
    Ok(u16::from_le_bytes([bytes[0], bytes[1]]))
}

pub fn read_price_note(instructions_sysvar: &AccountInfo, expected_signer: &Pubkey) -> Result<PriceNote> {
    let current = load_current_index_checked(instructions_sysvar)
        .map_err(|_| error!(ErrorCode::MissingPriceNote))? as usize;
    require!(current > 0, ErrorCode::MissingPriceNote);
    let ix = load_instruction_at_checked(current - 1, instructions_sysvar)
        .map_err(|_| error!(ErrorCode::MissingPriceNote))?;
    require_keys_eq!(ix.program_id, solana_sdk_ids::ed25519_program::ID, ErrorCode::MissingPriceNote);

    let data = &ix.data;
    require!(data.len() >= HEADER_LEN + OFFSETS_LEN, ErrorCode::MalformedPriceNote);
    require!(data[0] == 1, ErrorCode::MalformedPriceNote);

    let o = HEADER_LEN;
    let signature_offset = read_u16(data, o)? as usize;
    let signature_ix = read_u16(data, o + 2)?;
    let pubkey_offset = read_u16(data, o + 4)? as usize;
    let pubkey_ix = read_u16(data, o + 6)?;
    let message_offset = read_u16(data, o + 8)? as usize;
    let message_len = read_u16(data, o + 10)? as usize;
    let message_ix = read_u16(data, o + 12)?;

    // All parts must live inside the Ed25519 instruction itself, otherwise the
    // verified bytes could differ from the bytes we read here.
    require!(
        signature_ix == u16::MAX && pubkey_ix == u16::MAX && message_ix == u16::MAX,
        ErrorCode::MalformedPriceNote
    );
    require!(data.len() >= signature_offset + SIGNATURE_LEN, ErrorCode::MalformedPriceNote);

    let pubkey_bytes = data
        .get(pubkey_offset..pubkey_offset + PUBKEY_LEN)
        .ok_or(ErrorCode::MalformedPriceNote)?;
    let signer = Pubkey::try_from(pubkey_bytes).map_err(|_| error!(ErrorCode::MalformedPriceNote))?;
    require_keys_eq!(signer, *expected_signer, ErrorCode::WrongPriceSigner);

    require!(message_len == PRICE_NOTE_LEN, ErrorCode::MalformedPriceNote);
    let msg = data
        .get(message_offset..message_offset + message_len)
        .ok_or(ErrorCode::MalformedPriceNote)?;

    let job = Pubkey::try_from(&msg[0..32]).map_err(|_| error!(ErrorCode::MalformedPriceNote))?;
    let mint = Pubkey::try_from(&msg[32..64]).map_err(|_| error!(ErrorCode::MalformedPriceNote))?;
    let price_e12 = u64::from_le_bytes(msg[64..72].try_into().unwrap());
    let timestamp = i64::from_le_bytes(msg[72..80].try_into().unwrap());

    Ok(PriceNote { job, mint, price_e12, timestamp })
}

/// Tokens (in base units) worth `usd_micro` at `price_e12` USD per whole token.
pub fn tokens_for_usd(usd_micro: u64, price_e12: u64, decimals: u8) -> Result<u64> {
    require!(price_e12 > 0, ErrorCode::ZeroPrice);
    let base_units = 10u128.checked_pow(decimals as u32).ok_or(ErrorCode::Overflow)?;
    let numerator = (usd_micro as u128)
        .checked_mul(base_units)
        .and_then(|v| v.checked_mul(PRICE_SCALE))
        .ok_or(ErrorCode::Overflow)?;
    let denominator = (price_e12 as u128).checked_mul(USD_SCALE).ok_or(ErrorCode::Overflow)?;
    u64::try_from(numerator / denominator).map_err(|_| error!(ErrorCode::Overflow))
}
