import { vi } from "vitest";

/** En-têtes renvoyés par le mock de `next/headers` (modifiables par test). */
export const mockedHeaders = { current: new Headers() };

vi.mock("next/headers", () => ({
  headers: async () => mockedHeaders.current,
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {}, delete: () => {}, has: () => false }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT:${url}`), { digest: `NEXT_REDIRECT;replace;${url};307;` });
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

/** Connecte `admin` et place le cookie de session dans les en-têtes mockés. */
export async function signInAs(username = "admin", password = "admin") {
  const { auth } = await import("@/server/auth");
  const res = await auth.api.signInUsername({ body: { username, password }, asResponse: true });
  if (!res.ok) throw new Error(`Connexion impossible (${res.status})`);
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  mockedHeaders.current = new Headers({ cookie: cookies.join("; ") });
  return cookies;
}

export function signOutMock() {
  mockedHeaders.current = new Headers();
}
