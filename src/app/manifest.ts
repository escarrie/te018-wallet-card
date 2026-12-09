import type { MetadataRoute } from "next";

/** Manifeste PWA : installation sur tablette / téléphone, ouverture en plein écran sur la caisse. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Caisse TE018",
    short_name: "Caisse TE018",
    description: "Caisse & cartes NFC — Les Scouts de Châtelineau (TE018)",
    lang: "fr-BE",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["fullscreen", "standalone"],
    orientation: "any",
    background_color: "#F5F6F8",
    theme_color: "#1B3A8F",
    categories: ["business", "finance"],
    icons: [
      { src: "/icons/unite-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/unite-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/unite-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
