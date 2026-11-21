import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../../actions";
import { OperatorShell } from "../../OperatorNav";
import { updateOfferingAction, uploadCardImageAction, addWireProfileAction, activateWireProfileAction, deleteWireProfileAction } from "../actions";

export const metadata: Metadata = { title: "Manage offering | Operator console" };
const when = (v: unknown) => (v ? String(v).slice(0, 10) : "—");
const maskAcct = (a: string) => (a.length > 4 ? "•••" + a.slice(-4) : a);

export default async function ManageOffering({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  const dbId = Number((await params).id);
  const sp = await searchParams;
  const sb = supabase();
  const o = must(await sb.from("offerings").select("id, portal_id, kind, name, data").eq("id", dbId).maybeSingle()) as any;
  if (!o) redirect("/operator/offerings");
  const d = (o.data ?? {}) as Record<string, string | boolean | undefined>;
  const profiles = must(await sb.from("wire_profiles").select("*").eq("offering_id", dbId).order("id", { ascending: false })) as any[];
  const field = (name: string, label: string, value: unknown) => (
    <label><span className="label">{label}</span><input name={name} className="input" defaultValue={typeof value === "string" ? value : ""} /></label>
  );
  return (
    <OperatorShell active="offerings" title={o.name}>
      <p className="text-sm muted -mt-4 mb-6"><Link href="/operator/offerings" className="text-brand">← All offerings</Link> · {o.kind === "new" ? "New offering" : "Recent / funded"}</p>
      {sp.ok && <p role="status" className="p-3 rounded bg-[#d1e7dd] mb-4">Saved.</p>}
      {sp.err && <p role="alert" className="p-3 rounded bg-[#f8d7da] mb-4">{sp.err}</p>}

      <section className="mb-10">
        <h2 className="text-2xl font-bold mb-3">Terms &amp; description</h2>
        <form action={updateOfferingAction.bind(null, dbId)} className="grid sm:grid-cols-2 gap-3">
          {field("pricePerShare", "Price per share", d.pricePerShare)}
          {field("targetRaise", "Target raise", d.targetRaise)}
          {field("minimumInvestment", "Minimum investment", d.minimumInvestment)}
          {field("investmentPeriod", "Investment period", d.investmentPeriod)}
          {field("preferredReturn", "Preferred return", d.preferredReturn)}
          {field("distributionSchedule", "Distribution schedule", d.distributionSchedule)}
          <label className="sm:col-span-2"><span className="label">Description</span><textarea name="description" className="input" rows={5} defaultValue={typeof d.description === "string" ? d.description : ""} /></label>
          {o.kind === "new" && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="acceptingNew" defaultChecked={d.acceptingNew !== false} />
              Open to new investors (shown on the Opportunities page)
            </label>
          )}
          <div><button className="btn btn-primary">Save terms</button></div>
        </form>
        <p className="text-sm muted mt-2">Leave a field blank to clear it. Terms show on the offering page and dashboard cards exactly as written — only enter figures the firm has approved.</p>
      </section>

      <section className="mb-10">
        <h2 className="text-2xl font-bold mb-3">Card photo</h2>
        {typeof d.cardImage === "string" && d.cardImage ? <p className="text-sm mb-2">Current: <span className="font-mono text-xs">{d.cardImage}</span></p> : <p className="text-sm muted mb-2">No photo set — the portal shows a placeholder.</p>}
        <form action={uploadCardImageAction.bind(null, dbId)} className="flex gap-3 items-end">
          <label className="flex-1"><span className="label">Upload a new card photo (max 8 MB)</span><input name="file" type="file" accept="image/*" required className="input" /></label>
          <button className="btn btn-primary">Upload</button>
        </form>
      </section>

      {o.kind === "new" && (
        <section>
          <h2 className="text-2xl font-bold mb-3">Wire receiving accounts</h2>
          <p className="text-sm muted mb-3">The accounts wire instructions for this fund can be issued from. Exactly one can be <b>active</b> — issuing pre-fills from the active profile, so the accounts team's current account is always the default and a stale one is never used by accident.</p>
          {profiles.length === 0 ? <p className="muted mb-3">No profiles yet.</p> : profiles.map((p) => (
            <div key={p.id} className="border rounded p-3 mb-2 text-sm flex flex-wrap justify-between gap-2">
              <div>
                <b>{p.label}</b> {p.is_active && <span className="text-[#3c8627] font-bold">· ACTIVE</span>}
                <br />{p.bank_name} — {p.bank_address}
                <br />ABA {p.aba}{p.swift ? ` · SWIFT ${p.swift}` : ""} · Account {maskAcct(p.account_number)} · Beneficiary {p.beneficiary_name}, {p.beneficiary_address}
                <br /><span className="muted">Added by {p.created_by ?? "—"} · {when(p.created_at)}</span>
              </div>
              <div className="flex gap-3 items-start">
                {!p.is_active && <form action={activateWireProfileAction.bind(null, p.id, dbId)}><button className="text-brand cursor-pointer">Make active</button></form>}
                <form action={deleteWireProfileAction.bind(null, p.id, dbId)}><button className="text-danger cursor-pointer">Delete</button></form>
              </div>
            </div>
          ))}
          <form action={addWireProfileAction.bind(null, dbId)} className="grid sm:grid-cols-2 gap-3 mt-4">
            <label><span className="label">Label (e.g. City National — operating)</span><input name="label" className="input" /></label>
            <label><span className="label">Beneficiary bank</span><input name="bankName" className="input" /></label>
            <label><span className="label">Bank address</span><input name="bankAddress" className="input" /></label>
            <label><span className="label">ABA / routing</span><input name="aba" className="input" /></label>
            <label><span className="label">SWIFT (optional)</span><input name="swift" className="input" /></label>
            <label><span className="label">Beneficiary name</span><input name="beneficiaryName" className="input" defaultValue={o.name.toUpperCase()} /></label>
            <label><span className="label">Beneficiary address</span><input name="beneficiaryAddress" className="input" /></label>
            <label><span className="label">Account number</span><input name="accountNumber" className="input" /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="makeActive" /> Make this the active account</label>
            <div><button className="btn btn-primary">Add profile</button></div>
          </form>
        </section>
      )}
    </OperatorShell>
  );
}
