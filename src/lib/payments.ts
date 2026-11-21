import { must, supabase } from "./supabase";

// Card payments via ePayVista (hosted checkout page; the portal never touches
// card numbers). See docs/PAYMENTS-EPAYVISTA.md for the full picture, including
// the handover requirement: the merchant account behind EPV_API_KEY is interim
// demo infrastructure and MUST be replaced with Cardone Capital's own merchant
// account before any real investor is invited.
//
// The flow mirrors the provider's other integration in the user's projects:
//  1. createCardSession() opens a checkout via POST /api/v1/payment and stores
//     the returned reference_id against the commitment.
//  2. The provider calls the account's registered callback URL when an order
//     closes; a small fan-out function forwards it here (and to the other
//     site sharing the demo account). The receiver verifies the HMAC signature,
//     then does NOT trust the message: it fetches the order back from the
//     provider and only marks paid when paymentState is FILLED for exactly
//     the amount the session asked for.

const EPV_BASE = process.env.EPV_BASE_URL ?? "https://pay.epayvista.com";
const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

/** Card payments are live only when the switch is on AND both secrets exist. */
export function cardPaymentsEnabled(): boolean {
  return process.env.EPV_PAYMENTS_ENABLED === "1" && !!process.env.EPV_API_KEY && !!process.env.EPV_CALLBACK_SECRET;
}

export interface CardSession { url: string; referenceId: string }

/** Open a checkout for a commitment's outstanding balance, or reuse the OPEN
 * session already waiting for that commitment (one live checkout per balance). */
export async function createCardSession(args: {
  commitmentId: number; clientId: number; clientEmail: string;
  amountUsd: number; offeringName: string; offeringPortalId: number;
}): Promise<CardSession> {
  const sb = supabase();
  const open = must(await sb.from("card_payment_sessions")
    .select("reference_id, payment_url, amount_usd")
    .eq("commitment_id", args.commitmentId).eq("status", "OPEN")
    .order("id", { ascending: false }).limit(1).maybeSingle()) as any;
  if (open && Number(open.amount_usd) === args.amountUsd) {
    return { url: open.payment_url as string, referenceId: open.reference_id as string };
  }

  const res = await fetch(`${EPV_BASE}/api/v1/payment`, {
    method: "POST",
    headers: { "API-Key": process.env.EPV_API_KEY!, "Content-Type": "application/json", "User-Agent": "CardoneCapitalPortal/1.0" },
    body: JSON.stringify({
      customerID: `cardone-commitment-${args.commitmentId}`,
      amountInUSD: args.amountUsd,
      customerEmail: args.clientEmail,
      blockchainCode: "base",
      currencyCode: "USDC",
      returnUrl: `${appUrl()}/investor/opportunities/${args.offeringPortalId}?payment=returned`,
      cancelUrl: `${appUrl()}/investor/opportunities/${args.offeringPortalId}?payment=cancelled`,
      orderSummary: `Cardone Capital — ${args.offeringName} (commitment #${args.commitmentId})`.slice(0, 1000),
    }),
  });
  if (!res.ok) throw new Error(`ePayVista create payment failed: ${res.status}`);
  const created = (await res.json()) as { url?: string; reference_id?: string };
  if (!created.url || !created.reference_id || !created.url.startsWith("https://pay.epayvista.com/")) {
    throw new Error("ePayVista returned an unexpected response");
  }
  must(await sb.from("card_payment_sessions").insert({
    reference_id: created.reference_id, payment_url: created.url,
    commitment_id: args.commitmentId, client_id: args.clientId,
    client_email: args.clientEmail, amount_usd: args.amountUsd,
  }));
  return { url: created.url, referenceId: created.reference_id };
}

// --- Callback verification (same scheme the provider uses everywhere) ---

const enc = new TextEncoder();

async function hmacHex(secret: string, raw: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, raw as BufferSource));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The signature header must be the HMAC of the exact bytes received. */
export async function callbackSignatureValid(raw: Uint8Array, header: string | null): Promise<boolean> {
  const secret = process.env.EPV_CALLBACK_SECRET;
  if (!secret) return false;
  return safeEqual((header ?? "").toLowerCase(), await hmacHex(secret, raw));
}

export interface EpvOrder { paymentState?: string; amountInUSD?: string; explorerTransaction?: string | null }

/** Ask the provider what actually happened to a checkout — the callback
 * message alone is never trusted. */
export async function fetchEpvOrder(referenceId: string): Promise<EpvOrder> {
  const res = await fetch(`${EPV_BASE}/api/v1/payment/reference/${encodeURIComponent(referenceId)}`, {
    headers: { "API-Key": process.env.EPV_API_KEY!, "User-Agent": "CardoneCapitalPortal/1.0" },
  });
  if (!res.ok) throw new Error(`ePayVista order check failed: ${res.status}`);
  return (await res.json()) as EpvOrder;
}

/** "paid" only if the order is FILLED for exactly the amount asked. */
export function judgeEpvPayment(order: EpvOrder, asked: number): "paid" | "needs_review" {
  return order.paymentState === "FILLED" && Number(order.amountInUSD) === Number(asked) ? "paid" : "needs_review";
}
