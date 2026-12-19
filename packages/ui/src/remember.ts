// Small per-browser memory for view state (a rail open or closed, the tab in view).
// Storage can be missing or throw (private mode, some embeds), so every read and write is guarded
// and the state still works for the session without it.
import { useCallback, useState } from "react";

export function recall<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`elm:${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function keep<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`elm:${key}`, JSON.stringify(value));
  } catch {
    // nothing to do: the value still lives in React state
  }
}

/** useState that remembers its value under `key` between visits. */
export function useRemembered<T>(key: string, fallback: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => recall(key, fallback));
  const set = useCallback(
    (next: T) => {
      setValue(next);
      keep(key, next);
    },
    [key],
  );
  return [value, set];
}
