# DiffView — Design Document
**Date:** 2026-03-18

## Overview

DiffView is a desktop application for comparing two source code files in a git-style diff view. It supports side-by-side and unified diff modes, syntax highlighting, and basic editing before comparing.

---

## Stack

| Layer | Technology |
|---|---|
| Desktop runtime | Tauri 2 (Rust) |
| Frontend | React 18 + TypeScript |
| Diff/Editor | Monaco Editor |
| Bundler | Vite |

---

## Architecture

```
diffview/
├── src/
│   ├── components/
│   │   ├── FilePanel.tsx       # Load file via picker or paste content
│   │   ├── DiffViewer.tsx      # Monaco DiffEditor wrapper
│   │   └── Toolbar.tsx         # Toggle split/unified + compare button
│   ├── App.tsx
│   └── main.tsx
└── src-tauri/
    └── src/
        └── main.rs             # Tauri commands: open_file_dialog
```

---

## UI Layout

```
┌─────────────────────────────────────────────────────┐
│  [Archivo A] [nombre o "sin archivo"]  [Archivo B] [nombre]  │
│  ┌──────────┐                          ┌──────────┐  │
│  │ Drop /   │                          │ Drop /   │  │
│  │ Pegar    │                          │ Pegar    │  │
│  │ Archivo  │                          │ Archivo  │  │
│  └──────────┘                          └──────────┘  │
│                                                       │
│  [Comparar]          [Split | Unified]  [Limpiar]   │
│                                                       │
│  ┌─────────────────────────────────────────────────┐ │
│  │         Monaco DiffEditor                        │ │
│  │   (ocupa el resto de la ventana)                 │ │
│  └─────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────┘
```

---

## Data Flow

### File Loading
- **File picker:** Tauri command `open_file_dialog` opens native OS dialog, returns `{ path, content }`.
- **Paste:** Controlled textarea in React, content goes directly to state.

### App State
```ts
interface FileState {
  name: string;
  content: string;
  language: string;
}

interface AppState {
  fileA: FileState;
  fileB: FileState;
  viewMode: 'split' | 'unified';
}
```

### Language Detection
- Detected automatically from file extension (e.g., `.ts` → `typescript`, `.py` → `python`).
- If content is pasted without a file, user selects language from a dropdown.

### Monaco DiffEditor
- `original` prop = File A content
- `modified` prop = File B content
- `renderSideBySide={true/false}` controls split vs unified view
- Both panels are editable; editing updates state and diff recalculates in real time

---

## Tauri Commands (Rust)

| Command | Description |
|---|---|
| `open_file_dialog` | Opens native file picker, returns `{ path: String, content: String }` |

---

## Key Design Decisions

- **No export functionality** — view only after comparison.
- **No backend logic** — all diff logic handled by Monaco in the frontend.
- **Dark theme by default** — VS Code-style appearance.
- **Diff summary** in toolbar: `+X lines added`, `-Y lines removed`.
