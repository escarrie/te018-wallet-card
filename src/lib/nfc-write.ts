/**
 * Programmation du lien public sur une carte via Web NFC (Chrome Android, plan 20).
 * Ordre : la carte posée doit être celle attendue (UID) → écriture → la carte est retirée puis reposée
 * → relecture conforme. Ce n'est qu'après la relecture que le serveur marque la carte comme programmée.
 */
import { isExpectedCardLink } from "./card-link";
import { tryNormalizeUid } from "./uid";

export type NfcWriteErrorCode =
  | "unsupported"
  | "permission-denied"
  | "wrong-card"
  | "removed-too-early"
  | "read-only"
  | "too-large"
  | "verify-failed"
  | "unknown";

export const NFC_WRITE_ERROR_MESSAGES: Record<NfcWriteErrorCode, string> = {
  unsupported: "Ce navigateur ne peut pas écrire sur les cartes : utilisez Chrome sur Android.",
  "permission-denied": "Autorisation NFC refusée : autorisez le NFC pour ce site dans Chrome.",
  "wrong-card": "Ce n'est pas la bonne carte : posez la carte de cette fiche.",
  "removed-too-early": "Carte retirée trop tôt : laissez-la contre le téléphone jusqu'à la confirmation.",
  "read-only": "Cette carte est verrouillée en lecture seule : le lien ne peut pas y être inscrit.",
  "too-large": "Carte pleine : le lien ne tient pas dans sa mémoire.",
  "verify-failed": "La relecture ne correspond pas : reprogrammez la carte.",
  unknown: "Écriture impossible : réessayez.",
};

export class NfcWriteError extends Error {
  constructor(public readonly code: NfcWriteErrorCode) {
    super(NFC_WRITE_ERROR_MESSAGES[code]);
  }
}

/** Traduit une erreur Web NFC (`DOMException`) en code métier. */
export function nfcWriteErrorCode(err: unknown): NfcWriteErrorCode {
  if (err instanceof NfcWriteError) return err.code;
  const name = (err as { name?: string })?.name;
  const message = String((err as { message?: string })?.message ?? "").toLowerCase();
  if (name === "NotAllowedError") return "permission-denied";
  if (name === "NetworkError" || name === "AbortError") return "removed-too-early";
  if (message.includes("read-only") || message.includes("read only")) return "read-only";
  if (message.includes("capacity") || message.includes("too large") || message.includes("size")) return "too-large";
  if (name === "NotSupportedError") return "read-only";
  return "unknown";
}

interface Reading extends Event {
  serialNumber: string;
  message?: { records: readonly { recordType: string; data?: DataView | null }[] };
}
interface Reader extends EventTarget {
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write(
    message: { records: { recordType: string; data: string }[] },
    options?: { signal?: AbortSignal; overwrite?: boolean },
  ): Promise<void>;
}

function urlsOf(event: Reading): (string | null)[] {
  return (event.message?.records ?? []).map((r) =>
    r.recordType === "url" && r.data ? new TextDecoder().decode(r.data) : null,
  );
}

export type NfcWriteStep = "waiting-card" | "writing" | "verify";

/**
 * Écrit `url` sur la carte d'UID `uid`, puis attend une relecture conforme. Résout `"already"` si la carte
 * portait déjà le lien, `"written"` après écriture et relecture. Rejette avec une `NfcWriteError`.
 */
export async function writeCardLink(opts: {
  url: string;
  uid: string;
  signal: AbortSignal;
  onStep?: (step: NfcWriteStep) => void;
}): Promise<"already" | "written"> {
  const Ctor = (window as unknown as { NDEFReader?: new () => Reader }).NDEFReader;
  if (!Ctor) throw new NfcWriteError("unsupported");
  const reader = new Ctor();
  opts.onStep?.("waiting-card");
  try {
    await reader.scan({ signal: opts.signal });
  } catch (err) {
    throw new NfcWriteError(nfcWriteErrorCode(err));
  }
  return new Promise((resolve, reject) => {
    let written = false;
    let busy = false;
    const fail = (code: NfcWriteErrorCode) => reject(new NfcWriteError(code));
    opts.signal.addEventListener("abort", () => fail("unknown"), { once: true });
    reader.addEventListener(
      "reading",
      (event) => {
        const e = event as Reading;
        if (busy) return;
        if (tryNormalizeUid(e.serialNumber, "hex") !== opts.uid) return fail("wrong-card");
        const ok = isExpectedCardLink(urlsOf(e), opts.url);
        if (written) return ok ? resolve("written") : fail("verify-failed");
        if (ok) return resolve("already");
        busy = true;
        opts.onStep?.("writing");
        reader
          .write({ records: [{ recordType: "url", data: opts.url }] }, { signal: opts.signal, overwrite: true })
          .then(() => {
            written = true;
            opts.onStep?.("verify");
          })
          .catch((err) => fail(nfcWriteErrorCode(err)))
          .finally(() => {
            busy = false;
          });
      },
      { signal: opts.signal },
    );
  });
}
