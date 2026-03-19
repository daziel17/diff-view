import { useEffect, useMemo, useRef, useState } from "react";
import "./FileTree.css";

export interface FileNode {
  path: string;
  status: "modified" | "added" | "removed";
}

export interface FolderStats {
  modified: number;
  added: number;
  removed: number;
}

interface TreeNode {
  name: string;
  type: "file" | "dir";
  fileNode?: FileNode;
  children: Map<string, TreeNode>;
}

function buildTree(files: FileNode[]): Map<string, TreeNode> {
  const root = new Map<string, TreeNode>();

  for (const file of files) {
    const parts = file.path.split("/");
    let current = root;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!current.has(part)) {
        current.set(part, { name: part, type: "dir", children: new Map() });
      }
      current = current.get(part)!.children;
    }

    const fileName = parts[parts.length - 1];
    current.set(fileName, {
      name: fileName,
      type: "file",
      fileNode: file,
      children: new Map(),
    });
  }

  return root;
}

const STATUS_CLASS: Record<string, string> = {
  modified: "status-modified",
  added: "status-added",
  removed: "status-removed",
};

interface TreeNodeViewProps {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  onSelect: (file: FileNode) => void;
  collapseKey: number;
}

function TreeNodeView({ node, depth, selectedPath, onSelect, collapseKey }: TreeNodeViewProps) {
  const [open, setOpen] = useState(true);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    setOpen(false);
  }, [collapseKey]);

  if (node.type === "dir") {
    return (
      <div className="tree-dir">
        <div
          className="tree-dir-label"
          style={{ paddingLeft: 12 + depth * 16 }}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="dir-arrow">{open ? "▾" : "▸"}</span>
          <span className="dir-icon">{open ? "📂" : "📁"}</span>
          <span className="dir-name">{node.name}</span>
        </div>
        {open &&
          Array.from(node.children.values()).map((child) => (
            <TreeNodeView
              key={child.name}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
              collapseKey={collapseKey}
            />
          ))}
      </div>
    );
  }

  const file = node.fileNode!;
  const isSelected = selectedPath === file.path;

  return (
    <div
      className={`tree-file ${STATUS_CLASS[file.status]} ${isSelected ? "selected" : ""}`}
      style={{ paddingLeft: 12 + depth * 16 + 14 }}
      onClick={() => onSelect(file)}
    >
      <span className="file-status-dot" />
      <span className="file-name">{node.name}</span>
      <span className="file-status-label">{file.status}</span>
    </div>
  );
}

interface FileTreeProps {
  files: FileNode[];
  stats: FolderStats;
  selectedPath: string | null;
  onSelect: (file: FileNode) => void;
}

export function FileTree({ files, stats, selectedPath, onSelect }: FileTreeProps) {
  const tree = useMemo(() => buildTree(files), [files]);
  const [collapseKey, setCollapseKey] = useState(0);

  return (
    <div className="file-tree">
      <div className="tree-header">
        <span>Explorer</span>
        <button
          className="btn-collapse-all"
          onClick={() => setCollapseKey((k) => k + 1)}
          title="Collapse all"
        >
          ⊟
        </button>
      </div>
      <div className="tree-stats">
        <span className="stat-modified">~ {stats.modified}</span>
        <span className="stat-added">+ {stats.added}</span>
        <span className="stat-removed">- {stats.removed}</span>
      </div>
      <div className="tree-body">
        {files.length === 0 ? (
          <div className="tree-empty">No differences found</div>
        ) : (
          Array.from(tree.values()).map((node) => (
            <TreeNodeView
              key={node.name}
              node={node}
              depth={0}
              selectedPath={selectedPath}
              collapseKey={collapseKey}
              onSelect={onSelect}
            />
          ))
        )}
      </div>
    </div>
  );
}
