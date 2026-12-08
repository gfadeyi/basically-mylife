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

/// Raccourci global affiché à l'utilisateur. Win+Alt : tout Ctrl+Alt+… vaut AltGr+… sous Windows (on volerait une touche de saisie).
#[cfg(desktop)]
const RACCOURCI: &str = "Win+Alt+J";

/// Le raccourci global a-t-il pu être pris ? (faux si une autre appli l'utilise déjà)
#[cfg(desktop)]
struct RaccourciActif(bool);

#[tauri::command]
#[allow(unused_variables)]
fn raccourci_global(app: tauri::AppHandle) -> Option<String> {
    #[cfg(desktop)]
    if app.state::<RaccourciActif>().0 {
        return Some(RACCOURCI.into());
    }
    None
}

/// Fermer la fenêtre la range dans la barre système (vrai par défaut) ; réglé par l'appli au démarrage (propre à l'appareil).
struct FermerVersBarre(std::sync::atomic::AtomicBool);

#[tauri::command]
fn regler_fermeture(etat: tauri::State<FermerVersBarre>, barre: bool) {
    etat.0.store(barre, std::sync::atomic::Ordering::Relaxed);
}

/// Argument ajouté au lancement automatique avec Windows : l'appli démarre cachée dans la barre système.
#[cfg(desktop)]
const ARG_DEMARRAGE: &str = "--demarrage";

/// Affiche la fenêtre principale et lui donne le focus.
#[cfg(desktop)]
fn montrer(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Barre système : clic gauche = afficher, menu = Afficher / Recherche rapide / Quitter.
#[cfg(desktop)]
fn barre_systeme(app: &tauri::App, raccourci_actif: bool) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    use tauri::Emitter;

    let afficher = MenuItem::with_id(app, "afficher", "Afficher", true, None::<&str>)?;
    let libelle = if raccourci_actif { format!("Recherche rapide ({RACCOURCI})") } else { "Recherche rapide".into() };
    let recherche = MenuItem::with_id(app, "recherche", libelle, true, None::<&str>)?;
    let quitter = MenuItem::with_id(app, "quitter", "Quitter", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&afficher, &recherche, &quitter])?;
    TrayIconBuilder::with_id("principal")
        .icon(app.default_window_icon().cloned().expect("icône de l'appli absente"))
        .tooltip("Basically myLife")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id.as_ref() {
            "afficher" => montrer(app),
            "recherche" => {
                montrer(app);
                let _ = app.emit("palette", ());
            }
            "quitter" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                montrer(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // Une seule instance : relancer l'appli (ou cliquer son raccourci) ramène la fenêtre existante.
    // Doit être le premier plugin enregistré.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| montrer(app)));

    builder
        // Ouvre les raccourcis dans le navigateur par défaut.
        .plugin(tauri_plugin_opener::init())
        // fetch sans CORS pour la veille d'offres (scope dans capabilities/default.json).
        .plugin(tauri_plugin_http::init())
        // Redémarrage de l'appli après une mise à jour.
        .plugin(tauri_plugin_process::init())
        // Notifications Windows (rappels, fin de focus, résumé du jour).
        .plugin(tauri_plugin_notification::init())
        .manage(FermerVersBarre(std::sync::atomic::AtomicBool::new(true)))
        .invoke_handler(tauri::generate_handler![enregistrer_prompt, raccourci_global, regler_fermeture])
        .setup(|app| {
            // Mises à jour automatiques : actives seulement dans les builds GitHub Actions,
            // qui injectent la clé publique et l'adresse de latest.json (plugins.updater).
            // Un build local (npm run desktop:build) n'a pas cette config et reste sans mise à jour.
            #[cfg(desktop)]
            if app.config().plugins.0.contains_key("updater") {
                app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            }

            #[cfg(desktop)]
            {
                use tauri::Emitter;
                use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut, ShortcutState};

                // Lancement avec Windows : activé ou non depuis Réglages (désactivé par défaut).
                app.handle().plugin(tauri_plugin_autostart::init(
                    tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                    Some(vec![ARG_DEMARRAGE]),
                ))?;

                // Raccourci global Win+Alt+J : affiche l'appli et ouvre la recherche, même depuis une autre fenêtre.
                let raccourci = Shortcut::new(Some(Modifiers::SUPER | Modifiers::ALT), Code::KeyJ);
                app.handle().plugin(
                    tauri_plugin_global_shortcut::Builder::new()
                        .with_handler(move |app, s, e| {
                            if s == &raccourci && e.state() == ShortcutState::Pressed {
                                montrer(app);
                                let _ = app.emit("palette", ());
                            }
                        })
                        .build(),
                )?;
                // Déjà pris par une autre appli : l'appli fonctionne sans, et Réglages le signale.
                let actif = {
                    use tauri_plugin_global_shortcut::GlobalShortcutExt;
                    match app.global_shortcut().register(raccourci) {
                        Ok(()) => true,
                        Err(e) => {
                            eprintln!("raccourci global {RACCOURCI} indisponible : {e}");
                            false
                        }
                    }
                };
                app.manage(RaccourciActif(actif));

                barre_systeme(app, actif)?;

                // La fenêtre est créée cachée (tauri.conf.json) : on l'affiche, sauf au lancement avec Windows
                // où l'appli reste discrètement dans la barre système (pas de fenêtre qui clignote).
                if !std::env::args().any(|a| a == ARG_DEMARRAGE) {
                    montrer(app.handle());
                }
            }
            Ok(())
        })
        // Fermer la fenêtre la range dans la barre système (sauf si désactivé dans Paramètres) ; « Quitter » du menu ferme vraiment.
        .on_window_event(|w, e| {
            #[cfg(desktop)]
            if let tauri::WindowEvent::CloseRequested { api, .. } = e {
                if w.label() == "main" && w.state::<FermerVersBarre>().0.load(std::sync::atomic::Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = w.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("erreur au lancement de Basically myLife");
}
