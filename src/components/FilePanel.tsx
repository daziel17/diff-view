import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { detectLanguage } from "../utils/detectLanguage";
import "./FilePanel.css";

const COMMON_LANGUAGES = [
  "plaintext", "typescript", "javascript", "python", "rust",
  "go", "java", "csharp", "cpp", "c", "ruby", "php", "swift",
  "kotlin", "json", "yaml", "xml", "html", "css", "scss",
  "sql", "shell", "markdown",
];

interface FileResult {
  path: string;
  content: string;
}

export interface FilePanelState {
  name: string;
  content: string;
  language: string;
}

interface FilePanelProps {
  label: string;
  value: FilePanelState;
  onChange: (state: FilePanelState) => void;
}

export function FilePanel({ label, value, onChange }: FilePanelProps) {
  const [hasFile, setHasFile] = useState(false);

  async function handleOpenFile() {
    try {
      const result = await invoke<FileResult | null>("open_file_dialog");
      if (result) {
        const name = result.path.split("/").pop() ?? result.path;
        onChange({
          name,
          content: result.content,
          language: detectLanguage(name),
        });
        setHasFile(true);
      }
    } catch (err) {
      console.error("Failed to open file:", err);
    }
  }

  function handleContentChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    onChange({ ...value, content: e.target.value });
  }

  function handleLanguageChange(e: React.ChangeEvent<HTMLSelectElement>) {
    onChange({ ...value, language: e.target.value });
  }

  return (
    <div className="file-panel">
      <div className="file-panel-header">
        <span className="file-panel-label">{label}</span>
        <span className="file-panel-name">{value.name || "No file"}</span>
        <button className="btn-open" onClick={handleOpenFile}>
          Open file…
        </button>
        {!hasFile && (
          <select
            className="lang-select"
            value={value.language}
            onChange={handleLanguageChange}
          >
            {COMMON_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        )}
      </div>
      <textarea
        className="file-panel-textarea"
        value={value.content}
        onChange={handleContentChange}
        placeholder={`Paste ${label} content here or open a file…`}
        spellCheck={false}
      />
    </div>
  );
}
