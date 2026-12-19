// The views share one api, and one version number that goes up after every decision, so every view
// that shows the ontology loads again when it changes. The last batch is kept for undo.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { OntoApi } from "./api";

interface Onto {
  api: OntoApi;
  version: number;
  /** after a change: every view loads again */
  changed: (batch?: string | null) => void;
  lastBatch: string | null;
}

const Ctx = createContext<Onto | null>(null);

export function OntoProvider({ api, children }: { api: OntoApi; children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [lastBatch, setLastBatch] = useState<string | null>(null);
  const changed = useCallback((batch?: string | null) => {
    if (batch !== undefined) setLastBatch(batch);
    setVersion((v) => v + 1);
  }, []);
  return <Ctx.Provider value={{ api, version, changed, lastBatch }}>{children}</Ctx.Provider>;
}

export function useOnto(): Onto {
  const onto = useContext(Ctx);
  if (!onto) throw new Error("an onto view needs an OntoProvider above it");
  return onto;
}

/** Load data with the api; loads again when `key` or the ontology changes. Keeps the last data while loading. */
export function useData<T>(load: (api: OntoApi) => Promise<T>, key: string): { data: T | undefined; error: string } {
  const { api, version } = useOnto();
  const [state, setState] = useState<{ data: T | undefined; error: string }>({ data: undefined, error: "" });
  useEffect(() => {
    let live = true;
    load(api).then(
      (data) => live && setState({ data, error: "" }),
      (e: unknown) => live && setState((s) => ({ data: s.data, error: e instanceof Error ? e.message : String(e) })),
    );
    return () => {
      live = false;
    };
    // load is a new function every render; key says when it means something new
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, version, key]);
  return state;
}
