// Decisions, newest first: every one, or those about one kind. Each batch can be undone.
import { Button } from "@elm/ui";
import { useData, useOnto } from "./context";

export function History({ subject }: { subject?: string }) {
  const { api, changed } = useOnto();
  const { data } = useData((a) => a.history(subject), subject ?? "");
  return (
    <table className="elm-table">
      <thead>
        <tr>
          <th>when</th>
          <th>decision</th>
          <th>proposal</th>
          <th>batch</th>
        </tr>
      </thead>
      <tbody>
        {(data ?? []).map((d) => (
          <tr key={d.seq}>
            <td className="onto-soft">{d.at.slice(0, 16).replace("T", " ")}</td>
            <td>{d.action}</td>
            <td>{d.proposal}</td>
            <td>
              {d.batch && d.action !== "reopen" && (
                <Button
                  onClick={async () => {
                    await api.undo(d.batch!);
                    changed(null);
                  }}
                >
                  undo batch
                </Button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
