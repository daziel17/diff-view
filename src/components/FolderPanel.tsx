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
