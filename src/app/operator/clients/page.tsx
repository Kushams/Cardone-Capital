import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../actions";
import { OperatorShell, th, td } from "../OperatorNav";
import { fmtUSD } from "@/lib/catalog";

export const metadata: Metadata = { title: "Clients | Operator console" };

export default async function ClientsPage() {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  const sb = supabase();
  const clients = must(await sb.from("clients").select("id, full_name, email, onboarding_completed_at, created_at").order("id")) as any[];
  const commits = must(await sb.from("commitments").select("id, desired_commitment, contributed, investing_entities!inner ( client_id )")) as any[];
  const byClient = new Map<number, { n: number; desired: number; contributed: number }>();
  for (const c of commits) {
    const cid = c.investing_entities.client_id as number;
    const cur = byClient.get(cid) ?? { n: 0, desired: 0, contributed: 0 };
    cur.n += 1; cur.desired += c.desired_commitment ?? 0; cur.contributed += c.contributed ?? 0;
    byClient.set(cid, cur);
  }
  return (
    <OperatorShell active="clients" title="Clients">
      {clients.length === 0 ? <p className="muted">No clients yet — clients appear here once they set their password and onboard.</p> : (
        <table className="w-full text-sm">
          <thead><tr className="border-b"><th className={th}>Client</th><th className={th}>Onboarded</th><th className={th}>Commitments</th><th className={th}>Desired</th><th className={th}>Contributed</th><th /></tr></thead>
          <tbody>
            {clients.map((c) => {
              const agg = byClient.get(c.id) ?? { n: 0, desired: 0, contributed: 0 };
              return (
                <tr key={c.id} className="border-b">
                  <td className={td}><b>{c.full_name || "—"}</b><br /><span className="muted">{c.email}</span></td>
                  <td className={td}>{c.onboarding_completed_at ? String(c.onboarding_completed_at).slice(0, 10) : "not yet"}</td>
                  <td className={td}>{agg.n}</td>
                  <td className={td}>{agg.n ? fmtUSD(agg.desired) : "—"}</td>
                  <td className={td}>{agg.n ? fmtUSD(agg.contributed) : "—"}</td>
                  <td className={td + " text-right"}><Link href={`/operator/clients/${c.id}`} className="text-brand">Open workspace →</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="text-sm muted mt-4">The workspace holds everything for one client: entities, commitments and their controls, documents, wire instructions, notes and activity.</p>
    </OperatorShell>
  );
}
