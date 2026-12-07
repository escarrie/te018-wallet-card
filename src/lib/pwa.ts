/** État d'installation de la web app (plan 23), déduit de l'environnement du navigateur. */
export type InstallState = "available" | "ios" | "installed" | "unsupported";

export function isIosUserAgent(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true;
  // iPadOS 13+ se présente comme un Mac : on le reconnaît à l'écran tactile.
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

export function detectInstallState({
  standalone,
  userAgent,
  maxTouchPoints = 0,
  hasPrompt,
}: {
  standalone: boolean;
  userAgent: string;
  maxTouchPoints?: number;
  hasPrompt: boolean;
}): InstallState {
  if (standalone) return "installed";
  if (hasPrompt) return "available";
  if (isIosUserAgent(userAgent, maxTouchPoints)) return "ios";
  return "unsupported";
}
