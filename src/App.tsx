import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FilePanel } from "./components/FilePanel";
import type { FilePanelState } from "./components/FilePanel";
import { Toolbar } from "./components/Toolbar";
import { DiffViewer } from "./components/DiffViewer";
import { FolderPanel } from "./components/FolderPanel";
import { FileTree } from "./components/FileTree";
import type { FileNode, FolderStats } from "./components/FileTree";
import { SettingsModal } from "./components/SettingsModal";
import { loadSettings, saveSettings } from "./hooks/useSettings";
import type { Settings } from "./hooks/useSettings";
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

type AppMode = "files" | "folders";

// ─── App ────────────────────────────────────────────────────────────────────

export default function App() {
  const [mode, setMode] = useState<AppMode>("files");
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);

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
  const [treeVisible, setTreeVisible] = useState(true);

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
        ignoredDirs: settings.ignoredDirs,
        ignoredExtensions: settings.ignoredExtensions,
        ignoredFiles: settings.ignoredFiles,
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
      <div className="app-titlebar">
        <span className="app-title">DiffView</span>
        <div className="titlebar-right">
          <button className="btn-settings" onClick={() => setShowSettings(true)} title="Settings">⚙</button>
        </div>
      </div>
      <div className="app-tabbar">
        <button
          className={`tab ${mode === "files" ? "active" : ""}`}
          onClick={() => setMode("files")}
        >
          Files
        </button>
        <button
          className={`tab ${mode === "folders" ? "active" : ""}`}
          onClick={() => setMode("folders")}
        >
          Folders
        </button>
      </div>

      {showSettings && (
        <SettingsModal
          settings={settings}
          onSave={(s) => { saveSettings(s); setSettings(s); }}
          onClose={() => setShowSettings(false)}
        />
      )}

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
            <FolderPanel label="Folder A" path={folderPathA} onPathChange={setFolderPathA} />
            <FolderPanel label="Folder B" path={folderPathB} onPathChange={setFolderPathB} />
            <div className="folder-actions">
              <button
                className="btn-compare"
                onClick={handleFolderCompare}
                disabled={!canFolderCompare || comparing}
              >
                {comparing ? "Comparing…" : "Compare"}
              </button>
              <button className="btn-clear" onClick={handleFolderClear}>
                Clear
              </button>
            </div>
          </div>

          <div className="folder-content">
            <div className={`sidebar ${treeVisible ? "" : "sidebar-collapsed"}`}>
              <button
                className="btn-toggle-tree"
                onClick={() => setTreeVisible((v) => !v)}
                title={treeVisible ? "Ocultar árbol" : "Mostrar árbol"}
              >
                {treeVisible ? "‹" : "›"}
              </button>
              {treeVisible && folderResult && (
                <FileTree
                  files={folderResult.tree}
                  stats={folderResult.stats}
                  selectedPath={selectedFile?.path ?? null}
                  onSelect={handleFileSelect}
                />
              )}
            </div>

            <div className="diff-area">
              {selectedDiff ? (
                <DiffViewer
                  original={selectedDiff.contentA}
                  modified={selectedDiff.contentB}
                  language={selectedDiff.language}
                  renderSideBySide={viewMode === "split"}
                  originalPath={`${folderPathA}/${selectedFile?.path}`}
                  modifiedPath={`${folderPathB}/${selectedFile?.path}`}
                  originalLabel={`${folderPathA.split("/").pop()}/${selectedFile?.path}`}
                  modifiedLabel={`${folderPathB.split("/").pop()}/${selectedFile?.path}`}
                />
              ) : (
                <div className="diff-placeholder">
                  {folderResult
                    ? "Click a file in the tree to see its diff"
                    : "Select two folders above, then click Compare"}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <div className="status-bar">
        {mode === "files" && fileStats && (
          <>
            <span className="status-item status-added">+{fileStats.added}</span>
            <span className="status-item status-removed">-{fileStats.removed}</span>
          </>
        )}
        {mode === "folders" && folderResult && (
          <>
            <span className="status-item status-modified">~ {folderResult.stats.modified} modified</span>
            <span className="status-item status-added">+ {folderResult.stats.added} added</span>
            <span className="status-item status-removed">- {folderResult.stats.removed} removed</span>
          </>
        )}
        {!(mode === "files" && fileStats) && !(mode === "folders" && folderResult) && (
          <span className="status-item">DiffView</span>
        )}
      </div>
    </div>
  );
}
