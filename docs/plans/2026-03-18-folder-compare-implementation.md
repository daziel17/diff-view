# Folder Comparison Feature Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a folder comparison mode to DiffView with tabs, a recursive file tree showing only changed files, and Monaco DiffEditor on file click.

**Architecture:** Three new Rust commands handle all filesystem work (folder picker, SHA256-based comparison, file pair reading). React side gets a flat `FileNode[]` and builds a virtual directory tree client-side. The existing `DiffViewer` is reused as-is.

**Tech Stack:** Tauri 2 (Rust + sha2 crate), React 18 + TypeScript, existing Monaco DiffEditor

---

### Task 1: Add sha2 dependency to Cargo.toml

**Files:**
- Modify: `src-tauri/Cargo.toml`

**Step 1: Add sha2 crate**

Open `src-tauri/Cargo.toml` and add to `[dependencies]`:

```toml
sha2 = "0.10"
```

The full `[dependencies]` section should look like:
```toml
[dependencies]
serde_json = "1.0"
serde = { version = "1.0", features = ["derive"] }
log = "0.4"
tauri = { version = "2.10.3", features = [] }
tauri-plugin-log = "2"
tauri-plugin-dialog = "2"
tokio = { version = "1", features = ["fs"] }
sha2 = "0.10"
```

**Step 2: Verify it resolves**

```bash
cd src-tauri && cargo check && cd ..
```
Expected: `Finished` with no errors (will download sha2 crate on first run).

**Step 3: Commit**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -m "chore: add sha2 dependency for folder hashing"
```

---

### Task 2: Implement the three new Rust commands

**Files:**
- Modify: `src-tauri/src/lib.rs`

**Step 1: Replace lib.rs with the full implementation**

Replace the entire contents of `src-tauri/src/lib.rs` with:

```rust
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

const IGNORED_DIRS: &[&str] = &[
    "node_modules", ".git", ".svn", "dist", "build", "target", ".next", ".nuxt",
];

const BINARY_EXTENSIONS: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "pdf", "zip", "tar", "gz",
    "exe", "bin", "dmg", "wasm", "mp4", "mp3", "mov", "avi",
];

fn hash_file(path: &Path) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    Some(format!("{:x}", hasher.finalize()))
}

