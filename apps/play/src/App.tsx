// The lab. Two views on the shell:
//   play: pick a round (left), look at its turns or review what it said (workspace), inspect a proposal (right)
//   onto: pick a kind (left), look at its things, evidence or history (workspace), its card or a proposal (right)
// The onto parts come from @elm/onto-view, so another host can mount the same ones.
import { Header, LookControls, Rail, Shell, Tabs, TopBar, Workspace, useRemembered, type Choice } from "@elm/ui";
import { History, KindCard, KindTree, OntoProvider, ProposalInspector, ProposalQueue, ThingsTable, httpOnto } from "@elm/onto-view";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { RoundList, Turns } from "./play";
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
  const [round, setRound] = useRemembered<string>("play:round", "");
  const [mode, setMode] = useRemembered<RoundMode>("play:mode", "review");
  const [proposal, setProposal] = useState<string | null>(null);
  useEffect(() => setProposal(null), [round]);
  return (
    <Shell
      top={top}
      left={
        <Rail side="left" name="play:left" title="rounds">
          <RoundList selected={round} onSelect={setRound} />
        </Rail>
      }
      right={
        <Rail side="right" name="play:right" title="inspect">
          {proposal && <ProposalInspector id={proposal} onSelect={setProposal} />}
        </Rail>
      }
    >
      <Workspace header={<Header title={round || "round"} modes={<Tabs label="modes" items={ROUND_MODES} value={mode} onChange={setMode} />} />}>
        {round && mode === "review" && <ProposalQueue key={round} round={round} selected={proposal} onSelect={setProposal} name="round-queue" />}
        {round && mode === "turns" && <Turns round={round} />}
        {round && mode === "scores" && <Scores round={round} />}
      </Workspace>
    </Shell>
  );
}

type KindMode = "things" | "evidence" | "history";
const KIND_MODES: Choice<KindMode>[] = [
  { id: "things", label: "things" },
  { id: "evidence", label: "evidence" },
  { id: "history", label: "history" },
];

function OntoView({ top }: { top: ReactNode }) {
  const [kind, setKind] = useRemembered<string>("onto:kind", "thing");
  const [mode, setMode] = useRemembered<KindMode>("onto:mode", "things");
  const [proposal, setProposal] = useState<string | null>(null);
  useEffect(() => setProposal(null), [kind, mode]);
  return (
    <Shell
      top={top}
      left={
        <Rail side="left" name="onto:left" title="kinds">
          <KindTree selected={kind} onSelect={setKind} />
        </Rail>
      }
      right={
        <Rail side="right" name="onto:right" title={proposal ? "proposal" : "kind"}>
          {proposal ? <ProposalInspector id={proposal} onSelect={setProposal} /> : <KindCard kind={kind} onSelectProposal={setProposal} onSelectKind={setKind} />}
        </Rail>
      }
    >
      <Workspace header={<Header title={kind} modes={<Tabs label="modes" items={KIND_MODES} value={mode} onChange={setMode} />} />}>
        {mode === "things" && <ThingsTable kind={kind} onSelectKind={setKind} />}
        {mode === "evidence" && <ProposalQueue key={kind} about={kind} selected={proposal} onSelect={setProposal} name="kind-queue" />}
        {mode === "history" && <History subject={kind === "thing" ? undefined : kind} />}
      </Workspace>
    </Shell>
  );
}
