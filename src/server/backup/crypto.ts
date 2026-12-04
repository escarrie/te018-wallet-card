/**
 * Chiffrement facultatif des archives (`BACKUP_ENCRYPTION_KEY`) : AES-256-GCM, clé dérivée par scrypt.
 * Format : "SWBK" | version (1 octet) | sel (16) | IV (12) | tag (16) | données chiffrées.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const MAGIC = Buffer.from("SWBK");
const VERSION = 1;
const HEADER = MAGIC.length + 1 + 16 + 12 + 16;

const deriveKey = (passphrase: string, salt: Buffer) => scryptSync(passphrase, salt, 32);

export function encryptBuffer(plain: Buffer, passphrase: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(passphrase, salt), iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, Buffer.from([VERSION]), salt, iv, cipher.getAuthTag(), data]);
}

export function decryptBuffer(enc: Buffer, passphrase: string): Buffer {
  if (enc.length < HEADER || !enc.subarray(0, 4).equals(MAGIC) || enc[4] !== VERSION) {
    throw new Error("Archive chiffrée invalide");
  }
  const salt = enc.subarray(5, 21);
  const iv = enc.subarray(21, 33);
  const tag = enc.subarray(33, 49);
  const decipher = createDecipheriv("aes-256-gcm", deriveKey(passphrase, salt), iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(enc.subarray(HEADER)), decipher.final()]);
  } catch {
    throw new Error("Déchiffrement impossible : clé BACKUP_ENCRYPTION_KEY incorrecte ou archive corrompue");
  }
}
