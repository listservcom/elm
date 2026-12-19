// The lab. Two views on the shell:
//   play: pick a round (left), look at its turns or review what it said (workspace), inspect a proposal (right)
//   onto: pick a kind (left), look at its things, evidence or history (workspace), its card or a proposal (right)
// The onto parts come from @elm/onto-view, so another host can mount the same ones.
import { Button, Header, IconButton, LookControls, Rail, Shell, Tabs, TopBar, Workspace, useRemembered, type Choice } from "@elm/ui";
import {
  History, KindCard, KindGraph, KindTree, OntoProvider, ProposalInspector, ProposalQueue, ThingCard, ThingsTable, httpOnto, useOnto,
} from "@elm/onto-view";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { NewRound } from "./newround";
import { RoundList, Turns, useRunning } from "./play";
import { Scores } from "./scores";

type View = "play" | "onto";
const VIEWS: Choice<View>[] = [
  { id: "play", label: "play" },
  { id: "onto", label: "onto" },
];

export function App() {
  const api = useMemo(() => httpOnto("/api/onto"), []);
  const [view, setView] = useRemembered<View>("play:view", "play");
  return (
    <OntoProvider api={api}>
      {view === "play" ? <PlayView top={<Top view={view} setView={setView} />} /> : <OntoView top={<Top view={view} setView={setView} />} />}
    </OntoProvider>
  );
}

function Top({ view, setView }: { view: View; setView: (v: View) => void }) {
  return <TopBar title="elm" views={<Tabs label="views" items={VIEWS} value={view} onChange={setView} />} controls={<LookControls />} />;
}

type RoundMode = "turns" | "review" | "scores";
const ROUND_MODES: Choice<RoundMode>[] = [
  { id: "review", label: "review" },
  { id: "scores", label: "scores" },
  { id: "turns", label: "turns" },
];

function PlayView({ top }: { top: ReactNode }) {
  const { changed } = useOnto();
  const [round, setRound] = useRemembered<string>("play:round", "");
  const [mode, setMode] = useRemembered<RoundMode>("play:mode", "review");
  const [proposal, setProposal] = useState<string | null>(null);
  const { running, look, stop } = useRunning(() => changed());
  useEffect(() => setProposal(null), [round]);
  const tick = running ? running.turns + running.judged + (running.done ? 1 : 0) : 0;
  const playing = running && !running.done && running.id === round;
  const isNew = round === "new";
  return (
    <Shell
      top={top}
      left={
        <Rail side="left" name="play:left" title="rounds" actions={<IconButton icon={Plus} label="new round" on={isNew} onClick={() => setRound("new")} />}>
          <RoundList selected={round} onSelect={setRound} running={running} tick={tick} />
        </Rail>
      }
      right={
        <Rail side="right" name="play:right" title="inspect">
          {proposal && <ProposalInspector id={proposal} onSelect={setProposal} />}
        </Rail>
      }
    >
      <Workspace
        header={
          <Header
            title={isNew ? "new round" : round || "round"}
            modes={isNew ? undefined : <Tabs label="modes" items={ROUND_MODES} value={mode} onChange={setMode} />}
            actions={
              playing ? (
                <>
                  <span className="play-playing">
                    playing {running.turns}/{running.planned}
                    {running.judgeTurns ? ` · judged ${running.judged}` : ""}
                    {running.failed ? ` · ${running.failed} failed` : ""}
                  </span>
                  <Button onClick={stop}>stop</Button>
                </>
              ) : undefined
            }
          />
        }
      >
        {isNew && (
          <NewRound
            onStarted={(id) => {
              setRound(id);
              setMode("turns");
              void look();
            }}
          />
        )}
        {!isNew && round && mode === "review" && <ProposalQueue key={round} round={round} selected={proposal} onSelect={setProposal} name="round-queue" />}
        {!isNew && round && mode === "turns" && <Turns round={round} tick={tick} />}
        {!isNew && round && mode === "scores" && <Scores round={round} tick={tick} />}
        {!isNew && running?.id === round && running.done && running.error && <div className="onto-error">{running.error}</div>}
      </Workspace>
    </Shell>
  );
}

type KindMode = "graph" | "things" | "evidence" | "history";
const KIND_MODES: Choice<KindMode>[] = [
  { id: "graph", label: "graph" },
  { id: "things", label: "things" },
  { id: "evidence", label: "evidence" },
  { id: "history", label: "history" },
];

function OntoView({ top }: { top: ReactNode }) {
  const [kind, setKind] = useRemembered<string>("onto:kind", "thing");
  const [mode, setMode] = useRemembered<KindMode>("onto:mode", "things");
  const [proposal, setProposal] = useState<string | null>(null);
  const [thing, setThing] = useState<string | null>(null);
  useEffect(() => {
    setProposal(null);
    setThing(null);
  }, [kind, mode]);
  const pickThing = (id: string) => {
    setProposal(null);
    setThing(id);
  };
  return (
    <Shell
      top={top}
      left={
        <Rail side="left" name="onto:left" title="kinds">
          <KindTree selected={kind} onSelect={setKind} />
        </Rail>
      }
      right={
        <Rail side="right" name="onto:right" title={proposal ? "proposal" : thing ? "thing" : "kind"}>
          {proposal ? (
            <ProposalInspector id={proposal} onSelect={setProposal} />
          ) : thing ? (
            <ThingCard thing={thing} source={sampleText} onSelectKind={setKind} onSelectProposal={setProposal} />
          ) : (
            <KindCard kind={kind} onSelectProposal={setProposal} onSelectKind={setKind} />
          )}
        </Rail>
      }
    >
      <Workspace header={<Header title={kind} modes={<Tabs label="modes" items={KIND_MODES} value={mode} onChange={setMode} />} />}>
        {mode === "graph" && <KindGraph kind={kind} onSelect={setKind} />}
        {mode === "things" && <ThingsTable kind={kind} onSelectKind={setKind} selected={thing} onSelectThing={pickThing} />}
        {mode === "evidence" && <ProposalQueue key={kind} about={kind} selected={proposal} onSelect={setProposal} name="kind-queue" />}
        {mode === "history" && <History subject={kind === "thing" ? undefined : kind} />}
      </Workspace>
    </Shell>
  );
}

// a sample's text, from the lab's files: what the thing card shows the thing in
const sampleText = (sample: string) =>
  fetch(`/api/play/samples/${encodeURIComponent(sample)}`).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.statusText))));
