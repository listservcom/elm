// The shell: a top bar, then the left rail, the workspace and the right rail. Each region has one job:
// the top bar says where you are, the left rail picks, the workspace shows what is picked, and the
// right rail inspects it. See GUIDE.md.
import { ChevronUp, Ellipsis, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { IconButton } from "./IconButton";
import { useRemembered } from "./remember";
import { TooltipLayer } from "./Tooltip";

export function Shell({
  top,
  left,
  right,
  children,
  name = "shell",
}: {
  top?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  /** Where the top bar's open state is remembered. */
  name?: string;
}) {
  const [topOpen, setTopOpen] = useRemembered(`${name}:top`, true);
  return (
    <div className="elm-shell" data-top={topOpen ? "open" : "closed"}>
      {top}
      {top && (
        <button
          type="button"
          className="elm-fab"
          data-tip={topOpen ? "hide the bar" : "show the bar"}
          aria-label={topOpen ? "hide the bar" : "show the bar"}
          aria-expanded={topOpen}
          onClick={() => setTopOpen(!topOpen)}
        >
          {topOpen ? <ChevronUp size={16} aria-hidden /> : <Ellipsis size={16} aria-hidden />}
        </button>
      )}
      <div className="elm-shell-body">
        {left}
        {children}
        {right}
      </div>
      <TooltipLayer />
    </div>
  );
}

/** The top bar: a title at the left, the views in the middle, the global tools at the right. */
export function TopBar({ title, views, controls }: { title?: ReactNode; views?: ReactNode; controls?: ReactNode }) {
  return (
    <header className="elm-topbar">
      <div className="elm-topbar-row">
        {title && <div className="elm-topbar-title">{title}</div>}
        {views}
        <div className="elm-topbar-controls">
          {controls}
          <span className="elm-topbar-fabslot" aria-hidden />
        </div>
      </div>
    </header>
  );
}

/**
 * A rail. Open, it shows its header and body. Closed, it keeps only its toggle (and `icons`, if
 * given), and the toggle does not move. Its open state is remembered under `name`.
 */
export function Rail({
  side,
  name,
  title,
  actions,
  icons,
  children,
  defaultOpen = true,
}: {
  side: "left" | "right";
  name: string;
  title?: ReactNode;
  actions?: ReactNode;
  icons?: ReactNode;
  children?: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useRemembered(`rail:${name}`, defaultOpen);
  const [width, setWidth] = useRemembered<number | null>(`rail:${name}:w`, null);
  const Icon = side === "left" ? (open ? PanelLeftClose : PanelLeftOpen) : open ? PanelRightClose : PanelRightOpen;
  const style = width ? ({ "--rail-w": `${width}px` } as CSSProperties) : undefined;
  return (
    <aside className="elm-rail" data-side={side} data-open={open} style={style} aria-label={typeof title === "string" ? title : name}>
      {open && <Sash side={side} width={width} onWidth={setWidth} />}
      <div className="elm-rail-inner">
        <div className="elm-header">
          <IconButton icon={Icon} label={open ? "close the rail" : "open the rail"} onClick={() => setOpen(!open)} />
          {title && <h2 className="elm-header-title">{title}</h2>}
          {actions && <div className="elm-header-actions">{actions}</div>}
        </div>
        {icons && <div className="elm-rail-icons">{icons}</div>}
        <div className="elm-rail-body">{children}</div>
      </div>
    </aside>
  );
}

const RAIL_MIN = 220;
const RAIL_MAX = 640;

/**
 * The handle on a rail's inner edge: drag to make the rail wider or narrower, double-click to put it
 * back. The width is remembered with the rail.
 */
function Sash({ side, width, onWidth }: { side: "left" | "right"; width: number | null; onWidth: (w: number | null) => void }) {
  const drag = useRef<{ x: number; w: number } | null>(null);
  const start = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rail = e.currentTarget.parentElement;
    if (!rail) return;
    drag.current = { x: e.clientX, w: width ?? rail.getBoundingClientRect().width };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = (e.clientX - drag.current.x) * (side === "left" ? 1 : -1);
    onWidth(Math.round(Math.min(RAIL_MAX, Math.max(RAIL_MIN, drag.current.w + dx))));
  };
  const end = () => {
    drag.current = null;
  };
  return (
    <div
      className="elm-sash"
      role="separator"
      aria-orientation="vertical"
      aria-label="drag to resize, double-click to reset"
      data-tip="drag to resize, double-click to reset"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => onWidth(null)}
    />
  );
}

/** A block of filters in a rail: chips that wrap onto as many lines as they need. */
export function Filters({ children }: { children: ReactNode }) {
  return <div className="elm-filters">{children}</div>;
}

/** The workspace: the middle region, under its header and any sub-bars. */
export function Workspace({ header, sub, children }: { header?: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <main className="elm-workspace">
      {header}
      {sub}
      <div className="elm-workspace-body">{children}</div>
    </main>
  );
}

/** A header: a title in a fixed slot, then mode tabs, then actions at the right. One row. */
export function Header({ title, modes, actions }: { title?: ReactNode; modes?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="elm-header">
      <h1 className="elm-header-title">{title}</h1>
      {modes}
      {actions && <div className="elm-header-actions">{actions}</div>}
    </div>
  );
}

/** A sub-bar: a row under a header, as tall as it, for filters and the actions on what is in view. */
export function SubBar({ children }: { children: ReactNode }) {
  return <div className="elm-subbar">{children}</div>;
}
