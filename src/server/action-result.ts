import "server-only";
import { ZodError } from "zod";
import { domainErrorMessage } from "@/lib/errors";
import { requireAdmin } from "@/server/auth";
import { DomainError } from "@/server/errors";

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Enveloppe d'une Server Action « RPC » : `requireAdmin()` puis exécution ;
 * les erreurs métier et de validation sont traduites en message FR (jamais d'exception côté client).
 */
export async function adminAction<T>(fn: (userId: string) => Promise<T>): Promise<ActionResult<T>> {
  const session = await requireAdmin();
  try {
    const data = await fn(session.user.id);
    return { ok: true, data } as ActionResult<T>;
  } catch (err) {
    // Le message de l'erreur vaut celui du code, sauf précision métier (ex. nom du produit épuisé).
    if (err instanceof DomainError) return { ok: false, error: err.message || domainErrorMessage(err.code) };
    if (err instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of err.issues) {
        const key = String(issue.path[0] ?? "form");
        fieldErrors[key] ??= issue.message;
      }
      return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors };
    }
    throw err;
  }
}
