use serde::Serialize;
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize)]
struct FileResult {
    path: String,
    content: String,
}

#[tauri::command]
fn open_file_dialog(app: tauri::AppHandle) -> Result<Option<FileResult>, String> {
    let file_path = app.dialog().file().blocking_pick_file();

    match file_path {
        Some(response) => {
            let path = response.to_string();
            let content = std::fs::read_to_string(&path)
                .map_err(|e| format!("Failed to read file: {}", e))?;
            Ok(Some(FileResult { path, content }))
        }
        None => Ok(None),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![open_file_dialog])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
