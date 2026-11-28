import type { Page } from "@playwright/test";

/** Messages d'alerte de l'application (exclut l'annonceur de route de Next.js, lui aussi role="alert"). */
export function appAlert(page: Page) {
  return page.locator('[role="alert"]:not(#__next-route-announcer__)');
}
