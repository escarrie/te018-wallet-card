/**
 * Contournement dev uniquement : les « performance tracks » de React (dev) appellent parfois
 * `performance.measure` avec un horodatage négatif après une navigation client. Chrome l'ignore
 * en console, mais Safari lève « TypeError: Type error » et Next.js affiche l'overlay d'erreur
 * (vu après un scan de carte). On neutralise uniquement cette erreur de mesure, en dev.
 */
if (process.env.NODE_ENV === "development" && typeof performance !== "undefined" && performance.measure) {
  const measure = performance.measure.bind(performance);
  performance.measure = ((...args: Parameters<Performance["measure"]>) => {
    try {
      return measure(...args);
    } catch (err) {
      if (err instanceof TypeError) return undefined as unknown as PerformanceMeasure;
      throw err;
    }
  }) as Performance["measure"];
}
