import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../../actions";
import { OperatorShell, th, td } from "../../OperatorNav";
import { fmtUSD } from "@/lib/catalog";
import { getEntities, entityMaskedTaxId, formatAddress } from "@/lib/queries";
import { addNoteAction, recordPaymentAction, updateDesiredAction, toggleCommitmentAction, issueWireAction, voidWireAction, uploadStaffDocAction, voidStaffDocAction } from "./actions";

export const metadata: Metadata = { title: "Client workspace | Operator console" };
const when = (v: unknown) => (v ? String(v).slice(0, 16).replace("T", " ") : "—");

export default async function ClientWorkspace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  const clientId = Number((await params).id);
  const sp = await searchParams;
  const sb = supabase();
  const client = must(await sb.from("clients").select("*").eq("id", clientId).maybeSingle()) as any;
  if (!client) redirect("/operator/clients");
  const entities = await getEntities(clientId);
  const commits = must(await sb.from("commitments").select(`
      id, desired_commitment, contributed, status,
      investing_entities!inner ( id, name ),
      offerings!inner ( id, name, portal_id )`)
    .eq("investing_entities.client_id", clientId).order("id")) as any[];
  const instances = must(await sb.from("document_instances").select(`
      id, status, requested_at, signed_at,
      document_templates!inner ( display_name, doc_type ),
      commitments!inner ( id, offerings!inner ( name ) )`)
    .eq("client_id", clientId).order("id", { ascending: false })) as any[];
  const sigs = must(await sb.from("signature_requests").select(`
      id, status, requested_at, signed_at,
      document_instances!inner ( document_templates!inner ( display_name ) )`)
    .eq("document_instances.client_id", clientId).order("id", { ascending: false })) as any[];
  const uploads = must(await sb.from("client_uploads").select("id, original_name, uploaded_at").eq("client_id", clientId).order("id", { ascending: false })) as any[];
  const staffDocs = must(await sb.from("staff_documents").select("id, display_name, status, uploaded_by, created_at").eq("client_id", clientId).order("id", { ascending: false })) as any[];
  const notes = must(await sb.from("client_notes").select("id, author, body, created_at").eq("client_id", clientId).order("id", { ascending: false })) as any[];
  const activity = must(await sb.from("activity_events").select("id, actor_type, actor_email, action, detail, created_at").eq("client_email", client.email).order("id", { ascending: false }).limit(50)) as any[];
  const offeringIds = [...new Set(commits.map((c) => c.offerings.id))] as number[];
  const profiles = offeringIds.length ? must(await sb.from("wire_profiles").select("*").in("offering_id", offeringIds).order("id", { ascending: false })) as any[] : [];
  const wireByCommitment = new Map<number, any>();
  for (const i of instances) if (i.document_templates.doc_type === "WIRE_INSTRUCTIONS" && i.status === "ISSUED") wireByCommitment.set(i.commitments.id, i);

  return (
    <OperatorShell active="clients" title={client.full_name || client.email}>
      <p className="text-sm muted -mt-4 mb-6">
        <Link href="/operator/clients" className="text-brand">← All clients</Link> · {client.email}
        {client.phone ? ` · ${client.phone}` : ""} · {client.onboarding_completed_at ? `Onboarded ${String(client.onboarding_completed_at).slice(0, 10)}` : "Not onboarded yet"}
        {client.address ? <><br />{client.address}</> : null}
      </p>
      {sp.ok && <p role="status" className="p-3 rounded bg-[#d1e7dd] mb-4">Done.</p>}
      {sp.err && <p role="alert" className="p-3 rounded bg-[#f8d7da] mb-4">{sp.err}</p>}

      <section className="mb-10">
        <h2 className="text-2xl font-bold mb-3">Investing entities</h2>
        {entities.length === 0 ? <p className="muted">None yet.</p> : (
          <table className="w-full text-sm"><thead><tr className="border-b"><th className={th}>Entity</th><th className={th}>Type</th><th className={th}>Holding title</th><th className={th}>Tax ID</th><th className={th}>Tax address</th></tr></thead>
            <tbody>{entities.map((e) => (
              <tr key={e.id} className="border-b"><td className={td}><b>{e.name}</b></td><td className={td}>{e.entity_type ?? "—"}</td><td className={td}>{e.holding_title ?? "—"}</td><td className={td}>{entityMaskedTaxId(e)}</td><td className={td}>{formatAddress(e.tax_address)}</td></tr>
            ))}</tbody></table>
        )}
      </section>

      <section className="mb-10">
        <h2 className="text-2xl font-bold mb-3">Commitments</h2>
        {commits.length === 0 ? <p className="muted">No commitments yet — create one from the Overview page.</p> : commits.map((c) => {
          const activeProfile = profiles.find((p) => p.offering_id === c.offerings.id && p.is_active);
          const issued = wireByCommitment.get(c.id);
          return (
            <div key={c.id} className="border rounded p-4 mb-4">
              <div className="flex flex-wrap justify-between gap-2">
                <p><b>{c.offerings.name}</b> · via {c.investing_entities.name} · <span className="muted">{c.status}</span></p>
                <p className="text-sm">{fmtUSD(c.contributed ?? 0)} of {fmtUSD(c.desired_commitment)} contributed</p>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-3 mt-3 text-sm">
                <form action={recordPaymentAction.bind(null, c.id, clientId)} className="flex gap-2 items-end">
                  <label><span className="label">Record payment (USD)</span><input name="amount" className="input w-[130px]" placeholder="50,000" /></label>
                  <label><span className="label">Method</span><select name="method" className="input"><option>Wire</option><option>Check</option><option>Electronic</option><option>Card</option><option>Crypto</option></select></label>
                  <label><span className="label">Reference</span><input name="reference" className="input w-[130px]" /></label>
                  <button className="btn btn-primary !py-1">Record</button>
                </form>
                <form action={updateDesiredAction.bind(null, c.id, clientId)} className="flex gap-2 items-end">
                  <label><span className="label">Change desired (USD)</span><input name="amount" className="input w-[130px]" defaultValue={c.desired_commitment.toLocaleString()} /></label>
                  <button className="btn btn-secondary !py-1">Update</button>
                </form>
                <form action={toggleCommitmentAction.bind(null, c.id, clientId)} className="self-end">
                  <button className={c.status === "CANCELLED" ? "text-brand cursor-pointer" : "text-danger cursor-pointer"}>{c.status === "CANCELLED" ? "Reactivate commitment" : "Cancel commitment"}</button>
                </form>
              </div>
              <div className="border-t mt-4 pt-4">
                <p className="font-bold text-sm">Wire instructions {issued ? <span className="muted font-normal">— issued {when(issued.requested_at)} (instance #{issued.id})</span> : <span className="muted font-normal">— none issued; the client sees no wire document until you issue one</span>}</p>
                {issued && (
                  <form action={voidWireAction.bind(null, issued.id, clientId)} className="mt-1">
                    <button className="text-danger cursor-pointer text-sm">Void the issued copy</button>
                  </form>
                )}
                <form action={issueWireAction.bind(null, c.id, clientId)} className="grid sm:grid-cols-2 gap-3 mt-3">
                  <label><span className="label">Beneficiary bank</span><input name="bankName" className="input" defaultValue={activeProfile?.bank_name ?? ""} /></label>
                  <label><span className="label">Bank address</span><input name="bankAddress" className="input" defaultValue={activeProfile?.bank_address ?? ""} /></label>
                  <label><span className="label">ABA / routing</span><input name="aba" className="input" defaultValue={activeProfile?.aba ?? ""} /></label>
                  <label><span className="label">SWIFT (optional)</span><input name="swift" className="input" defaultValue={activeProfile?.swift ?? ""} /></label>
                  <label><span className="label">Beneficiary name</span><input name="beneficiaryName" className="input" defaultValue={activeProfile?.beneficiary_name ?? c.offerings.name.toUpperCase()} /></label>
                  <label><span className="label">Beneficiary address</span><input name="beneficiaryAddress" className="input" defaultValue={activeProfile?.beneficiary_address ?? ""} /></label>
                  <label><span className="label">Account number</span><input name="accountNumber" className="input" defaultValue={activeProfile?.account_number ?? ""} /></label>
                  <div className="self-end">
                    <button className="btn btn-primary">{issued ? "Re-issue (replaces the client's copy)" : "Issue to client"}</button>
                  </div>
                </form>
                <p className="text-xs muted mt-2">{activeProfile ? <>Fields prefilled from the active wire profile “{activeProfile.label}” for this fund — manage profiles on the Offerings page. </> : <>No active wire profile for this fund yet — type the details, or save a profile on the Offerings page. </>}Issuing generates the standard one-page wire form with these details and emails the client.</p>
              </div>
            </div>
          );
        })}
      </section>

      <section className="mb-10">
        <h2 className="text-2xl font-bold mb-3">Documents</h2>
        <table className="w-full text-sm"><thead><tr className="border-b"><th className={th}>Document</th><th className={th}>For</th><th className={th}>Status</th><th className={th}>Requested</th><th className={th}>Signed</th></tr></thead>
          <tbody>
            {instances.map((i) => (
              <tr key={i.id} className="border-b"><td className={td}>{i.document_templates.display_name}</td><td className={td}>{i.commitments.offerings.name}</td><td className={td}>{i.status}</td><td className={td}>{when(i.requested_at)}</td><td className={td}>{when(i.signed_at)}</td></tr>
            ))}
            {staffDocs.map((d) => (
              <tr key={"s" + d.id} className="border-b"><td className={td}>{d.display_name} <span className="muted">(staff upload)</span></td><td className={td}>—</td><td className={td}>{d.status}</td><td className={td}>{when(d.created_at)}</td>
                <td className={td}>{d.status === "ACTIVE" && <form action={voidStaffDocAction.bind(null, d.id, clientId)}><button className="text-danger cursor-pointer">Void</button></form>}</td></tr>
            ))}
          </tbody></table>
        <form action={uploadStaffDocAction.bind(null, clientId)} className="flex flex-wrap gap-3 items-end mt-4">
          <label className="flex-1 min-w-[220px]"><span className="label">Upload a document for this client</span><input name="file" type="file" required className="input" /></label>
          <label className="flex-1 min-w-[220px]"><span className="label">Display name (optional)</span><input name="displayName" className="input" placeholder="e.g. 2026 K-1 — Fund 29" /></label>
          <button className="btn btn-primary">Upload</button>
        </form>
        {sigs.length > 0 && <p className="text-sm muted mt-3">Signature requests: {sigs.map((s) => `${s.document_instances.document_templates.display_name} — ${s.status}`).join(" · ")}</p>}
        {uploads.length > 0 && <p className="text-sm muted mt-2">Client uploads: {uploads.map((u) => u.original_name).join(" · ")}</p>}
      </section>

      <section className="mb-10">
        <h2 className="text-2xl font-bold mb-3">Staff notes</h2>
        {notes.map((n) => (
          <div key={n.id} className="border rounded p-3 mb-2 text-sm">
            <p>{n.body}</p>
            <p className="muted mt-1">{n.author} · {when(n.created_at)}</p>
          </div>
        ))}
        <form action={addNoteAction.bind(null, clientId)} className="flex gap-3 items-end mt-3">
          <label className="flex-1"><span className="label">Add a note (staff only — clients never see these)</span><input name="body" required className="input" placeholder="Called about the wire; sending Friday…" /></label>
          <button className="btn btn-primary">Add note</button>
        </form>
      </section>

      <section>
        <h2 className="text-2xl font-bold mb-3">Activity</h2>
        {activity.length === 0 ? <p className="muted">Nothing recorded for this client yet.</p> : (
          <div className="border rounded divide-y">
            {activity.map((e) => (
              <div key={e.id} className="px-3 py-2 text-sm flex flex-wrap gap-x-3">
                <span className="muted">{when(e.created_at)}</span><b>{e.action}</b>
                <span>{e.actor_type === "OPERATOR" ? "staff" : e.actor_type === "CLIENT" ? "client" : "system"}: {e.actor_email ?? "—"}</span>
                {e.detail ? <span className="muted">{e.detail}</span> : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </OperatorShell>
  );
}
