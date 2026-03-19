import { useState, useRef } from "react";
import type { Settings } from "../hooks/useSettings";
import "./SettingsModal.css";

interface SettingsModalProps {
  settings: Settings;
  onSave: (settings: Settings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [dirs, setDirs] = useState<string[]>(settings.ignoredDirs);
  const [exts, setExts] = useState<string[]>(settings.ignoredExtensions);
  const [files, setFiles] = useState<string[]>(settings.ignoredFiles);
  const [newDir, setNewDir] = useState("");
  const [newExt, setNewExt] = useState("");
  const [newFile, setNewFile] = useState("");
  const dirInputRef = useRef<HTMLInputElement>(null);
  const extInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function addDir() {
    const val = newDir.trim().replace(/^\/|\/$/g, "");
    if (val && !dirs.includes(val)) {
      setDirs([...dirs, val]);
      setNewDir("");
      dirInputRef.current?.focus();
    }
  }

  function addExt() {
    const val = newExt.trim().replace(/^\./, "").toLowerCase();
    if (val && !exts.includes(val)) {
      setExts([...exts, val]);
      setNewExt("");
      extInputRef.current?.focus();
    }
  }

  function addFile() {
    const val = newFile.trim();
    if (val && !files.includes(val)) {
      setFiles([...files, val]);
      setNewFile("");
      fileInputRef.current?.focus();
    }
  }

  function handleSave() {
    onSave({ ignoredDirs: dirs, ignoredExtensions: exts, ignoredFiles: files });
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Settings</span>
          <button className="btn-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          {/* Ignored directories */}
          <section className="settings-section">
            <h3 className="section-title">Ignored folders</h3>
            <ul className="pattern-list">
              {dirs.map((dir) => (
                <li key={dir} className="pattern-item">
                  <span className="pattern-value">{dir}</span>
                  <button className="btn-remove" onClick={() => setDirs(dirs.filter((d) => d !== dir))}>×</button>
                </li>
              ))}
            </ul>
            <div className="add-row">
              <input
                ref={dirInputRef}
                className="pattern-input"
                value={newDir}
                onChange={(e) => setNewDir(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addDir()}
                placeholder="e.g. coverage"
              />
              <button className="btn-add" onClick={addDir}>+ Add</button>
            </div>
          </section>

          {/* Ignored files */}
          <section className="settings-section">
            <h3 className="section-title">Ignored files</h3>
            <ul className="pattern-list">
              {files.map((file) => (
                <li key={file} className="pattern-item">
                  <span className="pattern-value">{file}</span>
                  <button className="btn-remove" onClick={() => setFiles(files.filter((f) => f !== file))}>×</button>
                </li>
              ))}
            </ul>
            <div className="add-row">
              <input
                ref={fileInputRef}
                className="pattern-input"
                value={newFile}
                onChange={(e) => setNewFile(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addFile()}
                placeholder="e.g. .DS_Store"
              />
              <button className="btn-add" onClick={addFile}>+ Add</button>
            </div>
          </section>

          {/* Ignored extensions */}
          <section className="settings-section">
            <h3 className="section-title">Ignored extensions</h3>
            <ul className="pattern-list">
              {exts.map((ext) => (
                <li key={ext} className="pattern-item">
                  <span className="pattern-value">.{ext}</span>
                  <button className="btn-remove" onClick={() => setExts(exts.filter((e) => e !== ext))}>×</button>
                </li>
              ))}
            </ul>
            <div className="add-row">
              <input
                ref={extInputRef}
                className="pattern-input"
                value={newExt}
                onChange={(e) => setNewExt(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addExt()}
                placeholder="e.g. lock"
              />
              <button className="btn-add" onClick={addExt}>+ Add</button>
            </div>
          </section>
        </div>

        <div className="modal-footer">
          <button className="btn-cancel" onClick={onClose}>Cancel</button>
          <button className="btn-save" onClick={handleSave}>Save</button>
        </div>
      </div>
    </div>
  );
}
