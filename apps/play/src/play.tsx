// The play view's own parts: the rounds to pick from, and a round's turns. They read the lab's files
// through /api/play, and the open proposals of each round through the onto api.
import { useData } from "@elm/onto-view";
import { useEffect, useState } from "react";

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

export function RoundList({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const files = useJson<RoundFile[]>("/api/play/rounds");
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
            {r.players.length} players · {r.samples.length} samples × {r.repeats}
            {openBy.get(r.id) ? ` · ${openBy.get(r.id)} open` : ""}
          </div>
        </button>
      ))}
    </div>
  );
}

/** A round's turns, as the lab's files have them. */
export const useTurns = (round: string) => useJson<TurnSummary[]>(`/api/play/rounds/${encodeURIComponent(round)}`, round);

export function Turns({ round }: { round: string }) {
  const turns = useTurns(round);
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
