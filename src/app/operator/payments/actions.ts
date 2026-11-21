"use server";
import { redirect } from "next/navigation";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../actions";
import { logActivity } from "@/lib/activity";
import { notifyClient } from "@/lib/notify";
import { fmtUSD } from "@/lib/catalog";

async function guardOp(): Promise<string> {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  return me.kind === "account" ? me.operator.email : "passphrase";
}
const money = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/[^0-9.]/g, "")));

async function loadReport(reportId: number) {
  return must(await supabase().from("crypto_payment_reports").select(`
      id, status, asset, network, tx_hash, amount_text, client_email,
      commitments!inner ( id, contributed, desired_commitment, offerings!inner ( name ) )`)
    .eq("id", reportId).maybeSingle()) as any;
}

/** Staff verified the transfer on-chain: credit the commitment by the USD
 * amount entered and close the report. The report alone never does this. */
export async function creditCryptoAction(reportId: number, f: FormData) {
  const actor = await guardOp();
  const amount = money(f.get("amount"));
  if (!(amount > 0)) redirect("/operator/payments?err=" + encodeURIComponent("Enter the USD amount to credit."));
  const r = await loadReport(reportId);
  if (!r || r.status !== "REPORTED") redirect("/operator/payments?err=" + encodeURIComponent("That report is not awaiting verification."));
  const next = (r.commitments.contributed ?? 0) + amount;
  must(await supabase().from("commitments").update({ contributed: next }).eq("id", r.commitments.id));
  must(await supabase().from("crypto_payment_reports").update({ status: "CREDITED" }).eq("id", reportId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: r.client_email, action: "CRYPTO_PAYMENT_CREDITED", detail: `${r.asset} on ${r.network}, tx ${r.tx_hash} → ${fmtUSD(amount)} credited to ${r.commitments.offerings.name} (commitment #${r.commitments.id}); contributed now ${fmtUSD(next)}` });
  await notifyClient(r.client_email, "Your crypto payment is verified", "Payment verified and credited",
    `We've verified your ${r.asset} (${r.network}) transfer and credited ${fmtUSD(amount)} to your ${r.commitments.offerings.name} commitment. Your contributed total is now ${fmtUSD(next)} of ${fmtUSD(r.commitments.desired_commitment)}.`,
    "View your commitment", "/investor/dashboard", "Thank you for investing with Cardone Capital.");
  redirect("/operator/payments?ok=1");
}

export async function rejectCryptoAction(reportId: number) {
  const actor = await guardOp();
  const r = await loadReport(reportId);
  if (!r || r.status !== "REPORTED") redirect("/operator/payments?err=" + encodeURIComponent("That report is not awaiting verification."));
  must(await supabase().from("crypto_payment_reports").update({ status: "REJECTED" }).eq("id", reportId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: r.client_email, action: "CRYPTO_PAYMENT_REJECTED", detail: `${r.asset} on ${r.network}, tx ${r.tx_hash} for ${r.commitments.offerings.name}` });
  await notifyClient(r.client_email, "We couldn't verify your crypto payment", "Crypto payment not verified",
    `We couldn't match the ${r.asset} (${r.network}) transaction reference you sent us to a payment for your ${r.commitments.offerings.name} commitment. Please check the transaction hash and contact us — if the transfer did go through, we'll sort it out with you.`,
    "Contact us", "/investor/dashboard", "No funds were credited for this reference.");
  redirect("/operator/payments?ok=1");
}
