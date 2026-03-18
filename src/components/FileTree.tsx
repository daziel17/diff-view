import { useMemo, useState } from "react";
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

const STATUS_ICON: Record<string, string> = {
  modified: "~",
  added: "+",
  removed: "-",
};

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
}

function TreeNodeView({ node, depth, selectedPath, onSelect }: TreeNodeViewProps) {
  const [open, setOpen] = useState(true);

  if (node.type === "dir") {
    return (
      <div className="tree-dir">
        <div
          className="tree-dir-label"
          style={{ paddingLeft: depth * 16 }}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="dir-arrow">{open ? "▾" : "▸"}</span>
          <span className="dir-name">{node.name}/</span>
        </div>
        {open &&
          Array.from(node.children.values()).map((child) => (
            <TreeNodeView
              key={child.name}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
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
      style={{ paddingLeft: depth * 16 + 20 }}
      onClick={() => onSelect(file)}
    >
      <span className="file-status-icon">{STATUS_ICON[file.status]}</span>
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

  return (
    <div className="file-tree">
      <div className="tree-stats">
        <span className="stat-modified">~ {stats.modified} modified</span>
        <span className="stat-added">+ {stats.added} added</span>
        <span className="stat-removed">- {stats.removed} removed</span>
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
              onSelect={onSelect}
            />
          ))
        )}
      </div>
    </div>
  );
}
