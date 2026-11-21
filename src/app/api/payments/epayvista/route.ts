import { must, supabase } from "@/lib/supabase";
import { callbackSignatureValid, fetchEpvOrder, judgeEpvPayment } from "@/lib/payments";
import { logActivity } from "@/lib/activity";
import { notifyClient, notifyStaff } from "@/lib/notify";

// ePayVista payment callback receiver. The provider's account has ONE
// registered callback URL (a small fan-out function), which forwards every
// callback here as well as to the other demo site sharing the account — so
// references this portal never opened are answered 200 "unknown" and ignored,
// exactly like the sibling receiver does for ours.
//
// Security is the HMAC signature (the provider cannot send a portal session):
// X-EPV-Signature must be the hex HMAC-SHA256 of the raw body, keyed with
// EPV_CALLBACK_SECRET. Even with a valid signature the message is not
// trusted — the order is fetched back from the provider and must read
// FILLED for exactly the session's amount before money is recorded.

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

interface EpvMessage { reference_id?: string; status?: string; txid?: string; amount_in_usd?: string }

export async function POST(req: Request) {
  if (!process.env.EPV_CALLBACK_SECRET || !process.env.EPV_API_KEY) return reply(500, { ok: false });

  const raw = new Uint8Array(await req.arrayBuffer());
  if (!(await callbackSignatureValid(raw, req.headers.get("X-EPV-Signature")))) {
    return reply(401, { ok: false, error: "bad signature" });
  }

  let msg: EpvMessage;
  try {
    msg = JSON.parse(new TextDecoder().decode(raw)) as EpvMessage;
  } catch {
    return reply(400, { ok: false });
  }
  // Only a CLOSED message with a reference means a checkout finished.
  if (!msg.reference_id || msg.status !== "CLOSED") return reply(200, { ok: true, ignored: true });

  const sb = supabase();
  const session = must(await sb.from("card_payment_sessions")
    .select("id, commitment_id, client_email, amount_usd, status")
    .eq("reference_id", msg.reference_id).maybeSingle()) as any;
  if (!session) return reply(200, { ok: true, unknown: true }); // not ours; 2xx stops retries
  if (session.status === "PAID") return reply(200, { ok: true, duplicate: true });

  let order;
  try {
    order = await fetchEpvOrder(msg.reference_id);
  } catch {
    return reply(502, { ok: false, error: "could not confirm" }); // non-2xx makes the provider retry
  }

  const amount = Number(session.amount_usd);
  const verdict = judgeEpvPayment(order, amount);
  const txid = msg.txid || order.explorerTransaction || null;

  if (verdict === "needs_review") {
    must(await sb.from("card_payment_sessions")
      .update({ status: "NEEDS_REVIEW", txid })
      .eq("id", session.id).eq("status", "OPEN"));
    await logActivity({ actorType: "SYSTEM", clientEmail: session.client_email, action: "CARD_PAYMENT_NEEDS_REVIEW", detail: `Commitment #${session.commitment_id}, $${amount.toLocaleString()}, reference ${msg.reference_id}` });
    await notifyStaff("Card payment needs review", `A card payment of $${amount.toLocaleString()} for commitment #${session.commitment_id} (${session.client_email}) closed but did not confirm as filled for the full amount. Reference ${msg.reference_id}. Please check it in the payment provider's dashboard.`);
    return reply(200, { ok: true, needs_review: true });
  }

  // Flip the session exactly once; a concurrent retry loses the race and
  // lands on the duplicate check above next time.
  const flipped = must(await sb.from("card_payment_sessions")
    .update({ status: "PAID", txid, paid_at: new Date().toISOString() })
    .eq("id", session.id).neq("status", "PAID").select("id")) as any[];
  if (!flipped.length) return reply(200, { ok: true, duplicate: true });

  const commitment = must(await sb.from("commitments")
    .select("desired_commitment, contributed, offerings ( name )")
    .eq("id", session.commitment_id).single()) as any;
  const contributed = Number(commitment.contributed ?? 0) + amount;
  must(await sb.from("commitments").update({ contributed }).eq("id", session.commitment_id));

  const offeringName = (commitment.offerings as any)?.name ?? "your investment";
  await logActivity({ actorType: "SYSTEM", clientEmail: session.client_email, action: "CARD_PAYMENT_RECEIVED", detail: `$${amount.toLocaleString()} for ${offeringName} (commitment #${session.commitment_id}), reference ${msg.reference_id}` });
  await notifyClient(session.client_email, "Payment received — thank you",
    "We've received your payment",
    `Your card payment of $${amount.toLocaleString()} for ${offeringName} has been received and your commitment has been updated. Contributed so far: $${contributed.toLocaleString()} of $${Number(commitment.desired_commitment).toLocaleString()}.`,
    "View your investment", `/investor/opportunities`,
    "If you didn't make this payment, contact us at invest@cardonecapitalportal.us.");
  await notifyStaff("Card payment received", `${session.client_email} paid $${amount.toLocaleString()} by card for ${offeringName} (commitment #${session.commitment_id}). Contributed is now $${contributed.toLocaleString()} of $${Number(commitment.desired_commitment).toLocaleString()}.`);
  return reply(200, { ok: true });
}
