import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../actions";
import { OperatorShell, th, td } from "../OperatorNav";

export const metadata: Metadata = { title: "Offerings | Operator console" };

export default async function OfferingsPage() {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  const rows = must(await supabase().from("offerings").select("id, portal_id, kind, name, data").order("kind").order("sort_order")) as any[];
  return (
    <OperatorShell active="offerings" title="Offerings">
      <table className="w-full text-sm">
        <thead><tr className="border-b"><th className={th}>Offering</th><th className={th}>Kind</th><th className={th}>Minimum</th><th className={th}>Target raise</th><th className={th}>Open to new</th><th /></tr></thead>
        <tbody>{rows.map((o) => (
          <tr key={o.id} className="border-b">
            <td className={td}><b>{o.name}</b></td>
            <td className={td}>{o.kind === "new" ? "New offering" : "Recent / funded"}</td>
            <td className={td}>{o.data?.minimumInvestment ?? "—"}</td>
            <td className={td}>{o.data?.targetRaise ?? "—"}</td>
            <td className={td}>{o.kind === "new" ? (o.data?.acceptingNew === false ? "Closed" : "Open") : "—"}</td>
            <td className={td + " text-right"}><Link href={`/operator/offerings/${o.id}`} className="text-brand">Manage →</Link></td>
          </tr>
        ))}</tbody>
      </table>
      <p className="text-sm muted mt-4">Manage an offering to edit its terms, upload its card photo, close it to new investors, and keep its wire receiving accounts (profiles).</p>
    </OperatorShell>
  );
}
