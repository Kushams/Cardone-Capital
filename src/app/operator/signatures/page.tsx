import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../actions";
import { OperatorShell, th, td } from "../OperatorNav";
import { remindSignatureAction } from "./actions";

export const metadata: Metadata = { title: "Signatures | Operator console" };
const when = (v: unknown) => (v ? String(v).slice(0, 16).replace("T", " ") : "—");
const days = (v: unknown) => Math.max(0, Math.floor((Date.now() - new Date(String(v)).getTime()) / 86400000));

export default async function SignaturesPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  const sp = await searchParams;
  const rows = must(await supabase().from("signature_requests").select(`
      id, status, requested_at,
      investing_entities!inner ( name ),
      document_instances!inner ( document_templates!inner ( display_name ), commitments!inner ( offerings!inner ( name ) ), clients!inner ( email ) )`)
    .in("status", ["PENDING", "AGREED"]).order("requested_at")) as any[];
  return (
    <OperatorShell active="signatures" title="Pending signatures">
      {sp.ok && <p role="status" className="p-3 rounded bg-[#d1e7dd] mb-4">Reminder sent.</p>}
      {sp.err && <p role="alert" className="p-3 rounded bg-[#f8d7da] mb-4">{sp.err}</p>}
      {rows.length === 0 ? <p className="muted">Nothing is waiting for a signature. 🎉</p> : (
        <table className="w-full text-sm">
          <thead><tr className="border-b"><th className={th}>Client</th><th className={th}>Document</th><th className={th}>For</th><th className={th}>Entity</th><th className={th}>Requested</th><th className={th}>Waiting</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-b">
              <td className={td}>{r.document_instances.clients.email}</td>
              <td className={td}>{r.document_instances.document_templates.display_name}</td>
              <td className={td}>{r.document_instances.commitments.offerings.name}</td>
              <td className={td}>{r.investing_entities.name}</td>
              <td className={td}>{when(r.requested_at)}</td>
              <td className={td}>{days(r.requested_at)}d</td>
              <td className={td + " text-right"}><form action={remindSignatureAction.bind(null, r.id)}><button className="btn btn-primary !py-1">Send reminder</button></form></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <p className="text-sm muted mt-4">Every signature request still outstanding, oldest first. A reminder emails the client a link straight to their signing page.</p>
    </OperatorShell>
  );
}
