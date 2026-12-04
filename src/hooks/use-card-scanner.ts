"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { KeystrokeDetector, ScanDebouncer } from "@/lib/keystroke-detector";

/** Typage minimal de l'API Web NFC (Chrome Android). */
export interface NDEFRecordLike {
  recordType: string;
  data?: DataView | null;
}
export interface NDEFReadingEventLike extends Event {
  serialNumber: string;
  message?: { records: readonly NDEFRecordLike[] };
}
export interface NDEFReaderLike extends EventTarget {
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write?(
    message: { records: { recordType: string; data: string }[] },
    options?: { signal?: AbortSignal; overwrite?: boolean },
  ): Promise<void>;
}
declare global {
  interface Window {
    NDEFReader?: new () => NDEFReaderLike;
  }
}

export type ScanSource = "webnfc" | "keyboard";
export type ScannerMode = ScanSource;
export type ScannerStatus = "idle" | "scanning" | "unavailable" | "error";
/** Cause d'indisponibilité / d'erreur (messages adaptés dans l'écran NFC indisponible). */
export type ScannerError = "unsupported-browser" | "permission-denied" | "nfc-disabled" | "read-error";

const noop = () => () => {};

/** URL des enregistrements d'un message NDEF lu (`null` pour un enregistrement qui n'est pas une URL). */
export function ndefUrls(event: NDEFReadingEventLike): (string | null)[] {
  return (event.message?.records ?? []).map((r) => {
    if ((r.recordType !== "url" && r.recordType !== "absolute-url") || !r.data) return null;
    try {
      return new TextDecoder().decode(r.data);
    } catch {
      return null;
    }
  });
}

/** Informations complémentaires d'une lecture Web NFC : liens présents sur la carte (plan 20). */
export interface ScanMeta {
  urls: (string | null)[];
}

/** Web NFC disponible dans ce navigateur ? (rendu serveur : non) */
export function useWebNfcSupport(): boolean {
  return useSyncExternalStore(
    noop,
    () => typeof window !== "undefined" && "NDEFReader" in window,
    () => false,
  );
}

/** Appareil mobile (téléphone / tablette) ? Sert à expliquer l'absence de NFC. */
export function useIsMobileDevice(): boolean {
  return useSyncExternalStore(
    noop,
    () => {
      const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
      return nav.userAgentData?.mobile ?? /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    },
    () => false,
  );
}

export function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(target.type);
  }
  return false;
}

/** Champ « numéro de carte » : il accepte aussi un scan (un UID y est toujours plus long qu'un numéro gravé). */
export function acceptsScan(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.hasAttribute("data-scanner-field");
}

/** Vide un champ contrôlé par React après que le lecteur y a tapé l'UID. */
function clearField(input: HTMLInputElement) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Retour haptique court (+ bip optionnel) après une lecture réussie. */
export function scanFeedback(sound = false) {
  try {
    navigator.vibrate?.(60);
  } catch {
    /* ignoré */
  }
  if (!sound) return;
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch {
    /* ignoré */
  }
}

export interface UseCardScannerOptions {
  /** Appelé avec l'UID brut (non normalisé), sa source et, en Web NFC, le contenu NDEF lu. */
  onScan: (rawUid: string, source: ScanSource, meta?: ScanMeta) => void;
  enabled?: boolean;
  /** Écoute Web NFC si disponible (défaut : oui). */
  webNfc?: boolean;
  /** Écoute un lecteur USB clavier (défaut : oui). */
  keyboard?: boolean;
  sound?: boolean;
}

/**
 * Hook unique de lecture de carte :
 * - Web NFC (`NDEFReader`, `event.serialNumber`) si disponible ;
 * - sinon (et en plus) lecteur USB HID : frappe rapide terminée par Entrée, détectée par la vitesse.
 * Anti-rebond 1,5 s sur le même UID, nettoyage par AbortController au démontage.
 */
export function useCardScanner({
  onScan,
  enabled = true,
  webNfc = true,
  keyboard = true,
  sound = false,
}: UseCardScannerOptions) {
  const supportsNfc = useWebNfcSupport();
  const mode: ScannerMode = supportsNfc && webNfc ? "webnfc" : "keyboard";
  const [status, setStatus] = useState<ScannerStatus>("idle");
  const [error, setError] = useState<ScannerError | null>(null);
  const onScanRef = useRef(onScan);
  const debouncer = useRef(new ScanDebouncer(1500));
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const emit = useCallback(
    (raw: string, source: ScanSource, meta?: ScanMeta) => {
      if (!debouncer.current.accept(raw.toLowerCase(), Date.now())) return;
      scanFeedback(sound);
      onScanRef.current(raw, source, meta);
    },
    [sound],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("idle");
  }, []);

  const start = useCallback(async () => {
    if (mode !== "webnfc" || !window.NDEFReader) {
      setStatus("scanning");
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const reader = new window.NDEFReader();
      reader.addEventListener(
        "reading",
        (event) => {
          const e = event as NDEFReadingEventLike;
          emit(e.serialNumber, "webnfc", { urls: ndefUrls(e) });
        },
        { signal: controller.signal },
      );
      reader.addEventListener(
        "readingerror",
        () => {
          setError("read-error");
        },
        { signal: controller.signal },
      );
      await reader.scan({ signal: controller.signal });
      setError(null);
      setStatus("scanning");
    } catch (err) {
      if (controller.signal.aborted) return;
      const name = (err as DOMException)?.name;
      if (name === "NotAllowedError") {
        setError("permission-denied");
        setStatus("error");
      } else if (name === "NotSupportedError" || name === "NotReadableError") {
        setError("nfc-disabled");
        setStatus("unavailable");
      } else {
        setError("read-error");
        setStatus("error");
      }
    }
  }, [mode, emit]);

  // Web NFC : démarre automatiquement (si la permission est déjà accordée, aucune invite).
  useEffect(() => {
    if (!enabled || mode !== "webnfc") return;
    // Démarrage asynchrone hors du rendu.
    const id = window.setTimeout(() => void start(), 0);
    return () => {
      window.clearTimeout(id);
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [enabled, mode, start]);

  // Lecteur USB (clavier) : listener global, ignoré dans les vrais champs de saisie.
  useEffect(() => {
    if (!enabled || !keyboard) return;
    const detector = new KeystrokeDetector();
    const controller = new AbortController();
    window.addEventListener(
      "keydown",
      (e) => {
        if (isTextField(e.target) && !acceptsScan(e.target)) return;
        const result = detector.feed(e.key, e.timeStamp || performance.now());
        if (result) {
          e.preventDefault();
          if (acceptsScan(e.target)) clearField(e.target);
          emit(result, "keyboard");
        }
      },
      { signal: controller.signal },
    );
    return () => controller.abort();
  }, [enabled, keyboard, emit]);

  const effectiveStatus: ScannerStatus = mode === "keyboard" && enabled && status === "idle" ? "scanning" : status;
  return { mode, status: effectiveStatus, error, start, stop, supportsNfc };
}
