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

export type EtatNotifications = "granted" | "denied" | "default" | "unsupported";

/** Droit d'afficher des notifications sur cet appareil (plugin natif dans le .exe, API du navigateur sinon). */
export async function etatNotifications(): Promise<EtatNotifications> {
  if (isDesktop) {
    const n = await import("@tauri-apps/plugin-notification");
    return (await n.isPermissionGranted()) ? "granted" : "denied"; // refusé dans Windows : à réactiver dans ses réglages
  }
  return "Notification" in window ? Notification.permission : "unsupported";
}

/** Demande l'autorisation (à appeler après un geste de l'utilisateur). */
export async function autoriserNotifications(): Promise<EtatNotifications> {
  if (isDesktop) {
    const n = await import("@tauri-apps/plugin-notification");
    return (await n.isPermissionGranted()) || (await n.requestPermission()) === "granted" ? "granted" : "denied";
  }
  if (!("Notification" in window)) return "unsupported";
  return Notification.permission === "default" ? Notification.requestPermission() : Notification.permission;
}

/**
 * Notification système si l'appareil l'autorise. Dans le .exe : plugin natif (notification Windows).
 * Sur Android, `new Notification` est interdit dans une page : on passe alors par le service worker.
 * Un échec ne casse jamais l'appli.
 */
export function systemNotify(title: string, body: string): void {
  if (isDesktop) {
    void import("@tauri-apps/plugin-notification")
      .then(async (n) => { if (await n.isPermissionGranted()) n.sendNotification({ title, body }); })
      .catch(() => {});
    return;
  }
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body });
  } catch {
    void navigator.serviceWorker?.ready.then((r) => r.showNotification(title, { body })).catch(() => {});
  }
}
