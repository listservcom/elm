// The play view's own parts: the rounds to pick from, and a round's turns. They read the lab's files
// through /api/play, and the open proposals of each round through the onto api.
import { useData } from "@elm/onto-view";
import { useCallback, useEffect, useRef, useState } from "react";

interface RoundFile {
  id: string;
  samples: string[];
  repeats: number;
  players: string[];
  judge: string | null;
}

interface TurnSummary {
  run: string;
  actor: string;
  sample: string;
  things: number;
  problems: string[];
  error: string;
  model: string;
  seconds: number;
  tokens: number;
}

function useJson<T>(url: string | null, key = ""): T | undefined {
  const [data, setData] = useState<T>();
  useEffect(() => {
    if (!url) return;
    let live = true;
    fetch(url)
      .then((r) => (r.ok ? r.json() : undefined))
      .then((d) => live && setData(d as T))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [url, key]);
  return data;
}

/** The round playing now, if any: polled while it plays. `onProgress` runs each time a turn lands. */
export interface Running {
  id: string;
  planned: number;
  judgeTurns: number;
  turns: number;
  judged: number;
  failed: number;
  done: boolean;
  stopped: boolean;
  error: string;
}

export function useRunning(onProgress: () => void) {
  const [running, setRunning] = useState<Running | null>(null);
  const last = useRef(-1);
  const progress = useRef(onProgress);
  progress.current = onProgress;
  const look = useCallback(async () => {
    const r = (await fetch("/api/play/running").then((x) => x.json()).catch(() => null)) as Running | null;
    setRunning(r);
    const tick = r ? r.turns + r.judged + (r.done ? 1 : 0) : 0;
    if (last.current >= 0 && tick !== last.current) progress.current();
    last.current = tick;
    return r;
  }, []);
  useEffect(() => {
    void look();
  }, [look]);
  useEffect(() => {
    if (!running || running.done) return;
    const timer = setInterval(() => void look(), 2000);
    return () => clearInterval(timer);
  }, [running, look]);
  const stop = async () => {
    await fetch("/api/play/running/stop", { method: "POST" });
    await look();
  };
  return { running, look, stop };
}

export function RoundList({
  selected, onSelect, running, tick,
}: {
  selected: string;
  onSelect: (id: string) => void;
  running: Running | null;
  /** changes as a playing round's turns land, so the list loads again */
  tick: number;
}) {
  const files = useJson<RoundFile[]>("/api/play/rounds", String(tick));
  const { data: open } = useData((a) => a.rounds(), "rounds");
  const openBy = new Map((open ?? []).map((r) => [r.id, r.open]));
  useEffect(() => {
    if (!selected && files?.[0]) onSelect(files[0].id);
  }, [files, selected, onSelect]);
  return (
    <div>
      {(files ?? []).map((r) => (
        <button key={r.id} type="button" className="elm-row" aria-current={r.id === selected} onClick={() => onSelect(r.id)}>
          <div className="play-round-id">{r.id}</div>
          <div className="play-round-what">
            {running?.id === r.id && !running.done ? (
              <span className="play-playing">
                playing {running.turns}/{running.planned}
                {running.judgeTurns ? `, judged ${running.judged}` : ""}
              </span>
            ) : (
              <>
                {r.players.length} players · {r.samples.length} samples × {r.repeats}
                {openBy.get(r.id) ? ` · ${openBy.get(r.id)} open` : ""}
              </>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}

/** A round's turns, as the lab's files have them. */
export const useTurns = (round: string, tick = 0) =>
  useJson<TurnSummary[]>(`/api/play/rounds/${encodeURIComponent(round)}`, `${round}|${tick}`);

export function Turns({ round, tick = 0 }: { round: string; tick?: number }) {
  const turns = useTurns(round, tick);
  return (
    <table className="elm-table">
      <thead>
        <tr>
          <th>who</th>
          <th>sample</th>
          <th className="num">things</th>
          <th>problems</th>
          <th className="num">seconds</th>
          <th className="num">tokens</th>
        </tr>
      </thead>
      <tbody>
        {(turns ?? []).map((t) => (
          <tr key={`${t.run}|${t.actor}`}>
            <td>
              {t.actor.replace(/^(player|judge):/, "$1 ")}
              <div className="play-soft">{t.run.slice(round.length + 1)}</div>
            </td>
            <td>{t.sample}</td>
            <td className="num">{t.actor.startsWith("player:") ? t.things : ""}</td>
            <td className={t.error ? "play-bad" : "play-soft"}>{t.error || t.problems.join("; ")}</td>
            <td className="num">{t.seconds.toFixed(1)}</td>
            <td className="num">{t.tokens || ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
