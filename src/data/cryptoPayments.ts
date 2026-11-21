/**
 * Manual crypto payment options for the Send Funds step — the same option
 * set the World Bridge Meridian site offers (see docs/PAYMENTS-EPAYVISTA.md).
 *
 * ONLY PUBLIC WALLET ADDRESSES may ever go in this file — never a private
 * key or seed phrase. Addresses on the same underlying chain type are
 * intentionally identical (e.g. Ethereum/Base/BSC all share one EVM
 * address; Solana-based tokens share one Solana address) — that's expected,
 * not a mistake.
 *
 * DEMO WALLETS: these are the site builder's own demo payment wallets, the
 * same ones the builder's other demo site uses. HANDOVER: before any real
 * investor is invited, every address below MUST be replaced with Cardone
 * Capital's own wallets (or the whole list emptied to switch the option
 * off) — see the handover requirement in docs/PAYMENTS-EPAYVISTA.md.
 * Flip `enabled` to `false` and clear `walletAddress` to pause an option.
 */

export interface CryptoPaymentOption {
  /** Stable key, used as the option's id in the UI and in submitted records. */
  id: string;
  asset: string;
  network: string;
  displayName: string;
  walletAddress: string | null;
  enabled: boolean;
  notes: string;
}

export const cryptoPaymentOptions: CryptoPaymentOption[] = [
  { id: "btc-bitcoin", asset: "BTC", network: "Bitcoin", displayName: "Bitcoin (BTC)", walletAddress: "bc1qvdym76f5zpn5njd8hsm4gvvpfzjpegw8s2p9g6", enabled: true, notes: "" },
  { id: "eth-ethereum", asset: "ETH", network: "Ethereum", displayName: "Ethereum (ETH)", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "eth-base", asset: "ETH", network: "Base", displayName: "Ethereum (ETH) — Base", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "usdt-tron", asset: "USDT", network: "Tron (TRC20)", displayName: "Tether (USDT) — Tron", walletAddress: "TKBJb4LHXEKcnRSYmVd8JqgvXXJxcwUrsz", enabled: true, notes: "" },
  { id: "usdt-solana", asset: "USDT", network: "Solana", displayName: "Tether (USDT) — Solana", walletAddress: "3fg633BoCY7DrHsSff5HFXtTsazUs2vvvipmWZQmZ8Uh", enabled: true, notes: "" },
  { id: "usdc-ethereum", asset: "USDC", network: "Ethereum (ERC20)", displayName: "USD Coin (USDC) — Ethereum", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "usdc-bsc", asset: "USDC", network: "BNB Smart Chain (BEP20)", displayName: "USD Coin (USDC) — BNB Smart Chain", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "usdc-base", asset: "USDC", network: "Base", displayName: "USD Coin (USDC) — Base", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "usdc-solana", asset: "USDC", network: "Solana", displayName: "USD Coin (USDC) — Solana", walletAddress: "3fg633BoCY7DrHsSff5HFXtTsazUs2vvvipmWZQmZ8Uh", enabled: true, notes: "" },
  { id: "sol-solana", asset: "SOL", network: "Solana", displayName: "Solana (SOL)", walletAddress: "3fg633BoCY7DrHsSff5HFXtTsazUs2vvvipmWZQmZ8Uh", enabled: true, notes: "" },
  { id: "usdt-ethereum", asset: "USDT", network: "Ethereum (ERC20)", displayName: "Tether (USDT) — Ethereum", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "usdt-bsc", asset: "USDT", network: "BNB Smart Chain (BEP20)", displayName: "Tether (USDT) — BNB Smart Chain", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "usdc-arbitrum", asset: "USDC", network: "Arbitrum One", displayName: "USD Coin (USDC) — Arbitrum", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "usdc-polygon", asset: "USDC", network: "Polygon", displayName: "USD Coin (USDC) — Polygon", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "usdc-optimism", asset: "USDC", network: "Optimism", displayName: "USD Coin (USDC) — Optimism", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "bnb-bsc", asset: "BNB", network: "BNB Smart Chain (BEP20)", displayName: "BNB (BNB) — BNB Smart Chain", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "pol-polygon", asset: "POL", network: "Polygon", displayName: "Polygon (POL)", walletAddress: "0xDF425b9854e0EBa3C79b75A57b08c4016E03A269", enabled: true, notes: "" },
  { id: "trx-tron", asset: "TRX", network: "Tron", displayName: "Tron (TRX)", walletAddress: "TKBJb4LHXEKcnRSYmVd8JqgvXXJxcwUrsz", enabled: true, notes: "" },
  { id: "ltc-litecoin", asset: "LTC", network: "Litecoin", displayName: "Litecoin (LTC)", walletAddress: "LWUeUmE9RStay2EbtpQFwzBQ8bTmCXm5Tc", enabled: true, notes: "" },
  { id: "xrp-xrpl", asset: "XRP", network: "XRP Ledger", displayName: "XRP (XRP)", walletAddress: "rpvrfnJqrSQvTtfionwyKChwEcF2BGUD2D", enabled: true, notes: "No destination tag is needed." },
];

export function enabledCryptoPaymentOptions(): CryptoPaymentOption[] {
  return cryptoPaymentOptions.filter((o) => o.enabled && o.walletAddress);
}

export function cryptoOptionById(id: string): CryptoPaymentOption | null {
  return enabledCryptoPaymentOptions().find((o) => o.id === id) ?? null;
}
