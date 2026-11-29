import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { env } from "@/env";
import { DomainError } from "@/server/errors";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif", "image/gif"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const LOCAL_PREFIX = "/api/uploads/";

let s3: S3Client | null = null;
function s3Client() {
  if (!env.S3_ENDPOINT) return null;
  s3 ??= new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_PATH_STYLE,
    credentials: { accessKeyId: env.S3_ACCESS_KEY ?? "", secretAccessKey: env.S3_SECRET_KEY ?? "" },
  });
  return s3;
}

/** Redimensionne en carré 512×512 WebP (recadrage centré). */
export async function toSquareWebp(input: Buffer): Promise<Buffer> {
  try {
    return await sharp(input).rotate().resize(512, 512, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw new DomainError("INVALID_IMAGE");
  }
}

/**
 * Enregistre la photo d'un produit et renvoie son URL publique :
 * S3/MinIO si `S3_ENDPOINT` est défini, sinon disque local (`UPLOADS_DIR`, servi par `/api/uploads/…`).
 */
export async function saveProductImage(file: File): Promise<string> {
  if (!ACCEPTED.includes(file.type) || file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    throw new DomainError("INVALID_IMAGE", { type: file.type, size: file.size });
  }
  const body = await toSquareWebp(Buffer.from(await file.arrayBuffer()));
  const key = `products/${randomUUID()}.webp`;
  const client = s3Client();
  if (client) {
    await client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET_NAME,
        Key: key,
        Body: body,
        ContentType: "image/webp",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    const base = env.S3_PUBLIC_URL ?? `${env.S3_ENDPOINT}/${env.S3_BUCKET_NAME}`;
    return `${base.replace(/\/$/, "")}/${key}`;
  }
  const target = path.join(path.resolve(env.UPLOADS_DIR), key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, body);
  return `${LOCAL_PREFIX}${key}`;
}

/** Lecture d'un fichier local (route `/api/uploads/[...path]`), protégée contre la traversée de dossiers. */
export async function readLocalUpload(segments: string[]): Promise<Buffer | null> {
  const root = path.resolve(env.UPLOADS_DIR);
  const target = path.resolve(root, ...segments);
  if (!target.startsWith(root + path.sep) || !/\.webp$/.test(target)) return null;
  try {
    return await readFile(target);
  } catch {
    return null;
  }
}
