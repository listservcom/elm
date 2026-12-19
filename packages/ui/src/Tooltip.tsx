// One tooltip for the whole page. Anything with a data-tip attribute gets it on hover or keyboard
// focus, placed under the element and kept inside the window. It is fixed, so a rail or a top bar
// that clips its content does not clip the tooltip.
import { useEffect, useState } from "react";

interface Tip {
  text: string;
  x: number;
  y: number;
}

const DELAY_MS = 450;

export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    const show = (event: Event) => {
      const el = (event.target as Element | null)?.closest?.("[data-tip]");
      window.clearTimeout(timer);
      if (!el) return setTip(null);
      const text = el.getAttribute("data-tip") ?? "";
      timer = window.setTimeout(() => {
        const box = el.getBoundingClientRect();
        setTip({ text, x: box.left + box.width / 2, y: box.bottom + 6 });
      }, DELAY_MS);
    };
    const hide = () => {
      window.clearTimeout(timer);
      setTip(null);
    };
    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("focusout", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("focusout", hide);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!tip) return null;
  // centred under the element, but never past the window's edges
  const left = Math.min(Math.max(tip.x, 60), window.innerWidth - 60);
  return (
    <div className="elm-tooltip" role="tooltip" style={{ left, top: tip.y, transform: "translateX(-50%)" }}>
      {tip.text}
    </div>
  );
}
