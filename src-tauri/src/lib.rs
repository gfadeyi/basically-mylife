use tauri::Manager;

/// Mode secours du CV : garde chaque prompt en .md dans Documents\Basically myLife\cv-prompts.
#[tauri::command]
fn enregistrer_prompt(app: tauri::AppHandle, nom: String, contenu: String) -> Result<String, String> {
    let dossier = app.path().document_dir().map_err(|e| e.to_string())?.join("Basically myLife").join("cv-prompts");
    std::fs::create_dir_all(&dossier).map_err(|e| e.to_string())?;
    // Le nom vient de la fiche (entreprise, poste) : on ne garde que des caractères sûrs pour un fichier.
    let propre: String = nom
        .chars()
        .map(|c| if c.is_alphanumeric() || " -_".contains(c) { c } else { '_' })
        .take(120)
        .collect();
    let chemin = dossier.join(format!("{}.md", propre.trim()));
    std::fs::write(&chemin, contenu).map_err(|e| e.to_string())?;
    Ok(chemin.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Ouvre les raccourcis dans le navigateur par défaut.
        .plugin(tauri_plugin_opener::init())
        // fetch sans CORS pour la veille d'offres (scope dans capabilities/default.json).
        .plugin(tauri_plugin_http::init())
        // Redémarrage de l'appli après une mise à jour.
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![enregistrer_prompt])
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
