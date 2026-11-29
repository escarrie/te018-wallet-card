import { logoutAction } from "@/app/(auth)/actions";
import { CurrentActivityPicker } from "@/components/current-activity-picker";
import { ScannerListener } from "@/components/scanner/scanner-listener";
import { requireAdminPage } from "@/server/auth";
import { getCurrentActivity } from "@/server/current-activity";

// Accueil provisoire (remplacé par l'écran Main au plan 04).
export default async function HomePage() {
  const session = await requireAdminPage();
  const activity = await getCurrentActivity();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-extrabold">Caisse de l&apos;unité</h1>
      <p data-testid="current-user">Connecté : {session.user.username}</p>
      <CurrentActivityPicker activity={activity} />
      <ScannerListener />
      <a href="/scan" className="h-12 rounded-lg bg-primary-strong px-4 py-3 text-center font-bold text-white">
        Scanner une carte
      </a>
      <form action={logoutAction}>
        <button className="h-12 rounded-lg bg-primary px-4 font-bold text-white">Se déconnecter</button>
      </form>
    </main>
  );
}
