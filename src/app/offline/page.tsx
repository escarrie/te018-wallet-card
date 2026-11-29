import { WifiOff } from "lucide-react";
import { UnitLogo } from "@/components/brand";

export const metadata = { title: "Hors connexion" };
export const dynamic = "force-static";

/** Page de secours servie par le service worker quand la caisse n'a plus de réseau (aucune opération hors ligne). */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col items-center justify-center gap-5 px-6 text-center">
      <UnitLogo size={88} />
      <span className="flex size-14 items-center justify-center rounded-full bg-warning-soft text-warning">
        <WifiOff className="size-7" aria-hidden />
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold">Pas de connexion</h1>
        <p className="text-[15px] leading-normal text-muted-foreground">
          La caisse a besoin d&apos;Internet : les soldes sont tenus sur le serveur, aucune vente n&apos;est possible
          hors ligne. Vérifiez le Wi-Fi ou les données mobiles.
        </p>
      </div>
      {/* Navigation complète (pas de routeur client) : repasse par le réseau. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a
        href="/"
        className="flex h-[52px] w-full items-center justify-center rounded-xl bg-primary text-base font-bold text-white"
      >
        Réessayer
      </a>
    </main>
  );
}
