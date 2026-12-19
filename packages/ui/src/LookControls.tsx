// The top bar's look controls: the palette picker (a small popup, since it is a list) and light or dark.
import { Moon, Palette as PaletteIcon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "./IconButton";
import { PALETTES, useLook } from "./theme";

export function LookControls() {
  const { palette, setPalette, theme, setTheme } = useLook();
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);

  // the menu closes on any click outside it, and on Escape
  useEffect(() => {
    if (!menu) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event instanceof PointerEvent && (event.target as Element).closest(".elm-popup, [data-palette-button]")) return;
      setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  const openMenu = () => {
    // fixed, not absolute: the top bar clips what is inside it
    const box = anchor.current?.getBoundingClientRect();
    if (!box) return;
    setMenu(menu ? null : { top: box.bottom + 4, right: window.innerWidth - box.right });
  };

  return (
    <>
      <span ref={anchor} data-palette-button>
        <IconButton icon={PaletteIcon} label="palette" on={menu !== null} onClick={openMenu} />
      </span>
      <IconButton
        icon={theme === "dark" ? Sun : Moon}
        label={theme === "dark" ? "light" : "dark"}
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
      {menu && (
        <div className="elm-popup" role="menu" style={{ top: menu.top, right: menu.right }}>
          {PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={p.id === palette}
              className="elm-popup-item"
              onClick={() => {
                setPalette(p.id);
                setMenu(null);
              }}
            >
              <span
                className="elm-swatch"
                style={{ background: `linear-gradient(90deg, ${p.swatch[0]} 50%, ${p.swatch[1]} 50%)` }}
              />
              {p.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
