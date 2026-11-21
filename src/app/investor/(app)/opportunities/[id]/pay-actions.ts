"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCommitments } from "@/lib/queries";
import { cardPaymentsEnabled, createCardSession } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import { cryptoOptionById } from "@/data/cryptoPayments";
import { logActivity } from "@/lib/activity";
import { notifyClient, notifyStaff } from "@/lib/notify";

/** "Pay by card" on an offering's Send Funds step: opens an ePayVista hosted
 * checkout for the commitment's outstanding balance and sends the investor
 * there. The provider's page takes the card; the callback receiver
 * (/api/payments/epayvista) records the payment when it confirms. */
export async function payByCardAction(offeringPortalId: number): Promise<void> {
  const back = `/investor/opportunities/${offeringPortalId}`;
  const u = await requireUser(back);
  if (!cardPaymentsEnabled()) redirect(`${back}?payment=unavailable`);

  const mine = (await getCommitments(u.clientId)).find((c) => c.offeringPortalId === offeringPortalId);
  if (!mine) redirect(back);
  const balance = mine.desired - (mine.contributed ?? 0);
  if (balance <= 0) redirect(back);

  let url: string;
  try {
    const session = await createCardSession({
      commitmentId: mine.id, clientId: u.clientId, clientEmail: u.email,
      amountUsd: balance, offeringName: mine.offeringName, offeringPortalId,
    });
    url = session.url;
  } catch {
    redirect(`${back}?payment=error`);
  }
  redirect(url);
}

/** "I've sent it" report for the manual crypto option: the investor pastes
 * the transaction hash of a transfer they made to one of the published
 * wallet addresses. The report is recorded for staff verification — it
 * never credits the commitment by itself; staff check the transfer
 * on-chain and credit it manually, exactly like the wire flow. */
export async function reportCryptoPaymentAction(
  offeringPortalId: number, optionId: string, txHash: string, amountText: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const back = `/investor/opportunities/${offeringPortalId}`;
  const u = await requireUser(back);
  const option = cryptoOptionById(optionId);
  if (!option || !option.walletAddress) return { ok: false, error: "That payment option isn't available — please pick another." };
  const hash = txHash.trim();
  if (hash.length < 16 || /\s/.test(hash)) return { ok: false, error: "That doesn't look like a transaction hash — copy the full hash from your wallet or exchange and try again." };

  const mine = (await getCommitments(u.clientId)).find((c) => c.offeringPortalId === offeringPortalId);
  if (!mine) return { ok: false, error: "We couldn't find your commitment for this offering." };
  if ((mine.contributed ?? 0) >= mine.desired) return { ok: false, error: "This commitment is already fully funded." };

  const { error } = await supabase().from("crypto_payment_reports").insert({
    commitment_id: mine.id, client_id: u.clientId, client_email: u.email,
    option_id: option.id, asset: option.asset, network: option.network,
    wallet_address: option.walletAddress, tx_hash: hash,
    amount_text: amountText.trim().slice(0, 120) || null,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "We've already received this transaction reference — it's with our team for verification, no need to submit it again." };
    return { ok: false, error: "We couldn't record your reference just now — please try again in a moment." };
  }

  await logActivity({
    actorType: "CLIENT", actorEmail: u.email, clientEmail: u.email, action: "CRYPTO_PAYMENT_REPORTED",
    detail: `${option.asset} on ${option.network} for ${mine.offeringName} (commitment #${mine.id}); tx ${hash}`,
  });
  await notifyStaff(
    `Crypto payment reported — ${mine.offeringName}`,
    `${u.email} reported a manual crypto payment for ${mine.offeringName} (commitment #${mine.id}): ${option.asset} on the ${option.network} network to ${option.walletAddress}. Transaction hash: ${hash}${amountText.trim() ? `. Amount as reported: ${amountText.trim()}` : ""}. Verify the transfer on-chain, then credit the commitment.`,
  );
  await notifyClient(
    u.email, "We received your crypto payment reference", "Crypto payment reported",
    `Thanks — we've recorded your ${option.asset} (${option.network}) transaction reference for ${mine.offeringName}. Our team verifies every transfer on the blockchain before crediting your account, so this email confirms we received the reference, not yet that the payment itself is verified.`,
    "View your commitment", back,
    "If you didn't send this payment, contact us right away.",
  );
  return { ok: true };
}
