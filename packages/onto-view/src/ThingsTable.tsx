// The things under a kind, as a table: directly, or under any kind below it too. A thing's words,
// where it was found, its kind and attributes, and how far its classification has come.
import { Chips, SubBar, useRemembered } from "@elm/ui";
import { useData } from "./context";
import { thingText } from "./describe";
import { BucketMark } from "./marks";

export function ThingsTable({
  kind, onSelectKind, selected, onSelectThing,
}: {
  kind?: string;
  onSelectKind?: (id: string) => void;
  selected?: string | null;
  onSelectThing?: (id: string) => void;
}) {
  const [scope, setScope] = useRemembered<string[]>("things:scope", ["inherited"]);
  const inherited = scope.includes("inherited");
  const { data } = useData((a) => a.things({ kind, inherited }), `${kind}|${inherited}`);
  return (
    <div>
      <SubBar>
        <Chips items={[{ id: "inherited", label: "kinds under it too" }]} value={scope} onChange={setScope} />
      </SubBar>
      <table className="elm-table">
        <thead>
          <tr>
            <th>thing</th>
            <th>kind</th>
            <th>attributes</th>
            <th>sample</th>
            <th>found</th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((t) => (
            <tr key={t.id} aria-selected={t.id === selected} onClick={() => onSelectThing?.(t.id)} className="onto-click">
              <td>{t.text || thingText(t.id)}</td>
              <td>
                {t.kind && (
                  <button
                    type="button"
                    className="onto-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectKind?.(t.kind!);
                    }}
                  >
                    {t.kind}
                  </button>
                )}
              </td>
              <td className="onto-soft">
                {Object.entries(t.attrs)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(", ")}
              </td>
              <td className="onto-soft">{t.sample}</td>
              <td>
                <BucketMark bucket={t.bucket} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
