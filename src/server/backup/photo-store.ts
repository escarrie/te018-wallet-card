/** Accès brut aux photos produits pour la sauvegarde / restauration : S3/MinIO ou disque local. */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { env } from "@/env";

export interface PhotoStore {
  readonly kind: "s3" | "disk";
  /** Clés (S3) ou chemins relatifs à `UPLOADS_DIR`, avec des `/`. */
  list(): Promise<string[]>;
  get(key: string): Promise<Buffer>;
  put(key: string, body: Buffer): Promise<void>;
  /** Vide le stockage (avant de recopier le contenu de l'archive). */
  clear(): Promise<void>;
}

export function diskPhotoStore(root: string): PhotoStore {
  const base = path.resolve(root);
  const safe = (key: string) => {
    const target = path.resolve(base, key);
    if (!target.startsWith(base + path.sep)) throw new Error(`Chemin de photo refusé : ${key}`);
    return target;
  };
  async function walk(dir: string): Promise<string[]> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    const out: string[] = [];
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...(await walk(full)));
      else if (e.isFile()) out.push(path.relative(base, full).split(path.sep).join("/"));
    }
    return out;
  }
  return {
    kind: "disk",
    list: async () => (await walk(base)).sort(),
    get: (key) => readFile(safe(key)),
    async put(key, body) {
      const target = safe(key);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, body);
    },
    async clear() {
      const entries = await readdir(base).catch(() => [] as string[]);
      await Promise.all(entries.map((e) => rm(path.join(base, e), { recursive: true, force: true })));
    },
  };
}

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  pathStyle: boolean;
}

export function s3PhotoStore(cfg: S3Config): PhotoStore {
  const client = new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: cfg.pathStyle,
    credentials: { accessKeyId: cfg.accessKey, secretAccessKey: cfg.secretKey },
  });
  const Bucket = cfg.bucket;
  async function list() {
    const keys: string[] = [];
    let ContinuationToken: string | undefined;
    do {
      const res = await client.send(new ListObjectsV2Command({ Bucket, ContinuationToken }));
      for (const o of res.Contents ?? []) if (o.Key) keys.push(o.Key);
      ContinuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (ContinuationToken);
    return keys.sort();
  }
  return {
    kind: "s3",
    list,
    async get(key) {
      const res = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      return Buffer.from(await res.Body!.transformToByteArray());
    },
    async put(key, body) {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: body,
          ContentType: key.endsWith(".webp") ? "image/webp" : undefined,
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
    },
    async clear() {
      const keys = await list();
      for (let i = 0; i < keys.length; i += 1000) {
        await client.send(
          new DeleteObjectsCommand({
            Bucket,
            Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
          }),
        );
      }
    },
  };
}

/** Stockage configuré (même règle que `saveProductImage` : S3 si `S3_ENDPOINT`, sinon disque). */
export function configuredPhotoStore(): PhotoStore {
  if (env.S3_ENDPOINT) {
    if (!env.S3_BUCKET_NAME) throw new Error("S3_BUCKET_NAME manquant");
    return s3PhotoStore({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET_NAME,
      accessKey: env.S3_ACCESS_KEY ?? "",
      secretKey: env.S3_SECRET_KEY ?? "",
      pathStyle: env.S3_PATH_STYLE,
    });
  }
  return diskPhotoStore(env.UPLOADS_DIR);
}
