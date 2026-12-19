import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";

// the glyph size for each button size, from tokens.css: --glyph-size and --hdr-glyph
const GLYPH = { s: 13, m: 16, l: 20, hdr: 16 } as const;

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: LucideIcon;
  /** What the button does, in a few words. It is the tooltip and what a screen reader says. */
  label: string;
  size?: keyof typeof GLYPH;
  /** On: the accent colour, for a toggle that is on or a mode that is picked. */
  on?: boolean;
}

/** Every icon in elm is a button with a label: there are no bare glyphs that do something. */
export function IconButton({ icon: Icon, label, size = "hdr", on, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={["elm-ico", rest.className].filter(Boolean).join(" ")}
      data-size={size}
      data-tip={label}
      aria-label={label}
      aria-pressed={on === undefined ? undefined : on}
    >
      <Icon size={GLYPH[size]} strokeWidth={2} aria-hidden />
    </button>
  );
}
