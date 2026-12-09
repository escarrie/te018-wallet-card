import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ServiceWorkerRegistration } from "@/components/service-worker";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: { default: "Caisse TE018", template: "%s · Caisse TE018" },
  description: "Caisse & cartes NFC — Les Scouts de Châtelineau (TE018)",
  applicationName: "Caisse TE018",
  robots: { index: false, follow: false },
  // iPad / iPhone : écran d'accueil (lecteur USB uniquement, pas de Web NFC sur iOS).
  appleWebApp: { capable: true, title: "Caisse TE018", statusBarStyle: "black-translucent" },
  // Favicon : `src/app/favicon.ico` (lien ajouté par Next avec une empreinte du contenu).
  // Noms d'icônes nouveaux à chaque changement de logo : navigateurs et écrans d'accueil les gardent en cache (plan 35).
  icons: { apple: "/icons/unite-apple-180.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1B3A8F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} h-full`}>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <Toaster position="top-center" richColors closeButton />
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
