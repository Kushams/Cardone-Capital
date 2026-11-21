"use server";
import { redirect } from "next/navigation";
import path from "node:path";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../../actions";
import { logActivity } from "@/lib/activity";
import { notifyClient } from "@/lib/notify";
import { fmtUSD } from "@/lib/catalog";
import { issueWireInstructions, type WireFields } from "@/lib/wire";
import { writePortalFile } from "@/lib/storage";

async function guardOp(): Promise<string> {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  return me.kind === "account" ? me.operator.email : "passphrase";
}
const back = (clientId: number, extra = "ok=1"): never => redirect(`/operator/clients/${clientId}?${extra}`);
const fail = (clientId: number, msg: string): never => redirect(`/operator/clients/${clientId}?err=${encodeURIComponent(msg)}`);
const money = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/[^0-9.]/g, "")));

async function clientEmail(clientId: number): Promise<string> {
  const c = must(await supabase().from("clients").select("email").eq("id", clientId).maybeSingle()) as any;
  return c?.email ?? "";
}

export async function addNoteAction(clientId: number, f: FormData) {
  const actor = await guardOp();
  const body = String(f.get("body") ?? "").trim();
  if (!body) fail(clientId, "Write the note first.");
  must(await supabase().from("client_notes").insert({ client_id: clientId, author: actor, body }));
  back(clientId);
}

export async function recordPaymentAction(commitmentId: number, clientId: number, f: FormData) {
  const actor = await guardOp();
  const amount = money(f.get("amount"));
  const method = String(f.get("method") ?? "Wire");
  const reference = String(f.get("reference") ?? "").trim();
  if (!(amount > 0)) fail(clientId, "Enter the amount received.");
  const c = must(await supabase().from("commitments").select("contributed, desired_commitment, offerings!inner ( name )").eq("id", commitmentId).maybeSingle()) as any;
  if (!c) fail(clientId, "Commitment not found.");
  const next = (c.contributed ?? 0) + amount;
  must(await supabase().from("commitments").update({ contributed: next }).eq("id", commitmentId));
  const email = await clientEmail(clientId);
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: email, action: "PAYMENT_RECORDED", detail: `${method} ${fmtUSD(amount)}${reference ? ` ref ${reference}` : ""} toward ${c.offerings.name} (commitment #${commitmentId}); contributed now ${fmtUSD(next)}` });
  await notifyClient(email, "Payment received", "We've credited your account",
    `We've recorded a ${method.toLowerCase()} payment of ${fmtUSD(amount)} toward your ${c.offerings.name} commitment${reference ? ` (reference ${reference})` : ""}. Your contributed total is now ${fmtUSD(next)} of ${fmtUSD(c.desired_commitment)}.`,
    "View your commitment", "/investor/dashboard", "Thank you for investing with Cardone Capital.");
  back(clientId);
}

export async function updateDesiredAction(commitmentId: number, clientId: number, f: FormData) {
  const actor = await guardOp();
  const amount = money(f.get("amount"));
  if (!(amount > 0)) fail(clientId, "Enter the new desired amount.");
  const c = must(await supabase().from("commitments").select("desired_commitment, offerings!inner ( name )").eq("id", commitmentId).maybeSingle()) as any;
  if (!c) fail(clientId, "Commitment not found.");
  must(await supabase().from("commitments").update({ desired_commitment: amount }).eq("id", commitmentId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: await clientEmail(clientId), action: "COMMITMENT_UPDATED", detail: `desired for ${c.offerings.name} (commitment #${commitmentId}) changed ${fmtUSD(c.desired_commitment)} → ${fmtUSD(amount)}` });
  back(clientId);
}

export async function toggleCommitmentAction(commitmentId: number, clientId: number) {
  const actor = await guardOp();
  const c = must(await supabase().from("commitments").select("status, offerings!inner ( name )").eq("id", commitmentId).maybeSingle()) as any;
  if (!c) fail(clientId, "Commitment not found.");
  const next = c.status === "CANCELLED" ? "IN_PROGRESS" : "CANCELLED";
  must(await supabase().from("commitments").update({ status: next }).eq("id", commitmentId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: await clientEmail(clientId), action: next === "CANCELLED" ? "COMMITMENT_CANCELLED" : "COMMITMENT_REACTIVATED", detail: `${c.offerings.name} (commitment #${commitmentId})` });
  back(clientId);
}

