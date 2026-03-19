import "./Toolbar.css";

interface ToolbarProps {
  onCompare: () => void;
  onClear: () => void;
  viewMode: "split" | "unified";
  onViewModeChange: (mode: "split" | "unified") => void;
  stats: { added: number; removed: number } | null;
  canCompare: boolean;
}

export function Toolbar({
  onCompare,
  onClear,
  viewMode,
  onViewModeChange,
  stats,
  canCompare,
}: ToolbarProps) {
  return (
    <div className="toolbar">
      <div className="toolbar-left">
        <button
          className="btn-compare"
          onClick={onCompare}
          disabled={!canCompare}
        >
          Compare
        </button>
        <button className="btn-clear" onClick={onClear}>
          Clear
        </button>
      </div>

      <div className="toolbar-center">
        {stats && (
          <span className="diff-stats">
            <span className="stat-added">+{stats.added}</span>
            <span className="stat-removed">−{stats.removed}</span>
          </span>
        )}
      </div>

      <div className="toolbar-right">
        <div className="view-toggle">
          <button
            className={`btn-toggle ${viewMode === "split" ? "active" : ""}`}
            onClick={() => onViewModeChange("split")}
          >
            Split
          </button>
          <button
            className={`btn-toggle ${viewMode === "unified" ? "active" : ""}`}
            onClick={() => onViewModeChange("unified")}
          >
            Unified
          </button>
        </div>
      </div>
    </div>
  );
}
