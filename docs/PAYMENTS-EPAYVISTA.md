# Card payments (ePayVista) — how it works and the handover swap

Investors can fund a commitment by card from the offering page's **Steps To
Invest → Send Funds → Pay by card** button. The portal never sees or stores
card numbers: the button opens ePayVista's hosted checkout, and the payment
settles as USDC to the merchant account's payout wallet.

## Flow

1. `payByCardAction` (offering page) computes the commitment's outstanding
   balance and `createCardSession()` (`src/lib/payments.ts`) opens a checkout
   via `POST https://pay.epayvista.com/api/v1/payment`. The returned
   `reference_id` is stored in `card_payment_sessions` (migration 0008)
   against the commitment. One OPEN session per commitment is reused rather
   than opening a second checkout for the same balance.
2. The investor pays on the provider's page and is returned to the offering
   page. Card payments on the provider's page are US cards only, per the
   provider; the provider minimum is US$20.
3. The provider POSTs a "CLOSED" callback to the account's one registered
   callback URL. Since 2026-11-22 the portal runs on its **own dedicated
   ePayVista account** (merchant 1128), and that account's callback URL is
   registered directly at the portal's own receiver:
   `https://investors.cardonecapitalportal.us/api/payments/epayvista`.
   No intermediary is involved. (History: the portal originally shared the
   builder's demo account with the World Bridge Meridian site, and
   callbacks passed through a Supabase edge-function fan-out, `epv-fanout`,
   because the provider keys an account's "store" by its callback host and
   the shared account's host was WBM's backend. The fan-out was deleted on
   2026-11-22 when both sites moved to dedicated accounts; its source
   remains in both repos under `supabase/functions/epv-fanout/` as a
   backup only. An even earlier Cloudflare Worker version
   (`tools/epv-router/`) was superseded and is not used.) The receiver
   only ever acts on payments it created itself (matched by the stored
   reference), and portal payments notify the investor and
   invest@cardonecapitalportal.us.
4. The portal receiver (`src/app/api/payments/epayvista/route.ts`) verifies
   the `X-EPV-Signature` HMAC (SHA-256 of the raw body, keyed with
   `EPV_CALLBACK_SECRET`), ignores references it never opened, then fetches
   the order back from the provider. Only `paymentState = FILLED` for
   exactly the session amount counts as paid: the session flips to PAID
   (exactly once), the commitment's `contributed` increases, the activity
   log records it, and the client and staff inbox are notified. Anything
   else flips the session to NEEDS_REVIEW and notifies staff only.

## Manual crypto option

Beside the card button, the Send Funds step also offers a manual crypto
option modelled on the World Bridge Meridian site: the investor picks a
coin, then a network, and is shown that wallet's address with a QR code and
a copy button (`src/app/investor/(app)/opportunities/[id]/CryptoPayPanel.tsx`;
the 20 options over 6 wallets live in `src/data/cryptoPayments.ts`). After
sending, the investor pastes the transaction hash into the panel's report
form. The report lands in `crypto_payment_reports` (migration 0009) as
REPORTED, staff are notified at the staff inbox, and the investor gets a
"reference received" email. **A report never credits a commitment by
itself** — staff verify the transfer on-chain and credit it manually, the
same manual check as a wire. One report per transaction hash.

## Configuration (Worker secrets)

- `EPV_API_KEY` — merchant account API key (creates sessions, reads orders).
- `EPV_CALLBACK_SECRET` — verifies callback signatures.
- `EPV_PAYMENTS_ENABLED` — must be `1` for the Pay by card button to appear;
  anything else and the Send Funds step falls back to the wire instructions.
- `EPV_BASE_URL` — optional; the provider's sandbox base for testing.

## ⚠️ Handover requirement — read before inviting real investors

The merchant account behind the keys above is the **builder's own
dedicated Cardone account** (merchant 1128, opened 2026-11-22), settling
to his own payout wallet. It is no longer shared with any other site.
That is acceptable only while the portal holds demo data and demo
accounts. **Before any real investor is invited, Cardone Capital must open
its own ePayVista merchant account in the firm's name, with its own
payout wallet, and:**

1. Replace the `EPV_API_KEY` and `EPV_CALLBACK_SECRET` Worker secrets with
   the new account's values.
2. Register the new account's callback URL directly as
   `https://investors.cardonecapitalportal.us/api/payments/epayvista`
   (the same address the current dedicated account uses; set it in the
   provider dashboard's Developer settings).
3. Confirm the payout wallet in the provider dashboard belongs to Cardone.
4. Replace every wallet address in `src/data/cryptoPayments.ts` with
   Cardone Capital's own wallets (or empty the list to switch the manual
   crypto option off) — those addresses are the builder's demo wallets too.

Until that swap is done, card funding is a demonstration of the flow, not a
production payment rail — the same status the Bitcoin plan
(`docs/BITCOIN-INTEGRATION-PLAN.md`) assigns to crypto funding pending
fund-counsel review.
