// The shell: a top bar, then the left rail, the workspace and the right rail. Each region has one job:
// the top bar says where you are, the left rail picks, the workspace shows what is picked, and the
// right rail inspects it. See GUIDE.md.
import { ChevronUp, Ellipsis, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from "lucide-react";
import type { ReactNode } from "react";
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
  const Icon = side === "left" ? (open ? PanelLeftClose : PanelLeftOpen) : open ? PanelRightClose : PanelRightOpen;
  return (
    <aside className="elm-rail" data-side={side} data-open={open} aria-label={typeof title === "string" ? title : name}>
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
