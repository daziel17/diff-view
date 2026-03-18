import { DiffEditor } from "@monaco-editor/react";
import "./DiffViewer.css";

interface DiffViewerProps {
  original: string;
  modified: string;
  language: string;
  renderSideBySide: boolean;
  originalPath?: string;
  modifiedPath?: string;
  originalLabel?: string;
  modifiedLabel?: string;
}

interface PathHeaderProps {
  label: string;
  side: "original" | "modified";
}

function PathHeader({ label, side }: PathHeaderProps) {
  const parts = label.replace(/\\/g, "/").split("/");
  const file = parts.pop() ?? "";
  const prefix = parts.join(" / ");

  return (
    <div className={`path-header path-header-${side}`}>
      {prefix && (
        <>
          <span className="path-prefix">{prefix}</span>
          <span className="path-sep"> / </span>
        </>
      )}
      <span className="path-file">{file}</span>
    </div>
  );
}

export function DiffViewer({
  original,
  modified,
  language,
  renderSideBySide,
  originalPath,
  modifiedPath,
  originalLabel,
  modifiedLabel,
}: DiffViewerProps) {
  const showHeader = originalLabel && modifiedLabel;

  return (
    <div className="diff-viewer">
      {showHeader && (
        <div className={`diff-path-bar ${renderSideBySide ? "split" : "unified"}`}>
          <PathHeader label={originalLabel} side="original" />
          <PathHeader label={renderSideBySide ? modifiedLabel : originalLabel} side="modified" />
        </div>
      )}
      <DiffEditor
        original={original}
        modified={modified}
        language={language}
        theme="vs-dark"
        originalModelPath={originalPath}
        modifiedModelPath={modifiedPath}
        options={{
          renderSideBySide,
          readOnly: false,
          minimap: { enabled: false },
          fontSize: 13,
          lineNumbers: "on",
          scrollBeyondLastLine: false,
          wordWrap: "off",
        }}
      />
    </div>
  );
}
