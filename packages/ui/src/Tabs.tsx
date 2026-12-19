export interface Choice<T extends string> {
  id: T;
  label: string;
}

/** A row of words, one picked: the views in the top bar, or the modes in a header. */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: readonly Choice<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="elm-tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          className="elm-tab"
          aria-selected={item.id === value}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** A choice among a few options, as pills, several on at once: filters, perspectives. */
export function Chips<T extends string>({
  items,
  value,
  onChange,
}: {
  items: readonly Choice<T>[];
  value: readonly T[];
  onChange: (next: T[]) => void;
}) {
  const toggle = (id: T) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div className="elm-chips">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="elm-chip"
          aria-pressed={value.includes(item.id)}
          onClick={() => toggle(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
