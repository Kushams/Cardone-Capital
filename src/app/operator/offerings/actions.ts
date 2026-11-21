"use server";
import { redirect } from "next/navigation";
import path from "node:path";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../actions";
import { logActivity } from "@/lib/activity";
import { writePortalFile } from "@/lib/storage";

async function guardOp(): Promise<string> {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  return me.kind === "account" ? me.operator.email : "passphrase";
}
const back = (offeringDbId: number, extra = "ok=1"): never => redirect(`/operator/offerings/${offeringDbId}?${extra}`);
const fail = (offeringDbId: number, msg: string): never => back(offeringDbId, "err=" + encodeURIComponent(msg));

const TERM_FIELDS = ["pricePerShare", "targetRaise", "minimumInvestment", "investmentPeriod", "preferredReturn", "distributionSchedule"] as const;

export async function updateOfferingAction(offeringDbId: number, f: FormData) {
  const actor = await guardOp();
  const row = must(await supabase().from("offerings").select("data, name").eq("id", offeringDbId).maybeSingle()) as any;
  if (!row) fail(offeringDbId, "Offering not found.");
  const data = { ...(row.data as Record<string, unknown>) };
  for (const k of TERM_FIELDS) {
    const v = String(f.get(k) ?? "").trim();
    if (v) data[k] = v; else delete data[k];
  }
  const desc = String(f.get("description") ?? "").trim();
  if (desc) data.description = desc; else delete data.description;
  data.acceptingNew = f.get("acceptingNew") === "on";
  must(await supabase().from("offerings").update({ data }).eq("id", offeringDbId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, action: "OFFERING_UPDATED", detail: row.name });
  back(offeringDbId);
}

export async function uploadCardImageAction(offeringDbId: number, f: FormData) {
  const actor = await guardOp();
  const file = f.getAll("file").find((x): x is File => x instanceof File && x.size > 0);
  if (!file) return fail(offeringDbId, "Choose an image file.");
  if (file.size > 8 * 1024 * 1024) return fail(offeringDbId, "That image is over the 8 MB limit.");
  const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const row = must(await supabase().from("offerings").select("data, name, portal_id").eq("id", offeringDbId).maybeSingle()) as any;
  if (!row) fail(offeringDbId, "Offering not found.");
  const name = `offering-${row.portal_id}-card.${ext}`;
  const rel = path.join("storage", "uploads", "offerings", name);
  await writePortalFile(rel, new Uint8Array(await (file as File).arrayBuffer()));
  const data = { ...(row.data as Record<string, unknown>), cardImage: `/investor/files/offerings/${name}` };
  must(await supabase().from("offerings").update({ data }).eq("id", offeringDbId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, action: "OFFERING_IMAGE_UPDATED", detail: row.name });
  back(offeringDbId);
}

export async function addWireProfileAction(offeringDbId: number, f: FormData) {
  const actor = await guardOp();
  const g = (k: string) => String(f.get(k) ?? "").trim();
  if (!g("label") || !g("bankName") || !g("bankAddress") || !g("aba") || !g("beneficiaryName") || !g("beneficiaryAddress") || !g("accountNumber")) {
    fail(offeringDbId, "Fill in every profile field (SWIFT is the only optional one).");
  }
  const makeActive = f.get("makeActive") === "on";
  if (makeActive) must(await supabase().from("wire_profiles").update({ is_active: false }).eq("offering_id", offeringDbId).eq("is_active", true));
  must(await supabase().from("wire_profiles").insert({
    offering_id: offeringDbId, label: g("label"), bank_name: g("bankName"), bank_address: g("bankAddress"),
    aba: g("aba"), swift: g("swift") || null, beneficiary_name: g("beneficiaryName"),
    beneficiary_address: g("beneficiaryAddress"), account_number: g("accountNumber"),
    is_active: makeActive, created_by: actor,
  }));
  const o = must(await supabase().from("offerings").select("name").eq("id", offeringDbId).maybeSingle()) as any;
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, action: "WIRE_PROFILE_ADDED", detail: `${o?.name}: “${g("label")}”${makeActive ? " (now active)" : ""}` });
  back(offeringDbId);
}

export async function activateWireProfileAction(profileId: number, offeringDbId: number) {
  const actor = await guardOp();
  must(await supabase().from("wire_profiles").update({ is_active: false }).eq("offering_id", offeringDbId).eq("is_active", true));
  must(await supabase().from("wire_profiles").update({ is_active: true, updated_at: new Date().toISOString() }).eq("id", profileId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, action: "WIRE_PROFILE_ACTIVATED", detail: `profile #${profileId}` });
  back(offeringDbId);
}

export async function deleteWireProfileAction(profileId: number, offeringDbId: number) {
  const actor = await guardOp();
  must(await supabase().from("wire_profiles").delete().eq("id", profileId));
  await logActivity({ actorType: "OPERATOR", actorEmail: actor, action: "WIRE_PROFILE_DELETED", detail: `profile #${profileId}` });
  back(offeringDbId);
}
