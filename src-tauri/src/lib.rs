#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Ouvre les raccourcis dans le navigateur par défaut.
        .plugin(tauri_plugin_opener::init())
        // fetch sans CORS pour la veille d'offres (scope dans capabilities/default.json).
        .plugin(tauri_plugin_http::init())
        // Redémarrage de l'appli après une mise à jour.
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            // Mises à jour automatiques : actives seulement dans les builds GitHub Actions,
            // qui injectent la clé publique et l'adresse de latest.json (plugins.updater).
            // Un build local (npm run desktop:build) n'a pas cette config et reste sans mise à jour.
            #[cfg(desktop)]
            if app.config().plugins.0.contains_key("updater") {
                app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erreur au lancement de Basically myLife");
}
