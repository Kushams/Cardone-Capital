import { readPortalFile } from "@/lib/storage";
import { getCurrentUser } from "@/lib/auth";

/** Serves an offering image staff uploaded from the operator console
 * (storage/uploads/offerings/<name>). Investor sign-in required, like every
 * other portal file. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401 });
  const name = (await params).name;
  if (!/^[A-Za-z0-9._-]+$/.test(name)) return new Response("Not found", { status: 404 });
  try {
    const buf = await readPortalFile(`storage/uploads/offerings/${name}`);
    const ext = name.split(".").pop()?.toLowerCase();
    const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=300" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
