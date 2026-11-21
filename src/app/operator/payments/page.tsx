import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { must, supabase } from "@/lib/supabase";
import { currentOperator } from "../actions";
import { OperatorShell, th, td } from "../OperatorNav";
import { fmtUSD } from "@/lib/catalog";
import { creditCryptoAction, rejectCryptoAction } from "./actions";

export const metadata: Metadata = { title: "Payments | Operator console" };
const when = (v: unknown) => (v ? String(v).slice(0, 16).replace("T", " ") : "—");

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const me = await currentOperator();
  if (!me) redirect("/operator");
  const sp = await searchParams;
  const sb = supabase();
  const reports = must(await sb.from("crypto_payment_reports").select(`
      id, asset, network, tx_hash, amount_text, status, client_email, created_at,
      commitments!inner ( offerings!inner ( name ) )`)
    .order("id", { ascending: false }).limit(100)) as any[];
  const sessions = must(await sb.from("card_payment_sessions").select(`
      id, reference_id, amount_usd, status, client_email, created_at, paid_at,
      commitments!inner ( offerings!inner ( name ) )`)
    .order("id", { ascending: false }).limit(100)) as any[];
  return (
    <OperatorShell active="payments" title="Payments">
      {sp.ok && <p role="status" className="p-3 rounded bg-[#d1e7dd] mb-4">Done.</p>}
      {sp.err && <p role="alert" className="p-3 rounded bg-[#f8d7da] mb-4">{sp.err}</p>}

      <section className="mb-10">
        <h2 className="text-2xl font-bold mb-3">Crypto payment reports</h2>
        <p className="text-sm muted mb-3">Investors who sent crypto to a published wallet report their transaction hash here. A report never credits anyone by itself — verify the transfer on the blockchain, then credit the USD amount you confirmed.</p>
        {reports.length === 0 ? <p className="muted">No crypto reports yet.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="border-b"><th className={th}>When</th><th className={th}>Client</th><th className={th}>For</th><th className={th}>Sent</th><th className={th}>Transaction hash</th><th className={th}>Status</th><th /></tr></thead>
            <tbody>{reports.map((r) => (
              <tr key={r.id} className="border-b align-top">
                <td className={td}>{when(r.created_at)}</td>
                <td className={td}>{r.client_email}</td>
                <td className={td}>{r.commitments.offerings.name}</td>
                <td className={td}>{r.asset} · {r.network}{r.amount_text ? <><br /><span className="muted">reported: {r.amount_text}</span></> : null}</td>
                <td className={td}><span className="font-mono text-xs break-all">{r.tx_hash}</span></td>
                <td className={td}>{r.status}</td>
                <td className={td + " text-right whitespace-nowrap"}>
                  {r.status === "REPORTED" && (
                    <>
                      <form action={creditCryptoAction.bind(null, r.id)} className="inline-flex gap-2 items-center mr-2">
                        <input name="amount" className="input w-[110px] !py-1" placeholder="USD amount" />
                        <button className="btn btn-primary !py-1">Verified — credit</button>
                      </form>
                      <form action={rejectCryptoAction.bind(null, r.id)} className="inline">
                        <button className="text-danger cursor-pointer">Reject</button>
                      </form>
                    </>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <section>
        <h2 className="text-2xl font-bold mb-3">Card payment sessions</h2>
        <p className="text-sm muted mb-3">Hosted-checkout sessions opened from the Pay by card button. PAID sessions credit their commitment automatically when the provider confirms. NEEDS_REVIEW means the provider's confirmation didn't match the session amount exactly — check it in the provider dashboard before crediting anything by hand (use Record payment in the client's workspace).</p>
        {sessions.length === 0 ? <p className="muted">No card sessions yet.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="border-b"><th className={th}>Opened</th><th className={th}>Client</th><th className={th}>For</th><th className={th}>Amount</th><th className={th}>Status</th><th className={th}>Reference</th></tr></thead>
            <tbody>{sessions.map((s) => (
              <tr key={s.id} className="border-b">
                <td className={td}>{when(s.created_at)}</td>
                <td className={td}>{s.client_email}</td>
                <td className={td}>{s.commitments.offerings.name}</td>
                <td className={td}>{fmtUSD(s.amount_usd)}</td>
                <td className={td}>{s.status}{s.status === "PAID" && s.paid_at ? ` · ${when(s.paid_at)}` : ""}</td>
                <td className={td}><span className="font-mono text-xs">{s.reference_id}</span></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </OperatorShell>
  );
}
