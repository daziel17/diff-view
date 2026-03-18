import { diffLines } from "diff";

export interface DiffStats {
  added: number;
  removed: number;
}

export function computeDiffStats(original: string, modified: string): DiffStats {
  const changes = diffLines(original, modified);
  let added = 0;
  let removed = 0;

  for (const change of changes) {
    if (change.added) added += change.count ?? 0;
    if (change.removed) removed += change.count ?? 0;
  }

  return { added, removed };
}
