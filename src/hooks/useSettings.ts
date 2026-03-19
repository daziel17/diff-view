const STORAGE_KEY = "diffview:settings";

export interface Settings {
  ignoredDirs: string[];
  ignoredExtensions: string[];
  ignoredFiles: string[];
}

const DEFAULT_SETTINGS: Settings = {
  ignoredDirs: [
    "node_modules", ".git", ".svn", "dist", "build",
    "target", ".next", ".nuxt",
  ],
  ignoredExtensions: [
    "png", "jpg", "jpeg", "gif", "webp", "svg", "ico",
    "pdf", "zip", "tar", "gz", "exe", "bin", "dmg",
    "wasm", "mp4", "mp3", "mov", "avi",
  ],
  ignoredFiles: [
    ".DS_Store", "Thumbs.db", ".env",
  ],
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Settings;
    // backfill ignoredFiles for existing saved settings that predate this field
    if (!parsed.ignoredFiles) parsed.ignoredFiles = DEFAULT_SETTINGS.ignoredFiles;
    return parsed;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
