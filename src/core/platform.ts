/** Vrai quand l'app tourne dans la fenêtre Tauri (.exe), faux dans un navigateur. */
export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Ouvre un lien dans le navigateur par défaut (Tauri) ou un nouvel onglet (web). */
export async function openExternal(url: string): Promise<void> {
  if (isDesktop) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

/**
 * fetch sans restriction CORS : plugin HTTP de Tauri dans le .exe (scope https://*),
 * window.fetch dans le navigateur (soumis au CORS).
 */
export const httpFetch: typeof fetch = async (input, init) => {
  if (isDesktop) {
    const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
    return tauriFetch(input, init);
  }
  return window.fetch(input, init);
};

export const todayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Notification système si l'appareil l'autorise. Sur Android, `new Notification` est interdit dans une page :
 * on passe alors par le service worker, et un échec ne casse jamais l'appli.
 */
export function systemNotify(title: string, body: string): void {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body });
  } catch {
    void navigator.serviceWorker?.ready.then((r) => r.showNotification(title, { body })).catch(() => {});
  }
}