export async function issueWireAction(commitmentId: number, clientId: number, f: FormData) {
  const actor = await guardOp();
  const fields: WireFields = {
    bankName: String(f.get("bankName") ?? "").trim(),
    bankAddress: String(f.get("bankAddress") ?? "").trim(),
    aba: String(f.get("aba") ?? "").trim(),
    swift: String(f.get("swift") ?? "").trim(),
    beneficiaryName: String(f.get("beneficiaryName") ?? "").trim(),
    beneficiaryAddress: String(f.get("beneficiaryAddress") ?? "").trim(),
    accountNumber: String(f.get("accountNumber") ?? "").trim(),
  };
  if (!fields.bankName || !fields.bankAddress || !fields.aba || !fields.beneficiaryName || !fields.beneficiaryAddress || !fields.accountNumber) {
    fail(clientId, "Fill in every wire field (SWIFT is the only optional one).");
  }
  let r;
  try {
    r = await issueWireInstructions(commitmentId, fields);
  } catch (e) {
    fail(clientId, "Could not issue the wire document: " + (e instanceof Error ? e.message : "unknown error"));
  }
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: r!.clientEmail, action: "WIRE_INSTRUCTIONS_ISSUED", detail: `${r!.offeringName} (commitment #${commitmentId}) to account •••${fields.accountNumber.slice(-4)} at ${fields.bankName}` });
  await notifyClient(r!.clientEmail, "Your wire instructions are ready", "Wire instructions issued",
    `Your wire instructions for ${r!.offeringName} are ready in the portal. They show the account to send your funds to — please use only this copy, and disregard any wire instructions you may have received before.`,
    "View your documents", "/investor/documents", "If you weren't expecting this, contact us before sending any funds.");
  back(clientId);
}

export async function voidWireAction(instanceId: number, clientId: number) {
  const actor = await guardOp();
  must(await supabase().from("document_instances").update({ status: "VOIDED" }).eq("id", instanceId).eq("status", "ISSUED"));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: await clientEmail(clientId), action: "WIRE_INSTRUCTIONS_VOIDED", detail: `instance #${instanceId}` });
  back(clientId);
}

export async function uploadStaffDocAction(clientId: number, f: FormData) {
  const actor = await guardOp();
  const file = f.getAll("file").find((x): x is File => x instanceof File && x.size > 0);
  if (!file) return fail(clientId, "Choose a file to upload.");
  if (file.size > 15 * 1024 * 1024) return fail(clientId, "That file is over the 15 MB limit.");
  const displayName = String(f.get("displayName") ?? "").trim() || file.name;
  const row = must(await supabase().from("staff_documents").insert({ client_id: clientId, display_name: displayName, file_path: "pending", uploaded_by: actor }).select("id").single()) as any;
  const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, "-").slice(-80);
  const rel = path.join("storage", "generated", String(clientId), `staff-${row.id}-${safeName}`);
  await writePortalFile(rel, new Uint8Array(await file.arrayBuffer()));
  must(await supabase().from("staff_documents").update({ file_path: rel }).eq("id", row.id));
  const email = await clientEmail(clientId);
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: email, action: "STAFF_DOCUMENT_UPLOADED", detail: displayName });
  await notifyClient(email, "A new document is in your portal", "New document added",
    `We've added "${displayName}" to your documents in the investor portal.`,
    "View your documents", "/investor/documents", "Sign in with your portal email and password to view it.");
  back(clientId);
}

export async function voidStaffDocAction(docId: number, clientId: number) {
  const actor = await guardOp();
  must(await supabase().from("staff_documents").update({ status: "VOIDED" }).eq("id", docId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, clientEmail: await clientEmail(clientId), action: "STAFF_DOCUMENT_VOIDED", detail: `document #${docId}` });
  back(clientId);
}
