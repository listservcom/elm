// A round's scores: each player's stats against decisions (or the judge, where nothing is decided),
// with what its turns cost; and each judge, how often it agreed and how often decisions agree with it.
import type { Ratio } from "@elm/onto-curate";
import { useData } from "@elm/onto-view";
import { Chips, SubBar, useRemembered } from "@elm/ui";
import { useTurns } from "./play";

const pct = (r: Ratio) => (r.of ? `${Math.round((100 * r.right) / r.of)}%` : "");
const count = (r: Ratio) => (r.of ? `${r.right}/${r.of}` : "");
const name = (actor: string) => actor.replace(/^(player|judge):/, "");

export function Scores({ round, tick = 0 }: { round: string; tick?: number }) {
  const [scope, setScope] = useRemembered<string[]>("scores:scope", ["round"]);
  const only = scope.includes("round");
  const { data } = useData((a) => a.scores(only ? round : undefined), `${round}|${only}`);
  const turns = useTurns(round, tick);

  // what a turn costs, for this round's turns: every round's files would be a second load for little
  const cost = new Map<string, { tokens: number; seconds: number; turns: number }>();
  for (const t of turns ?? []) {
    const c = cost.get(t.actor) ?? { tokens: 0, seconds: 0, turns: 0 };
    cost.set(t.actor, { tokens: c.tokens + t.tokens, seconds: c.seconds + t.seconds, turns: c.turns + 1 });
  }
  const per = (actor: string, key: "tokens" | "seconds") => {
    const c = cost.get(actor);
    return only && c?.turns ? (key === "tokens" ? Math.round(c.tokens / c.turns).toLocaleString() : (c.seconds / c.turns).toFixed(1)) : "";
  };

  return (
    <div>
      <SubBar>
        <Chips items={[{ id: "round", label: "this round only" }]} value={scope} onChange={setScope} />
      </SubBar>
      <table className="elm-table">
        <thead>
          <tr>
            <th>player</th>
            <th className="num" title="the mean of signal, coverage, naming, placement and steadiness">score</th>
            <th className="num" title="of the things it found, the share worth keeping">signal</th>
            <th className="num" title="of the things worth keeping, the share its turns found">coverage</th>
            <th className="num" title="of its things' kinds, the share that are right">naming</th>
            <th className="num" title="of its kinds' parents, the share that are right">placement</th>
            <th className="num" title="how alike its tries of a sample are">steadiness</th>
            <th className="num" title="accepted changes it was first to propose">lead</th>
            <th className="num">turns</th>
            <th className="num">tokens / turn</th>
            <th className="num">s / turn</th>
          </tr>
        </thead>
        <tbody>
          {(data?.players ?? []).map((p) => (
            <tr key={p.actor}>
              <td>{name(p.actor)}</td>
              <td className="num play-score">{p.score ?? ""}</td>
              <Cell r={p.signal} />
              <Cell r={p.coverage} />
              <Cell r={p.naming} />
              <Cell r={p.placement} />
              <td className="num">{p.steadiness.samples ? `${Math.round(100 * p.steadiness.value)}%` : ""}</td>
              <td className="num">{p.lead || ""}</td>
              <td className="num">{p.turns}</td>
              <td className="num">{per(p.actor, "tokens")}</td>
              <td className="num">{per(p.actor, "seconds")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(data?.judges.length ?? 0) > 0 && (
        <table className="elm-table play-judges">
          <thead>
            <tr>
              <th>judge</th>
              <th className="num" title="the share of its marks that agree with the player: near 100% means it adds little">agrees with players</th>
              <th className="num" title="of its marks on proposals now decided, the share the decision agrees with">agrees with decisions</th>
              <th className="num">marks</th>
              <th className="num">tokens / turn</th>
              <th className="num">s / turn</th>
            </tr>
          </thead>
          <tbody>
            {data!.judges.map((j) => (
              <tr key={j.actor}>
                <td>{name(j.actor)}</td>
                <td className="num">{Math.round(100 * j.agreeing)}%</td>
                <Cell r={j.precision} />
                <td className="num">{j.marks}</td>
                <td className="num">{per(j.actor, "tokens")}</td>
                <td className="num">{per(j.actor, "seconds")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Cell({ r }: { r: Ratio }) {
  return (
    <td className="num" title={count(r)}>
      {pct(r)}
      {r.of > 0 && <span className="play-of"> {count(r)}</span>}
    </td>
  );
}
