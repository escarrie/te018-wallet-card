import { ScreenLayout } from "@/components/context-panel";
import { ScanScreen } from "./scan-screen";

export const metadata = { title: "Scanner une carte" };

export default function ScanPage() {
  return (
    <ScreenLayout
      context={{
        kicker: "Caisse",
        title: "Lecture d'une carte",
        subtitle: "Le lecteur NFC de la tablette se trouve généralement au dos, au centre.",
        note: "Pas de NFC ? Saisissez le numéro gravé depuis l'écran caisse.",
      }}
    >
      <ScanScreen />
    </ScreenLayout>
  );
}
