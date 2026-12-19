import type { ButtonHTMLAttributes } from "react";

/** A button with a name. `primary` for the one action a view most expects. */
export function Button({ primary, type = "button", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return <button {...rest} type={type} className={["elm-btn", rest.className].filter(Boolean).join(" ")} data-primary={primary || undefined} />;
}
