/**
 * Détection d'un lecteur USB HID (mode clavier) par la vitesse de frappe :
 * un lecteur « tape » l'UID en quelques millisecondes puis Entrée ; un humain est bien plus lent.
 * Fonction pure (pas de DOM) : testée unitairement.
 */
export interface KeystrokeDetectorOptions {
  /** Intervalle moyen maximal entre deux touches (ms). */
  maxAverageIntervalMs?: number;
  /** Nombre minimal de caractères avant Entrée. */
  minLength?: number;
  /** Inactivité au-delà de laquelle le tampon est vidé (ms). */
  resetAfterMs?: number;
}

export class KeystrokeDetector {
  private buffer = "";
  private times: number[] = [];
  private readonly maxAvg: number;
  private readonly minLength: number;
  private readonly resetAfter: number;

  constructor(options: KeystrokeDetectorOptions = {}) {
    this.maxAvg = options.maxAverageIntervalMs ?? 35;
    this.minLength = options.minLength ?? 8;
    this.resetAfter = options.resetAfterMs ?? 100;
  }

  /**
   * Fournit une touche (valeur de `KeyboardEvent.key`) et son horodatage.
   * Renvoie la chaîne lue si Entrée termine une saisie de lecteur, sinon null.
   */
  feed(key: string, timestamp: number): string | null {
    const last = this.times[this.times.length - 1];
    if (last !== undefined && timestamp - last > this.resetAfter) this.reset();

    if (key === "Enter") {
      const result = this.isScan() ? this.buffer : null;
      this.reset();
      return result;
    }
    if (key.length !== 1) return null; // Shift, Tab… ignorés
    this.buffer += key;
    this.times.push(timestamp);
    return null;
  }

  /** Nombre de caractères en attente (utile pour savoir si une saisie de lecteur est en cours). */
  get pending(): number {
    return this.buffer.length;
  }

  reset() {
    this.buffer = "";
    this.times = [];
  }

  private isScan(): boolean {
    if (this.buffer.length < this.minLength) return false;
    const span = this.times[this.times.length - 1] - this.times[0];
    const average = span / (this.times.length - 1);
    return average < this.maxAvg;
  }
}

/** Anti-rebond : ignore le même UID relu dans la fenêtre donnée. */
export class ScanDebouncer {
  private lastUid: string | null = null;
  private lastAt = 0;
  constructor(private readonly windowMs = 1500) {}

  accept(uid: string, now: number): boolean {
    if (uid === this.lastUid && now - this.lastAt < this.windowMs) return false;
    this.lastUid = uid;
    this.lastAt = now;
    return true;
  }
}
