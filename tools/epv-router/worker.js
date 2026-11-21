// ePayVista callback fan-out.
//
// The payment provider allows ONE registered callback URL per merchant
// account. The demo account behind the user's sites serves two of them —
// this Cardone Capital portal and the World Bridge Meridian site — so the
// account's callback URL points here, and this Worker forwards every
// callback to both receivers, untouched (same body, same signature header).
//
// Each receiver verifies the HMAC signature itself and answers 200
// "unknown" for references it never opened, so the other site's payments
// are ignored silently. Receivers answer 5xx only when they own the
// reference and want the provider to retry — any 5xx is therefore
// propagated, so the provider retries the whole delivery (safe: both
// receivers are idempotent).
//
// At the Cardone handover this Worker is retired for the portal: Cardone's
// own merchant account registers the portal receiver directly. See
// docs/PAYMENTS-EPAYVISTA.md in the portal repo.

const TARGETS = [
  "https://investors.cardonecapitalportal.us/api/payments/epayvista",
  "https://rkevnmqofvqdmjujlrvd.supabase.co/functions/v1/epv-webhook",
];

export default {
  async fetch(req) {
    if (req.method !== "POST") return new Response("ok", { status: 200 });
    const body = await req.arrayBuffer();
    const headers = {
      "Content-Type": req.headers.get("content-type") ?? "application/json",
      "X-EPV-Signature": req.headers.get("x-epv-signature") ?? "",
    };
    const results = await Promise.all(TARGETS.map(async (target) => {
      try {
        const r = await fetch(target, { method: "POST", headers, body });
        const j = await r.json().catch(() => ({}));
        return { status: r.status, j };
      } catch {
        return { status: 0, j: {} };
      }
    }));
    if (results.some((r) => r.status >= 500)) {
      return Response.json({ ok: false, error: "a receiver asked for a retry" }, { status: 502 });
    }
    const handled = results.some((r) => r.status >= 200 && r.status < 300 && !r.j.unknown && !r.j.ignored);
    return Response.json(handled ? { ok: true } : { ok: true, unknown: true });
  },
};
