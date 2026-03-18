use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::Path;
use tauri_plugin_dialog::DialogExt;

// ─── Existing: open_file_dialog ────────────────────────────────────────────

#[derive(Serialize)]
struct FileResult {
    path: String,
    content: String,
}

#[tauri::command]
async fn open_file_dialog(app: tauri::AppHandle) -> Result<Option<FileResult>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();

    app.dialog().file().pick_file(move |result| {
        tx.send(result).ok();
    });

    let file_path = rx.await.map_err(|e| e.to_string())?;

    match file_path {
        Some(response) => {
            let path: String = response
                .as_path()
                .map(|p| p.to_string_lossy().to_string())
                .ok_or_else(|| "Could not resolve file path".to_string())?;
            let content: String = tokio::fs::read_to_string(&path)
                .await
                .map_err(|e| format!("Failed to read file: {}", e))?;
            Ok(Some(FileResult { path, content }))
        }
        None => Ok(None),
    }
}

// ─── New: open_folder_dialog ────────────────────────────────────────────────

#[tauri::command]
async fn open_folder_dialog(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();

    app.dialog().file().pick_folder(move |result| {
        tx.send(result).ok();
    });

    let folder_path = rx.await.map_err(|e| e.to_string())?;

    match folder_path {
        Some(response) => {
            let path: String = response
                .as_path()
                .map(|p| p.to_string_lossy().to_string())
                .ok_or_else(|| "Could not resolve folder path".to_string())?;
            Ok(Some(path))
        }
        None => Ok(None),
    }
}

// ─── New: compare_folders ───────────────────────────────────────────────────

fn hash_file(path: &Path) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    Some(format!("{:x}", hasher.finalize()))
}

fn collect_files(
    base: &Path,
    relative: &Path,
    ignored_dirs: &[String],
    ignored_extensions: &[String],
    ignored_files: &[String],
) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let full_path = base.join(relative);

    let entries = match std::fs::read_dir(&full_path) {
        Ok(e) => e,
        Err(_) => return map,
    };

    for entry in entries.flatten() {
        let entry_path = entry.path();
        let file_name = entry.file_name().to_string_lossy().to_string();
        let rel_path = if relative == Path::new("") {
            std::path::PathBuf::from(&file_name)
        } else {
            relative.join(&file_name)
        };

        if entry_path.is_dir() {
            if !ignored_dirs.iter().any(|d| d == &file_name) {
                let sub = collect_files(base, &rel_path, ignored_dirs, ignored_extensions, ignored_files);
                map.extend(sub);
            }
        } else {
            if ignored_files.iter().any(|f| f == &file_name) {
                continue;
            }
            let ext = entry_path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();
            if !ignored_extensions.iter().any(|e| e == &ext) {
                if let Some(hash) = hash_file(&entry_path) {
                    map.insert(rel_path.to_string_lossy().to_string(), hash);
                }
            }
        }
    }

    map
}

#[derive(Serialize, Clone)]
struct FileNode {
    path: String,
    status: String,
}

#[derive(Serialize)]
struct FolderStats {
    modified: u32,
    added: u32,
    removed: u32,
}

#[derive(Serialize)]
struct FolderCompareResult {
    tree: Vec<FileNode>,
    stats: FolderStats,
}

#[tauri::command]
fn compare_folders(
    path_a: String,
    path_b: String,
    ignored_dirs: Vec<String>,
    ignored_extensions: Vec<String>,
    ignored_files: Vec<String>,
) -> Result<FolderCompareResult, String> {
    let base_a = Path::new(&path_a);
    let base_b = Path::new(&path_b);

    let files_a = collect_files(base_a, Path::new(""), &ignored_dirs, &ignored_extensions, &ignored_files);
    let files_b = collect_files(base_b, Path::new(""), &ignored_dirs, &ignored_extensions, &ignored_files);

    let mut tree: Vec<FileNode> = Vec::new();
    let mut stats = FolderStats { modified: 0, added: 0, removed: 0 };

    for (path, hash_a) in &files_a {
        match files_b.get(path) {
            Some(hash_b) if hash_a != hash_b => {
                tree.push(FileNode { path: path.clone(), status: "modified".to_string() });
                stats.modified += 1;
            }
            None => {
                tree.push(FileNode { path: path.clone(), status: "removed".to_string() });
                stats.removed += 1;
            }
            _ => {}
        }
    }

    for path in files_b.keys() {
        if !files_a.contains_key(path) {
            tree.push(FileNode { path: path.clone(), status: "added".to_string() });
            stats.added += 1;
        }
    }

    tree.sort_by(|a, b| a.path.cmp(&b.path));

    Ok(FolderCompareResult { tree, stats })
}

// ─── New: read_file_pair ────────────────────────────────────────────────────

fn detect_language(relative_path: &str) -> String {
    let ext = Path::new(relative_path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "ts" | "tsx" => "typescript",
        "js" | "jsx" | "mjs" | "cjs" => "javascript",
        "py" => "python",
        "rs" => "rust",
        "go" => "go",
        "java" => "java",
        "cs" => "csharp",
        "cpp" | "cc" | "cxx" => "cpp",
        "c" | "h" => "c",
        "rb" => "ruby",
        "php" => "php",
        "swift" => "swift",
        "kt" | "kts" => "kotlin",
        "json" => "json",
        "yaml" | "yml" => "yaml",
        "xml" => "xml",
        "html" | "htm" => "html",
        "css" => "css",
        "scss" | "sass" => "scss",
        "sql" => "sql",
        "sh" | "bash" | "zsh" => "shell",
        "md" | "mdx" => "markdown",
        _ => "plaintext",
    }
    .to_string()
}

#[derive(Serialize)]
struct FilePairResult {
    content_a: String,
    content_b: String,
    language: String,
}

#[tauri::command]
async fn read_file_pair(
    path_a: String,
    path_b: String,
    relative_path: String,
    status: String,
) -> Result<FilePairResult, String> {
    let language = detect_language(&relative_path);

    let content_a = if status == "added" {
        String::new()
    } else {
        let full = Path::new(&path_a).join(&relative_path);
        tokio::fs::read_to_string(&full)
            .await
            .map_err(|e| format!("Failed to read file A: {}", e))?
    };

    let content_b = if status == "removed" {
        String::new()
    } else {
        let full = Path::new(&path_b).join(&relative_path);
        tokio::fs::read_to_string(&full)
            .await
            .map_err(|e| format!("Failed to read file B: {}", e))?
    };

    Ok(FilePairResult { content_a, content_b, language })
}

// ─── Tauri setup ────────────────────────────────────────────────────────────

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
        .invoke_handler(tauri::generate_handler![
            open_file_dialog,
            open_folder_dialog,
            compare_folders,
            read_file_pair,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
