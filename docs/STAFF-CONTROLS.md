# Staff controls (operator console) — how they work

Built 2026-11-21. The operator console at `/operator` is now a small staff
workspace with five areas (nav at the top of every page): **Overview**,
**Clients**, **Payments**, **Signatures**, **Offerings**.

## Wire instructions — staff-issued only

There is **no shared wire document anywhere in the client portal** any more.
The four static per-fund wire PDFs were a stale-account risk: a client could
wire to an account the firm no longer uses. Now:

- The wire masters are hidden from every client-facing list (Documents,
  offering pages, Download All) and the master file route refuses them.
- Staff keep the live receiving accounts as **wire profiles** per fund
  (Offerings → Manage → Wire receiving accounts). Exactly one profile per
  fund can be **active** — that is the accounts team's source of truth for
  "which account is live right now".
- When a client is ready to fund, staff open the client's workspace, pick
  their commitment, and **Issue** the wire document. The fields prefill from
  the fund's active profile and can be edited for a one-off. The system
  generates the firm's standard one-page "Domestic or International Wire
  Instructions" form (`src/lib/wire.ts`) with the wire memo pre-filled with
  the client's investing entity name, files it in that client's documents
  only, and emails them.
- **Re-issuing replaces**: the previous copy is voided and disappears from
  the client's lists, so a client can never hold two conflicting wire
  documents. Staff can also void an issued copy without re-issuing.
- Data: `wire_profiles` (migration 0010); issued copies are
  `document_instances` with status `ISSUED` / `VOIDED` (migration 0011).

## Client workspace (`/operator/clients/<id>`)

Everything for one client in one place: entities with masked Tax IDs,
commitments, documents, staff uploads, notes and activity.

- **Commitment controls**: record an offline payment (wire / check /
  electronic / card / crypto, with a reference) — it credits the commitment
  and emails the client; change the desired amount; cancel / reactivate.
- **Document controls**: upload a file straight into the client's document
  list (executed copies, K-1s, letters) — `staff_documents`, served only to
  that client, voidable. Wire issuing lives here too (above).
- **Staff notes**: internal only (`client_notes`); clients never see them.
- **Activity**: everything recorded for that client, newest first.

## Payments inbox (`/operator/payments`)

- **Crypto reports**: investors who sent crypto to a published wallet and
  reported their transaction hash. A report never credits anyone by itself —
  staff verify on-chain, then **Verified — credit** with the confirmed USD
  amount (credits the commitment, emails the client) or **Reject**.
- **Card sessions**: every hosted-checkout session with its status. PAID
  credits automatically (see PAYMENTS-EPAYVISTA.md); NEEDS_REVIEW rows are
  checked in the provider dashboard and, if good, credited by hand via
  Record payment in the client's workspace.

## Signatures (`/operator/signatures`)

Every signature request still outstanding across all clients, oldest first,
with a one-click **Send reminder** that emails the client a link straight to
the signing page.

## Offerings (`/operator/offerings`)

Per offering: edit the displayed terms (price per share, target raise,
minimum, period, preferred return, distribution schedule) and description,
upload the card photo, and — for new offerings — close/open it to new
investors (closed offerings leave the Opportunities list; existing clients
keep their access) and manage its wire profiles. Only enter figures the
firm has approved; the portal shows them exactly as written.
