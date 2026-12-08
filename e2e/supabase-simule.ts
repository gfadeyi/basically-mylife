import { test, type Page } from "@playwright/test";

export const ID = "11111111-1111-4111-8111-111111111111";
export const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });

/** Faux Supabase : connexion, table records vide, fonction « inscription » réglable ; temps réel coupé. */
export async function supabaseSimule(page: Page, inscription: (body: Record<string, string>) => { status: number; body: unknown }, profil: unknown = { display_name: "", role: "user" }) {
  await page.routeWebSocket(/realtime/, () => {});
  await page.route("**/functions/v1/inscription", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    const res = inscription(r.request().postDataJSON());
    return r.fulfill(json(res.body, res.status));
  });
  await page.route("**/auth/v1/token**", (r) => r.fulfill(json({
    access_token: "jeton-de-test", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: ID, aud: "authenticated", role: "authenticated", email: "sam@exemple.test", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  })));
  await page.route("**/rest/v1/profiles**", (r) => r.fulfill(r.request().method() === "GET" ? json(profil) : { status: 204, headers: { "access-control-allow-origin": "*" }, body: "" }));
  await page.route("**/rest/v1/records**", (r) => r.fulfill(r.request().method() === "GET" ? json([]) : { status: 201, headers: { "access-control-allow-origin": "*" }, body: "" }));
}

export async function ouvrirPanneau(page: Page) {
  await page.goto("/");
  const chip = page.getByRole("button", { name: /Cloud : non connecté|Local uniquement/ });
  await chip.waitFor();
  test.skip(/Local/.test(await chip.innerText()), "Synchro cloud non configurée (.env absent)");
  await chip.click();
}


/** Connexion par le panneau Cloud (avec le faux Supabase). */
export async function seConnecter(page: Page) {
  await ouvrirPanneau(page);
  const f = page.getByRole("form", { name: "Connexion" });
  await f.getByLabel("E-mail").fill("sam@exemple.test");
  await f.getByLabel("Mot de passe").fill("unlongmotdepasse");
  await f.getByRole("button", { name: "Se connecter" }).click();
}
