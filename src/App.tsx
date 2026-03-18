import { useState } from "react";
import { FilePanel } from "./components/FilePanel";
import type { FilePanelState } from "./components/FilePanel";
import { Toolbar } from "./components/Toolbar";
import { DiffViewer } from "./components/DiffViewer";
import { computeDiffStats } from "./utils/computeDiffStats";
import "./App.css";

const EMPTY_FILE: FilePanelState = {
  name: "",
  content: "",
  language: "plaintext",
};

interface DiffState {
  original: string;
  modified: string;
  language: string;
}

export default function App() {
  const [fileA, setFileA] = useState<FilePanelState>(EMPTY_FILE);
  const [fileB, setFileB] = useState<FilePanelState>(EMPTY_FILE);
  const [viewMode, setViewMode] = useState<"split" | "unified">("split");
  const [diff, setDiff] = useState<DiffState | null>(null);

  const canCompare = fileA.content.trim() !== "" && fileB.content.trim() !== "";
  const stats = diff
    ? computeDiffStats(diff.original, diff.modified)
    : null;

  function handleCompare() {
    setDiff({
      original: fileA.content,
      modified: fileB.content,
      language: fileA.language,
    });
  }

  function handleClear() {
    setFileA(EMPTY_FILE);
    setFileB(EMPTY_FILE);
    setDiff(null);
  }

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">DiffView</span>
      </header>

      <div className="panels-row">
        <FilePanel label="File A" value={fileA} onChange={setFileA} />
        <FilePanel label="File B" value={fileB} onChange={setFileB} />
      </div>

      <Toolbar
        onCompare={handleCompare}
        onClear={handleClear}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        stats={stats}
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
    </div>
  );
}
