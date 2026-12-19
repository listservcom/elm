// One thing, for a right rail: its words where they were found in the sample, whether it is worth
// keeping, the kinds proposed for it side by side (pick one), and its attributes. The sample's text
// comes from the host: the views never read files.
import { Button } from "@elm/ui";
import { useEffect, useState } from "react";
import { useData, useOnto } from "./context";
import { thingSample } from "./describe";
import { BucketMark } from "./marks";

export function ThingCard({
  thing, source, onSelectKind, onSelectProposal,
}: {
  thing: string;
  /** the text of a sample, by its name */
  source?: (sample: string) => Promise<string>;
  onSelectKind?: (id: string) => void;
  onSelectProposal?: (id: string) => void;
}) {
  const { api, changed } = useOnto();
  const [error, setError] = useState("");
  const { data: rows } = useData((a) => a.things({ thing, buckets: ["canon", "ready", "emerging", "weak", "rejected"] }), thing);
  const { data: about } = useData((a) => a.proposals({ subject: thing }), thing);
  const row = rows?.[0];
  const sample = thingSample(thing);
  const text = useSource(source, sample);

  if (!row) return null;
  const found = about?.find((p) => p.change === "thing_found");
  const kinds = (about ?? []).filter((p) => p.change === "thing_is_a").sort((a, b) => b.support.for - a.support.for);
  const act = async (id: string, action: "accept" | "reject" | "reopen") => {
    setError("");
    try {
      await api.decide(id, action);
      changed(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="onto-inspect">
      <section className="onto-sec">
        <div className="onto-says">{row.text}</div>
        <div className="onto-facts">
          <span>{sample}</span>
          {row.kind && (
            <span>
              a{" "}
              <button type="button" className="onto-link" onClick={() => onSelectKind?.(row.kind!)}>
                {row.kind}
              </button>
            </span>
          )}
        </div>
        {found && (
          <div className="onto-acts">
            <BucketMark bucket={found.bucket} disputed={found.disputed} />
            <span className="onto-soft">worth keeping?</span>
            <span className="onto-spacer" />
            {found.status !== "rejected" && <Button onClick={() => act(found.id, "reject")}>noise</Button>}
            {found.status !== "accepted" && (
              <Button primary onClick={() => act(found.id, "accept")}>
                keep
              </Button>
            )}
            {found.status !== "proposed" && <Button onClick={() => act(found.id, "reopen")}>reopen</Button>}
          </div>
        )}
        {error && <div className="onto-error">{error}</div>}
      </section>
      {text !== undefined && (
        <section className="onto-sec">
          <h3 className="onto-h">in the sample</h3>
          <Excerpt text={text} words={row.text} />
        </section>
      )}
      {kinds.length > 0 && (
        <section className="onto-sec">
          <h3 className="onto-h">kinds proposed</h3>
          {kinds.map((p) => (
            <div key={p.id} className="onto-rival">
              <button type="button" className="onto-rival-says" onClick={() => onSelectProposal?.(p.id)}>
                {p.object}
              </button>
              <span className="onto-soft">{p.support.for}</span>
              {p.status === "accepted" ? <BucketMark bucket="canon" /> : <Button onClick={() => act(p.id, "accept")}>pick</Button>}
            </div>
          ))}
        </section>
      )}
      {Object.keys(row.attrs).length > 0 && (
        <section className="onto-sec">
          <h3 className="onto-h">attributes</h3>
          {Object.entries(row.attrs).map(([k, v]) => (
            <div key={k} className="onto-attr">
              <span className="onto-soft">{k}</span> {v}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function useSource(source: ((sample: string) => Promise<string>) | undefined, sample: string): string | undefined {
  const [text, setText] = useState<string>();
  useEffect(() => {
    if (!source) return;
    let live = true;
    source(sample).then(
      (t) => live && setText(t),
      () => live && setText(undefined),
    );
    return () => {
      live = false;
    };
  }, [source, sample]);
  return text;
}

/**
 * The sample with the thing's words marked, trimmed to the lines around them. The words are found
 * without regard to case or spacing; if they are not there as written, the whole text shows unmarked.
 */
export function Excerpt({ text, words, around = 2 }: { text: string; words: string; around?: number }) {
  const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ");
  const lines = text.split("\n");
  const at = lines.findIndex((l) => flat(l).includes(flat(words).trim()));
  if (at < 0) return <pre className="onto-excerpt">{text.trim()}</pre>;
  const from = Math.max(0, at - around);
  const to = Math.min(lines.length, at + around + 1);
  return (
    <pre className="onto-excerpt">
      {from > 0 && "…\n"}
      {lines.slice(from, to).map((line, i) => {
        if (from + i !== at) return `${line}\n`;
        const start = flat(line).indexOf(flat(words).trim());
        // the flattened index matches the line's own when the line has no runs of spaces before it
        const exact = line.toLowerCase().indexOf(words.toLowerCase().trim());
        const s = exact >= 0 ? exact : start;
        const len = words.trim().length;
        return (
          <span key={i}>
            {line.slice(0, s)}
            <mark>{line.slice(s, s + len)}</mark>
            {line.slice(s + len)}
            {"\n"}
          </span>
        );
      })}
      {to < lines.length && "…"}
    </pre>
  );
}
