import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Port fixe 1420 : attendu par Tauri (src-tauri/tauri.conf.json > build.devUrl)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Chemins relatifs : le build marche aussi bien à la racine d'un sous-domaine que dans un sous-dossier.
  base: "./",
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // Le build Rust écrit dans src-tauri/target (fichiers verrouillés sous Windows => EBUSY) : ne pas les surveiller.
    watch: { ignored: ["**/src-tauri/**"] },
  },
  // Ne chercher les dépendances qu'à partir de index.html (sinon Vite parcourt aussi src-tauri/target).
  optimizeDeps: { entries: ["index.html"] },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  // Identifiant du build : l'appli enregistre sw.js?v=<id>, donc chaque déploiement installe un service worker neuf avec son propre cache.
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  build: {
    target: "es2022",
    outDir: "dist",
    rolldownOptions: {
      output: {
        // bibliothèques à part : elles changent rarement, donc restent en cache d'un déploiement à l'autre
        codeSplitting: {
          groups: [
            // [\\/] : séparateur de chemin Windows ou Unix
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "supabase", test: /node_modules[\\/](@supabase|iceberg-js|tslib)[\\/]/ },
            { name: "donnees", test: /node_modules[\\/](dexie|dexie-react-hooks|zod)[\\/]/ },
          ],
        },
      },
    },
  },
});
