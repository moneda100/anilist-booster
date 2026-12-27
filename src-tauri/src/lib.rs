mod addon;
mod anilist;
mod commands;
mod mapping;
mod notifications;
mod planning;
mod state;
mod translation;

use std::sync::Arc;
use std::time::Duration;

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

use crate::state::{get_setting, init_state, AppState};

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn setup_tray(app: &mut tauri::App) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "Mostrar AniList Booster", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_item, &sep, &quit_item])?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .tooltip("AniList Booster")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let state = Arc::new(init_state(data_dir).map_err(|e| {
                std::io::Error::new(std::io::ErrorKind::Other, e)
            })?);
            let _ = state.app.set(app.handle().clone());
            app.manage(state.clone());

            // Servidor local del addon de Stremio y tarea de notificaciones
            addon::spawn_addon_server(state.clone());
            notifications::spawn_notifications_task(state.clone());

            // Descargar el mapeo de Stremio automáticamente la primera vez
            let map_state = state.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_secs(5)).await;
                let count = mapping::mapping_status(&map_state)["count"]
                    .as_i64()
                    .unwrap_or(0);
                if count == 0 {
                    if let Err(e) = mapping::refresh_mapping(&map_state).await {
                        eprintln!("[mapeo] No se pudo descargar el mapeo inicial: {e}");
                    }
                }
            });

            setup_tray(app)?;

            // Cerrar la ventana la oculta en la bandeja (la app sigue recibiendo eventos de Stremio)
            if let Some(window) = app.get_webview_window("main") {
                let w = window.clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let to_tray = w
                            .try_state::<Arc<AppState>>()
                            .map(|st| {
                                get_setting(st.inner().as_ref(), "close_to_tray")
                                    .as_bool()
                                    .unwrap_or(true)
                            })
                            .unwrap_or(true);
                        if to_tray {
                            let _ = w.hide();
                        } else {
                            w.app_handle().exit(0);
                        }
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_session,
            commands::login,
            commands::logout,
            commands::get_viewer,
            commands::get_user_list,
            commands::search_media,
            commands::get_media_details,
            commands::save_entry,
            commands::delete_entry,
            commands::toggle_favourite,
            commands::get_airing_schedule,
            commands::get_settings,
            commands::save_setting,
            commands::get_stremio_status,
            commands::refresh_mapping,
            commands::get_mapping_for_media,
            commands::set_manual_mapping,
            commands::launch_stremio,
            commands::open_url,
            commands::open_data_folder,
            commands::window_action,
            commands::clear_cache,
            commands::test_notification,
            commands::get_app_info,
            commands::export_airing_ics,
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar AniList Booster");
}
