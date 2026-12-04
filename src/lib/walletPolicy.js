// Manual wallet credits, debits, transfers and freezes (the admin-adjust-wallet function) are disabled until a
// wallet-credit policy is approved; the server refuses them with 410 wallet_adjustments_disabled. The admin
// panels check this first so they never report a false success, never leave a request half-done (for
// example a refund marked approved, or a split that paid the creator but not the brand), and never move
// money that depends on a credit that cannot happen.
export const WALLET_ADJUSTMENTS_ENABLED = false;

export const WALLET_ADJUSTMENTS_DISABLED_MESSAGE =
  "Manual wallet adjustments are disabled until a wallet-credit policy is approved. " +
  "Brand refunds are paid through Rubies (Escrow → Refund); creator earnings are paid through the Payout Queue.";

// Brandior pays out only through Rubies MFB. The former Paystack/Monnify route (payout-transfer) is retired.
export const NON_CREATOR_PAYOUT_MESSAGE =
  "Direct payouts are made to creators only, through Rubies. Brand balances are returned as escrow refunds (Escrow → Refund).";
