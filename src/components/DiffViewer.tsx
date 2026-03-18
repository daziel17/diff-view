import { DiffEditor } from "@monaco-editor/react";
import "./DiffViewer.css";

interface DiffViewerProps {
  original: string;
  modified: string;
  language: string;
  renderSideBySide: boolean;
}

export function DiffViewer({
  original,
  modified,
  language,
  renderSideBySide,
}: DiffViewerProps) {
  return (
    <div className="diff-viewer">
      <DiffEditor
        original={original}
        modified={modified}
        language={language}
        theme="vs-dark"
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