fn collect_files(base: &Path, relative: &Path) -> HashMap<String, String> {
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
            if !IGNORED_DIRS.contains(&file_name.as_str()) {
                let sub = collect_files(base, &rel_path);
                map.extend(sub);
            }
        } else {
            let ext = entry_path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();
            if !BINARY_EXTENSIONS.contains(&ext.as_str()) {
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
fn compare_folders(path_a: String, path_b: String) -> Result<FolderCompareResult, String> {
    let base_a = Path::new(&path_a);
    let base_b = Path::new(&path_b);

    let files_a = collect_files(base_a, Path::new(""));
    let files_b = collect_files(base_b, Path::new(""));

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
```

**Step 2: Verify it compiles**

```bash
source "$HOME/.cargo/env" && cd src-tauri && cargo check && cd ..
```
Expected: `Finished` with no errors.

**Step 3: Commit**

```bash
git add src-tauri/src/lib.rs
git commit -m "feat: add open_folder_dialog, compare_folders, read_file_pair commands"
```

---

### Task 3: Implement FolderPanel component

**Files:**
- Create: `src/components/FolderPanel.tsx`
- Create: `src/components/FolderPanel.css`

**Step 1: Create FolderPanel.tsx**

```tsx
import { invoke } from "@tauri-apps/api/core";
import "./FolderPanel.css";

interface FolderPanelProps {
  label: string;
  path: string;
  onPathChange: (path: string) => void;
}

export function FolderPanel({ label, path, onPathChange }: FolderPanelProps) {
  async function handleOpen() {
    try {
      const result = await invoke<string | null>("open_folder_dialog");
      if (result) onPathChange(result);
    } catch (err) {
      console.error("Failed to open folder:", err);
    }
  }

  return (
    <div className="folder-panel">
      <span className="folder-label">{label}:</span>
      <span className="folder-path" title={path}>
        {path || "No folder selected"}
      </span>
      <button className="btn-open" onClick={handleOpen}>
        Abrir…
      </button>
    </div>
  );
}
```

**Step 2: Create FolderPanel.css**

```css
.folder-panel {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 16px;
  background: #181825;
  border-bottom: 1px solid #313244;
}

.folder-label {
  font-size: 12px;
  font-weight: 600;
  color: #6c7086;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  white-space: nowrap;
  min-width: 80px;
}

.folder-path {
  flex: 1;
  font-size: 13px;
  color: #cdd6f4;
  font-family: "JetBrains Mono", Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.btn-open {
  background: #313244;
  color: #cdd6f4;
  border: 1px solid #45475a;
  border-radius: 4px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}

.btn-open:hover {
  background: #45475a;
}
```

**Step 3: Commit**

```bash
git add src/components/FolderPanel.tsx src/components/FolderPanel.css
git commit -m "feat: add FolderPanel component"
```

---

### Task 4: Implement FileTree component

**Files:**
- Create: `src/components/FileTree.tsx`
- Create: `src/components/FileTree.css`

**Step 1: Create FileTree.tsx**

```tsx
import { useMemo, useState } from "react";
import "./FileTree.css";

export interface FileNode {
  path: string;
  status: "modified" | "added" | "removed";
}

export interface FolderStats {
  modified: number;
  added: number;
  removed: number;
}

interface TreeNode {
  name: string;
  type: "file" | "dir";
  fileNode?: FileNode;
  children: Map<string, TreeNode>;
}

function buildTree(files: FileNode[]): Map<string, TreeNode> {
  const root = new Map<string, TreeNode>();

  for (const file of files) {
    const parts = file.path.split("/");
    let current = root;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!current.has(part)) {
        current.set(part, { name: part, type: "dir", children: new Map() });
      }
      current = current.get(part)!.children;
    }

    const fileName = parts[parts.length - 1];
    current.set(fileName, {
      name: fileName,
      type: "file",
      fileNode: file,
      children: new Map(),
    });
  }

  return root;
}

const STATUS_ICON: Record<string, string> = {
  modified: "~",
  added: "+",
  removed: "-",
};

const STATUS_CLASS: Record<string, string> = {
  modified: "status-modified",
  added: "status-added",
  removed: "status-removed",
};

interface TreeNodeViewProps {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  onSelect: (file: FileNode) => void;
}

function TreeNodeView({ node, depth, selectedPath, onSelect }: TreeNodeViewProps) {
  const [open, setOpen] = useState(true);

  if (node.type === "dir") {
    return (
      <div className="tree-dir">
        <div
          className="tree-dir-label"
          style={{ paddingLeft: depth * 16 }}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="dir-arrow">{open ? "▾" : "▸"}</span>
          <span className="dir-name">{node.name}/</span>
        </div>
        {open &&
          Array.from(node.children.values()).map((child) => (
            <TreeNodeView
              key={child.name}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
            />
          ))}
      </div>
    );
  }

  const file = node.fileNode!;
  const isSelected = selectedPath === file.path;

  return (
    <div
      className={`tree-file ${STATUS_CLASS[file.status]} ${isSelected ? "selected" : ""}`}
      style={{ paddingLeft: depth * 16 + 20 }}
      onClick={() => onSelect(file)}
    >
      <span className="file-status-icon">{STATUS_ICON[file.status]}</span>
      <span className="file-name">{node.name}</span>
      <span className="file-status-label">{file.status}</span>
    </div>
  );
}

interface FileTreeProps {
  files: FileNode[];
  stats: FolderStats;
  selectedPath: string | null;
  onSelect: (file: FileNode) => void;
}

export function FileTree({ files, stats, selectedPath, onSelect }: FileTreeProps) {
  const tree = useMemo(() => buildTree(files), [files]);

  return (
    <div className="file-tree">
      <div className="tree-stats">
        <span className="stat-modified">~ {stats.modified} modified</span>
        <span className="stat-added">+ {stats.added} added</span>
        <span className="stat-removed">- {stats.removed} removed</span>
      </div>
      <div className="tree-body">
        {files.length === 0 ? (
          <div className="tree-empty">No differences found</div>
        ) : (
          Array.from(tree.values()).map((node) => (
            <TreeNodeView
              key={node.name}
              node={node}
              depth={0}
              selectedPath={selectedPath}
              onSelect={onSelect}
            />
          ))
        )}
      </div>
    </div>
  );
}
```

**Step 2: Create FileTree.css**

```css
.file-tree {
  display: flex;
  flex-direction: column;
  background: #181825;
  border-bottom: 1px solid #313244;
  max-height: 240px;
  overflow-y: auto;
  flex-shrink: 0;
}

.tree-stats {
  display: flex;
  gap: 16px;
  padding: 6px 16px;
  font-size: 12px;
  border-bottom: 1px solid #313244;
  background: #11111b;
  flex-shrink: 0;
}

.stat-modified { color: #89b4fa; }
.stat-added    { color: #a6e3a1; }
.stat-removed  { color: #f38ba8; }

.tree-body {
  padding: 4px 0;
  overflow-y: auto;
}

.tree-empty {
  padding: 16px;
  color: #6c7086;
  font-size: 13px;
  text-align: center;
}

.tree-dir-label {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  cursor: pointer;
  color: #cdd6f4;
  font-size: 13px;
  user-select: none;
}

.tree-dir-label:hover {
  background: #313244;
}

.dir-arrow {
  color: #6c7086;
  font-size: 10px;
  width: 12px;
}

.dir-name {
  color: #cba6f7;
}

.tree-file {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 8px;
  cursor: pointer;
  font-size: 13px;
  font-family: "JetBrains Mono", Consolas, monospace;
  user-select: none;
}

.tree-file:hover {
  background: #313244;
}

.tree-file.selected {
  background: #45475a;
}

.tree-file.status-modified { color: #89b4fa; }
.tree-file.status-added    { color: #a6e3a1; }
.tree-file.status-removed  { color: #f38ba8; }

.file-status-icon {
  font-weight: 700;
  width: 12px;
  flex-shrink: 0;
}

.file-name {
  flex: 1;
}

.file-status-label {
  font-size: 11px;
  opacity: 0.6;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
```

**Step 3: Commit**

```bash
git add src/components/FileTree.tsx src/components/FileTree.css
git commit -m "feat: add FileTree component with virtual directory tree"
```

---

### Task 5: Update App.tsx with tabs and folder mode

**Files:**
- Modify: `src/App.tsx`

**Step 1: Replace App.tsx**

```tsx
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FilePanel } from "./components/FilePanel";
import type { FilePanelState } from "./components/FilePanel";
import { Toolbar } from "./components/Toolbar";
import { DiffViewer } from "./components/DiffViewer";
import { FolderPanel } from "./components/FolderPanel";
import { FileTree } from "./components/FileTree";
import type { FileNode, FolderStats } from "./components/FileTree";
import { computeDiffStats } from "./utils/computeDiffStats";
import "./App.css";

// ─── File mode types ────────────────────────────────────────────────────────

const EMPTY_FILE: FilePanelState = { name: "", content: "", language: "plaintext" };

interface DiffState {
  original: string;
  modified: string;
  language: string;
}

// ─── Folder mode types ──────────────────────────────────────────────────────

interface FolderCompareResult {
  tree: FileNode[];
  stats: FolderStats;
}

interface SelectedDiff {
  contentA: string;
  contentB: string;
  language: string;
}

// ─── App ────────────────────────────────────────────────────────────────────

type AppMode = "files" | "folders";

export default function App() {
  const [mode, setMode] = useState<AppMode>("files");

  // File mode state
  const [fileA, setFileA] = useState<FilePanelState>(EMPTY_FILE);
  const [fileB, setFileB] = useState<FilePanelState>(EMPTY_FILE);
  const [viewMode, setViewMode] = useState<"split" | "unified">("split");
  const [diff, setDiff] = useState<DiffState | null>(null);

  // Folder mode state
  const [folderPathA, setFolderPathA] = useState("");
  const [folderPathB, setFolderPathB] = useState("");
  const [folderResult, setFolderResult] = useState<FolderCompareResult | null>(null);
  const [selectedFile, setSelectedFile] = useState<FileNode | null>(null);
  const [selectedDiff, setSelectedDiff] = useState<SelectedDiff | null>(null);
  const [comparing, setComparing] = useState(false);

  // File mode handlers
  const canCompare = fileA.content.trim() !== "" && fileB.content.trim() !== "";
  const fileStats = diff ? computeDiffStats(diff.original, diff.modified) : null;

  function handleFileCompare() {
    setDiff({ original: fileA.content, modified: fileB.content, language: fileA.language });
  }

  function handleFileClear() {
    setFileA(EMPTY_FILE);
    setFileB(EMPTY_FILE);
    setDiff(null);
  }

  // Folder mode handlers
  const canFolderCompare = folderPathA !== "" && folderPathB !== "";

  async function handleFolderCompare() {
    if (!canFolderCompare) return;
    setComparing(true);
    setFolderResult(null);
    setSelectedFile(null);
    setSelectedDiff(null);
    try {
      const result = await invoke<FolderCompareResult>("compare_folders", {
        pathA: folderPathA,
        pathB: folderPathB,
      });
      setFolderResult(result);
    } catch (err) {
      console.error("Folder comparison failed:", err);
    } finally {
      setComparing(false);
    }
  }

  async function handleFileSelect(file: FileNode) {
    setSelectedFile(file);
    setSelectedDiff(null);
    try {
      const result = await invoke<{ content_a: string; content_b: string; language: string }>(
        "read_file_pair",
        {
          pathA: folderPathA,
          pathB: folderPathB,
          relativePath: file.path,
          status: file.status,
        }
      );
      setSelectedDiff({
        contentA: result.content_a,
        contentB: result.content_b,
        language: result.language,
      });
    } catch (err) {
      console.error("Failed to read file pair:", err);
    }
  }

  function handleFolderClear() {
    setFolderPathA("");
    setFolderPathB("");
    setFolderResult(null);
    setSelectedFile(null);
    setSelectedDiff(null);
  }

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">DiffView</span>
        <div className="app-tabs">
          <button
            className={`tab ${mode === "files" ? "active" : ""}`}
            onClick={() => setMode("files")}
          >
            Archivos
          </button>
          <button
            className={`tab ${mode === "folders" ? "active" : ""}`}
            onClick={() => setMode("folders")}
          >
            Carpetas
          </button>
        </div>
      </header>

      {mode === "files" ? (
        <>
          <div className="panels-row">
            <FilePanel label="File A" value={fileA} onChange={setFileA} />
            <FilePanel label="File B" value={fileB} onChange={setFileB} />
          </div>
          <Toolbar
            onCompare={handleFileCompare}
            onClear={handleFileClear}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            stats={fileStats}
            canCompare={canCompare}
          />
          <div className="diff-area">
            {diff ? (
              <DiffViewer
                original={diff.original}
                modified={diff.modified}
                language={diff.language}
                renderSideBySide={viewMode === "split"}
              />
            ) : (
              <div className="diff-placeholder">
                Load or paste two files above, then click <strong>Compare</strong>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="folder-panels">
            <FolderPanel label="Carpeta A" path={folderPathA} onPathChange={setFolderPathA} />
            <FolderPanel label="Carpeta B" path={folderPathB} onPathChange={setFolderPathB} />
            <div className="folder-actions">
              <button
                className="btn-compare"
                onClick={handleFolderCompare}
                disabled={!canFolderCompare || comparing}
              >
                {comparing ? "Comparando…" : "Comparar"}
              </button>
              <button className="btn-clear" onClick={handleFolderClear}>
                Limpiar
              </button>
            </div>
          </div>

          {folderResult && (
            <FileTree
              files={folderResult.tree}
              stats={folderResult.stats}
              selectedPath={selectedFile?.path ?? null}
              onSelect={handleFileSelect}
            />
          )}

          <div className="diff-area">
            {selectedDiff ? (
              <DiffViewer
                original={selectedDiff.contentA}
                modified={selectedDiff.contentB}
                language={selectedDiff.language}
                renderSideBySide={viewMode === "split"}
              />
            ) : (
              <div className="diff-placeholder">
                {folderResult
                  ? "Click a file in the tree to see its diff"
                  : "Select two folders above, then click Comparar"}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/App.tsx
git commit -m "feat: add tabs and folder comparison mode to App"
```

---

### Task 6: Update App.css with tab and folder styles

**Files:**
- Modify: `src/App.css`

**Step 1: Add new styles to App.css**

Append the following to the END of `src/App.css`:

```css
/* ─── Tabs ─────────────────────────────────────────────────────────── */

.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.app-tabs {
  display: flex;
  gap: 0;
  border: 1px solid #313244;
  border-radius: 6px;
  overflow: hidden;
}

.tab {
  background: transparent;
  color: #6c7086;
  border: none;
  padding: 5px 16px;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.1s;
}

.tab:hover {
  color: #cdd6f4;
  background: #313244;
}

.tab.active {
  background: #313244;
  color: #cdd6f4;
  font-weight: 600;
}

/* ─── Folder mode ──────────────────────────────────────────────────── */

.folder-panels {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.folder-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: #181825;
  border-bottom: 1px solid #313244;
}

.btn-compare {
  background: #89b4fa;
  color: #1e1e2e;
  border: none;
  border-radius: 4px;
  padding: 6px 16px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.btn-compare:hover:not(:disabled) {
  background: #b4befe;
}

.btn-compare:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.btn-clear {
  background: transparent;
  color: #6c7086;
  border: 1px solid #45475a;
  border-radius: 4px;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}

.btn-clear:hover {
  color: #cdd6f4;
  border-color: #6c7086;
}
```

**Step 2: Commit**

```bash
git add src/App.css
git commit -m "feat: add tab and folder mode styles to App.css"
```

---

### Task 7: End-to-end verification

**Step 1: Run unit tests**

```bash
npm test
```
Expected: All tests PASS.

**Step 2: Start dev app**

```bash
source "$HOME/.cargo/env" && npx tauri dev
```
Expected: App opens with `[Archivos] [Carpetas]` tabs in the header.

**Step 3: Manual test — Archivos tab**

- [ ] Click "Archivos" tab — existing file comparison works as before
- [ ] Open file A and B, click Compare — diff shows

**Step 4: Manual test — Carpetas tab**

- [ ] Click "Carpetas" tab
- [ ] Click "Abrir…" for Carpeta A — folder picker opens without freezing
- [ ] Click "Abrir…" for Carpeta B — folder picker opens without freezing
- [ ] Click "Comparar" — file tree appears with colored entries
- [ ] Stats show `~ X modified · + Y added · - Z removed`
- [ ] Click a modified file — Monaco DiffEditor opens below
- [ ] Click an added file — DiffEditor shows empty left panel, new content on right
- [ ] Click a removed file — DiffEditor shows old content on left, empty right
- [ ] Click folder arrow `▾` — collapses that directory
- [ ] Click "Limpiar" — resets all folder state

**Step 5: Final commit**

```bash
git add .
git commit -m "chore: verified folder comparison feature end-to-end"
```

---

## Summary

| Task | Description |
|---|---|
| 1 | Add sha2 to Cargo.toml |
| 2 | Implement 3 Rust commands: open_folder_dialog, compare_folders, read_file_pair |
| 3 | FolderPanel component |
| 4 | FileTree component with virtual directory tree |
| 5 | Update App.tsx with tabs + folder mode state |
| 6 | Update App.css with tab + folder styles |
| 7 | End-to-end verification |
