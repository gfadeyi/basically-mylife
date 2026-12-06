#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Ouvre les raccourcis dans le navigateur par défaut.
        .plugin(tauri_plugin_opener::init())
        // fetch sans CORS pour la veille d'offres (scope dans capabilities/default.json).
        .plugin(tauri_plugin_http::init())
        .run(tauri::generate_context!())
        .expect("erreur au lancement de Basically myLife");
}
