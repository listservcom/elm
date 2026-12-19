// The look a person picked: a palette, and light or dark. Both are attributes on the root element,
// which tokens.css reads; nothing else changes when they change.
import { useEffect } from "react";
import { useRemembered } from "./remember";

export const PALETTES = [
  { id: "charcoal", label: "charcoal", swatch: ["#F7F7F5", "#232427"] },
  { id: "cobalt", label: "cobalt atelier", swatch: ["#F6F6F3", "#1E4FA3"] },
  { id: "indigo", label: "indigo and mustard", swatch: ["#F5F5F1", "#2F3E73"] },
] as const;

export type Palette = (typeof PALETTES)[number]["id"];
export type Theme = "light" | "dark";

export function applyLook(palette: Palette, theme: Theme, root: HTMLElement = document.documentElement): void {
  root.dataset.palette = palette;
  root.dataset.theme = theme;
}

/** The palette and theme in use, remembered, and applied to the page whenever they change. */
export function useLook() {
  const prefersDark = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
  const [palette, setPalette] = useRemembered<Palette>("palette", "charcoal");
  const [theme, setTheme] = useRemembered<Theme>("theme", prefersDark ? "dark" : "light");
  useEffect(() => applyLook(palette, theme), [palette, theme]);
  return { palette, setPalette, theme, setTheme };
}
