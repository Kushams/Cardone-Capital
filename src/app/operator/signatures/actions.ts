"use server";
import { redirect } from "next/navigation";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../actions";
import { logActivity } from "@/lib/activity";
import { notifyClient } from "@/lib/notify";

export async function remindSignatureAction(requestId: number) {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  const actor = me.kind === "account" ? me.operator.email : "passphrase";
  const r = must(await supabase().from("signature_requests").select(`
      id, signature_page_id, status,
      document_instances!inner ( client_id, document_templates!inner ( display_name ), commitments!inner ( offerings!inner ( name ) ), clients!inner ( email ) )`)
    .eq("id", requestId).maybeSingle()) as any;
  if (!r || !["PENDING", "AGREED"].includes(r.status)) redirect("/operator/signatures?err=" + encodeURIComponent("That request is no longer pending."));
  const email = r.document_instances.clients.email as string;
  const doc = r.document_instances.document_templates.display_name as string;
  const fund = r.document_instances.commitments.offerings.name as string;
  await notifyClient(email, "Reminder: documents awaiting your signature", "A quick reminder",
    `Your ${doc} for ${fund} is still waiting for your signature in the investor portal. It only takes a moment, and your investment can't be finalised until it's signed.`,
    "Review and sign", `/investor/documents/signatures/${r.signature_page_id}`,
    "If you've already signed, you can ignore this reminder.");
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: email, action: "SIGNATURE_REMINDER_SENT", detail: `${doc} for ${fund}` });
  redirect("/operator/signatures?ok=1");
}
