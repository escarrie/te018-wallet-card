import { NextResponse } from "next/server";
import { CredentialsChangeRequiredError, requireAdmin, UnauthorizedError } from "@/server/auth";
import { readLocalUpload } from "@/server/storage";

/** Photos produits stockées sur disque (quand S3/MinIO n'est pas configuré). */
export async function GET(_req: Request, { params }: RouteContext<"/api/uploads/[...path]">) {
  try {
    await requireAdmin();
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof CredentialsChangeRequiredError)
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    throw err;
  }
  const { path } = await params;
  const file = await readLocalUpload(path);
  if (!file) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  return new NextResponse(new Uint8Array(file), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
