use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("Invalid job parameters")]
    InvalidJob,
    #[msg("The job deadline has passed")]
    DeadlinePassed,
    #[msg("The job deadline has not passed yet")]
    DeadlineNotPassed,
    #[msg("All slots of this job are taken")]
    NoSlotsLeft,
    #[msg("Identity must be the worker's Seeker Genesis Token mint, or the worker wallet when no SGT is given")]
    InvalidIdentity,
    #[msg("The SGT account must be owned by the worker and hold exactly one token")]
    InvalidSgtAccount,
    #[msg("The claim is not in the right state for this action")]
    InvalidClaimState,
    #[msg("The dispute window is still open")]
    DisputeWindowOpen,
    #[msg("Expected an Ed25519 signature-check instruction right before settle")]
    MissingPriceNote,
    #[msg("The price note is malformed")]
    MalformedPriceNote,
    #[msg("The price note is not signed by the configured price signer")]
    WrongPriceSigner,
    #[msg("The price note is for a different job or mint")]
    PriceNoteMismatch,
    #[msg("The price note is too old or dated in the future")]
    StalePriceNote,
    #[msg("The price is zero")]
    ZeroPrice,
    #[msg("The dollar payout needs more tokens than the slot escrow holds (price fell beyond the buffer)")]
    PayoutAboveCap,
    #[msg("Nothing to refund")]
    NothingToRefund,
    #[msg("Only the program's upgrade authority can do this")]
    Unauthorized,
    #[msg("The reviewer still has time to rule on this dispute")]
    ReviewWindowOpen,
}
