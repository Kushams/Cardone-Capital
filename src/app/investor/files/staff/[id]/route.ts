import { must, supabase } from "@/lib/supabase";
import { readPortalFile } from "@/lib/storage";
import { getCurrentUser } from "@/lib/auth";

/** Serves a document staff uploaded for THIS client (staff_documents). Scoped to the
 * logged-in client — never another's; voided documents are not served. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getCurrentUser();
  if (!u) return new Response("Unauthorized", { status: 401 });
  const id = Number((await params).id);
  const r = must(await supabase().from("staff_documents").select("client_id, file_path, display_name, status").eq("id", id).maybeSingle()) as any;
  if (!r || r.client_id !== u.clientId || r.status !== "ACTIVE") return new Response("Not found", { status: 404 });
  const buf = await readPortalFile(r.file_path);
  const name = String(r.display_name).replace(/["\\/]/g, "-");
  const isPdf = r.file_path.toLowerCase().endsWith(".pdf");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": isPdf ? "application/pdf" : "application/octet-stream",
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
