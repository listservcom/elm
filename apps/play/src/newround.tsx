// A new round, set up in the browser: which players, which samples, how many tries, with or without
// the judge, and what it will cost before it starts. The estimate comes from what turns cost before.
import { Button, Chips, SubBar, type Choice } from "@elm/ui";
import { useEffect, useState } from "react";

interface GameInfo {
  game: { players: string[]; samples: string[]; repeats: number; judge: string };
  players: { name: string; model: string; reasoning: string; note: string; played: boolean }[];
  samples: string[];
  judge: { name: string; model: string; reasoning: string; note: string };
}

interface Estimate {
  turns: number;
  judgeTurns: number;
  tokens: number;
  seconds: number;
  guessed: boolean;
  error?: string;
}

const post = async <T,>(url: string, body: unknown): Promise<T> => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return (await r.json()) as T;
};

const REPEATS: Choice<string>[] = [
  { id: "1", label: "1 try" },
  { id: "2", label: "2 tries" },
  { id: "3", label: "3 tries" },
];

const about = (seconds: number) => (seconds < 90 ? `${seconds} s` : `${Math.round(seconds / 60)} min`);

export function NewRound({ onStarted }: { onStarted: (id: string) => void }) {
  const [info, setInfo] = useState<GameInfo>();
  const [players, setPlayers] = useState<string[]>([]);
  const [samples, setSamples] = useState<string[]>([]);
  const [repeats, setRepeats] = useState<string[]>(["1"]);
  const [judge, setJudge] = useState<string[]>(["judge"]);
  const [est, setEst] = useState<Estimate>();
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/play/game")
      .then((r) => r.json())
      .then((g: GameInfo) => {
        setInfo(g);
        setPlayers(g.game.players);
        setSamples(g.game.samples);
      })
      .catch((e: unknown) => setError(String(e)));
  }, []);

  const ask = { players, samples, repeats: Number(repeats[0] ?? 1), judge: judge.includes("judge") };
  const key = JSON.stringify(ask);
  useEffect(() => {
    if (!info || !players.length || !samples.length) return setEst(undefined);
    let live = true;
    void post<Estimate>("/api/play/estimate", ask).then((e) => live && setEst(e));
    return () => {
      live = false;
    };
    // the ask is new each render; its JSON says when it changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, info]);

  if (!info) return error ? <div className="onto-error">{error}</div> : null;
  const start = async () => {
    setError("");
    const r = await post<{ id?: string; error?: string }>("/api/play/rounds", ask);
    if (r.id) onStarted(r.id);
    else setError(r.error ?? "the round did not start");
  };

  return (
    <div className="play-new">
      <section className="play-new-sec">
        <h3 className="onto-h">players</h3>
        <Chips items={info.players.map((p) => ({ id: p.name, label: `${p.name} · ${p.model} · ${p.reasoning}` }))} value={players} onChange={setPlayers} />
      </section>
      <section className="play-new-sec">
        <h3 className="onto-h">samples</h3>
        <Chips items={info.samples.map((s) => ({ id: s, label: s }))} value={samples} onChange={setSamples} />
      </section>
      <section className="play-new-sec">
        <h3 className="onto-h">tries of each sample</h3>
        <Chips items={REPEATS} value={repeats} onChange={(next) => setRepeats(next.filter((n) => !repeats.includes(n)).slice(-1))} />
      </section>
      <section className="play-new-sec">
        <h3 className="onto-h">judge</h3>
        <Chips items={[{ id: "judge", label: `${info.judge.name} · ${info.judge.model} · ${info.judge.reasoning}` }]} value={judge} onChange={setJudge} />
      </section>
      <SubBar>
        <span className="play-estimate">
          {est?.error
            ? ""
            : est
              ? `${est.turns} turns${est.judgeTurns ? `, up to ${est.judgeTurns} judged` : ""} · about ${Math.round(est.tokens / 1000)}k tokens · about ${about(est.seconds)}${est.guessed ? " (a guess for players or judges that have not played)" : ""}`
              : ""}
        </span>
        <span className="onto-spacer" />
        <Button primary disabled={!est || !!est.error} onClick={start}>
          start round
        </Button>
      </SubBar>
      {(est?.error || error) && <div className="onto-error">{est?.error || error}</div>}
    </div>
  );
}
