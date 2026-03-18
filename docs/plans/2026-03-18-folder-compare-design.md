# DiffView — Folder Comparison Feature Design
**Date:** 2026-03-18

## Overview

Add a folder comparison mode to DiffView that allows users to select two directories, see a tree of files with differences (modified/added/removed), and click any file to open it in the existing Monaco DiffEditor.

---

## Navigation

Tabs in the app header toggle between the two modes:
- `[Archivos]` — existing file comparison mode (unchanged)
- `[Carpetas]` — new folder comparison mode

---

## Architecture

### New Tauri Commands (Rust)

| Command | Input | Output |
|---|---|---|
| `open_folder_dialog` | — | `String` (selected folder path) or `null` |
| `compare_folders(path_a, path_b)` | Two folder paths | `FolderCompareResult` |
| `read_file_pair(path_a, path_b, relative_path, status)` | Paths + relative file path + status | `{ content_a, content_b, language }` |

### New React Components

```
src/components/
├── FolderPanel.tsx      # Path display + "Abrir…" button
├── FileTree.tsx         # Recursive tree with status icons/colors
```

`DiffViewer.tsx` is reused as-is for displaying the selected file diff.

---

## UI Layout

```
┌─────────────────────────────────────────────────────┐
│  DiffView          [  Archivos  ] [  Carpetas  ]    │
├─────────────────────────────────────────────────────┤
│  Carpeta A: /proyecto-v1  [Abrir…]                  │
│  Carpeta B: /proyecto-v2  [Abrir…]    [Comparar]    │
├─────────────────────────────────────────────────────┤
│  3 modificados · 1 agregado · 1 eliminado           │
│                                                     │
│  📁 src/                                            │
│    ✏️  App.tsx                    modified           │
│    ➕  NewComponent.tsx           added              │
│    ➖  OldUtil.ts                 removed            │
│  ✏️  package.json                modified           │
│  ✏️  README.md                   modified           │
├─────────────────────────────────────────────────────┤
│  [  Monaco DiffEditor — archivo seleccionado  ]     │
└─────────────────────────────────────────────────────┘
```

---

## Data Flow

### compare_folders (Rust)

1. Walk both directories recursively
2. Skip ignored paths: `node_modules/`, `.git/`, binary files (by extension)
3. Build maps of `relative_path → SHA256 hash` for each folder
4. Compare maps:
   - Exists in both, different hash → `modified`
   - Only in A → `removed`
   - Only in B → `added`
   - Same hash → excluded from results
5. Return sorted tree (directories grouped, then files)

### TypeScript Types

```ts
interface FileNode {
  path: string;     // relative path e.g. "src/App.tsx"
  status: "modified" | "added" | "removed";
}

interface FolderCompareResult {
  tree: FileNode[];
  stats: {
    modified: number;
    added: number;
    removed: number;
  };
}

interface FolderModeState {
  pathA: string;
  pathB: string;
  result: FolderCompareResult | null;
  selectedFile: FileNode | null;
  selectedDiff: {
    contentA: string;
    contentB: string;
    language: string;
  } | null;
}
```

### File click flow

1. User clicks a `FileNode` in the tree
2. Frontend calls `read_file_pair(pathA, pathB, node.path, node.status)`
3. Rust reads both files (if `added`, returns `contentA = ""`; if `removed`, returns `contentB = ""`)
4. Frontend sets `selectedDiff` and DiffEditor renders

---

## Ignored Paths

Hardcoded in Rust:
- Directories: `node_modules`, `.git`, `.svn`, `dist`, `build`, `target`, `.next`, `.nuxt`
- Binary extensions: `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.svg`, `.ico`, `.pdf`, `.zip`, `.tar`, `.gz`, `.exe`, `.bin`, `.dmg`, `.wasm`

---

## Key Design Decisions

- **Comparison by hash (SHA256)** — fast, no false positives from line endings
- **On-demand file loading** — only load file content when user clicks, not upfront
- **Reuse DiffViewer** — no new diff component needed
- **Tabs for mode switching** — cleanest UX, no ambiguity between modes
- **Only show differences** — tree shows only modified/added/removed files
