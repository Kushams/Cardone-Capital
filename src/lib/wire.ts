import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import path from "node:path";
import { must, supabase } from "./supabase";
import { writePortalFile } from "./storage";

/**
 * Staff-issued wire instructions.
 *
 * There is deliberately NO shared wire document in the portal: a static PDF
 * goes stale the moment the receiving account changes. Instead, staff keep
 * the live receiving accounts as wire profiles (one ACTIVE per offering)
 * and, when a client is ready to fund, issue a wire document for that
 * client's commitment. The PDF replicates the firm's existing one-page
 * "Domestic or International Wire Instructions" form exactly — same title,
 * same fields, same footer — with the profile's bank details filled in and
 * the wire memo pre-filled with the client's investing entity name.
 * Issuing again supersedes the previous copy (it is VOIDED and disappears
 * from the client's lists), so a client can never act on an old account.
 */

export interface WireFields {
  bankName: string;
  bankAddress: string;
  aba: string;
  swift: string;
  beneficiaryName: string;
  beneficiaryAddress: string;
  accountNumber: string;
}

const safe = (s: string) => s.replace(/[^\x20-\x7E -ÿ‘’“”–—•]/g, "?");

function wrap(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const words = safe(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? line + " " + w : w;
    if (font.widthOfTextAtSize(next, size) > maxWidth && line) { lines.push(line); line = w; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export async function buildWireInstructionsPdf(f: WireFields & { entityName: string }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const H = await pdf.embedFont(StandardFonts.Helvetica);
  const HB = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0, 0, 0);
  const centered = (text: string, y: number, size: number, font: PDFFont) => {
    page.drawText(safe(text), { x: (612 - font.widthOfTextAtSize(safe(text), size)) / 2, y, size, font, color: ink });
  };

  centered("Domestic or International Wire Instructions", 726, 15, HB);
  centered("US Dollar Only", 700, 11.5, H);
  const intro = [
    "Please type the requested information onto the form. Once you have completed the form,",
    "print out a copy of the instructions. You will then need to supply these instructions when",
    "sending a USD domestic or foreign wire.",
  ];
  intro.forEach((l, i) => centered(l, 672 - i * 14, 10, H));

  const labelX = 54, valueX = 272, valueW = 612 - valueX - 48;
  let y = 606;
  const row = (label: string, value: string) => {
    page.drawText(label, { x: labelX, y, size: 11, font: H, color: ink });
    const lines = wrap(H, value, 11, valueW);
    lines.forEach((l, i) => page.drawText(l, { x: valueX, y: y - i * 14, size: 11, font: H, color: ink }));
    y -= 14 * lines.length + 14;
  };
  row("Beneficiary Bank:", f.bankName.toUpperCase());
  row("Beneficiary Bank Address:", f.bankAddress);
  row("Beneficiary Bank ABA:", f.aba);
  if (f.swift) row("Beneficiary Bank Swift:", f.swift);
  row("Beneficiary Name:", f.beneficiaryName.toUpperCase());
  row("Street Address, City, State:", f.beneficiaryAddress);
  row("Beneficiary Account:", f.accountNumber);
  row("Wire Memo (Investing Entity Name):", f.entityName);

  y -= 16;
  const blank = (label: string) => {
    page.drawText(label, { x: labelX + 24, y, size: 11, font: H, color: ink });
    const lx = labelX + 24 + H.widthOfTextAtSize(label, 11) + 10;
    page.drawLine({ start: { x: lx, y: y - 2 }, end: { x: 540, y: y - 2 }, thickness: 0.6, color: ink });
    y -= 34;
  };
  blank("Name(s) on Account:");
  blank("Amount ($):");
  blank("Signature:");

  centered("Please call with questions: (305) 407-0276", 84, 10.5, H);
  pdf.setTitle(""); pdf.setAuthor(""); pdf.setSubject(""); pdf.setCreator(""); pdf.setProducer("");
  return pdf.save();
}

export interface IssueResult { instanceId: number; clientEmail: string; offeringName: string; entityName: string }

/** Issues (or re-issues) the wire document for one commitment from the given
 * bank fields. Any previously ISSUED wire document for the commitment is
 * voided first, so exactly one live copy exists per commitment. */
export async function issueWireInstructions(commitmentId: number, f: WireFields): Promise<IssueResult> {
  const c = must(await supabase().from("commitments").select(`
      id, investing_entity_id,
      investing_entities!inner ( id, name, client_id, clients!inner ( email ) ),
      offerings!inner ( id, name )`)
    .eq("id", commitmentId).maybeSingle()) as any;
  if (!c) throw new Error("commitment not found: " + commitmentId);
  const clientId = c.investing_entities.client_id as number;
  const clientEmail = c.investing_entities.clients.email as string;
  const entityName = c.investing_entities.name as string;
  const offeringName = c.offerings.name as string;

  const tpl = must(await supabase().from("document_templates").select("id")
    .eq("offering_id", c.offerings.id).eq("doc_type", "WIRE_INSTRUCTIONS").maybeSingle()) as any;
  if (!tpl) throw new Error("no wire instructions template for offering " + c.offerings.id);

  await supabase().from("document_instances").update({ status: "VOIDED" })
    .eq("commitment_id", commitmentId).eq("template_id", tpl.id).eq("status", "ISSUED");

  const inst = must(await supabase().from("document_instances").insert({
    template_id: tpl.id, client_id: clientId, investing_entity_id: c.investing_entity_id,
    commitment_id: commitmentId, status: "ISSUED", requested_at: new Date().toISOString(),
  }).select("id").single()) as any;

  const bytes = await buildWireInstructionsPdf({ ...f, entityName });
  const rel = path.join("storage", "generated", String(clientId), `${inst.id}.pdf`);
  await writePortalFile(rel, bytes);
  must(await supabase().from("document_instances").update({ generated_file_path: rel }).eq("id", inst.id));
  return { instanceId: inst.id as number, clientEmail, offeringName, entityName };
}
