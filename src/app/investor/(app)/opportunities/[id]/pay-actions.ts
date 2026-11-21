"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCommitments } from "@/lib/queries";
import { cardPaymentsEnabled, createCardSession } from "@/lib/payments";

/** "Pay by card" on an offering's Send Funds step: opens an ePayVista hosted
 * checkout for the commitment's outstanding balance and sends the investor
 * there. The provider's page takes the card; the callback receiver
 * (/api/payments/epayvista) records the payment when it confirms. */
export async function payByCardAction(offeringPortalId: number): Promise<void> {
  const back = `/investor/opportunities/${offeringPortalId}`;
  const u = await requireUser(back);
  if (!cardPaymentsEnabled()) redirect(`${back}?payment=unavailable`);

  const mine = (await getCommitments(u.clientId)).find((c) => c.offeringPortalId === offeringPortalId);
  if (!mine) redirect(back);
  const balance = mine.desired - (mine.contributed ?? 0);
  if (balance <= 0) redirect(back);

  let url: string;
  try {
    const session = await createCardSession({
      commitmentId: mine.id, clientId: u.clientId, clientEmail: u.email,
      amountUsd: balance, offeringName: mine.offeringName, offeringPortalId,
    });
    url = session.url;
  } catch {
    redirect(`${back}?payment=error`);
  }
  redirect(url);
}
