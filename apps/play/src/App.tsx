// The lab. Two views for now, both empty frames waiting for their parts:
// play runs games and reviews rounds; onto curates the ontology the games build.
// The onto view moves to packages/onto-view once it has content, so other hosts can mount it.
import { Header, LookControls, Rail, Shell, Tabs, TopBar, Workspace, useRemembered, type Choice } from "@elm/ui";

type View = "play" | "onto";
const VIEWS: Choice<View>[] = [
  { id: "play", label: "play" },
  { id: "onto", label: "onto" },
];

export function App() {
  const [view, setView] = useRemembered<View>("play:view", "play");
  return (
    <Shell
      top={
        <TopBar
          title="elm"
          views={<Tabs label="views" items={VIEWS} value={view} onChange={setView} />}
          controls={<LookControls />}
        />
      }
      left={view === "play" ? <Rail key="play-left" side="left" name="play:left" title="games" /> : <Rail key="onto-left" side="left" name="onto:left" title="kinds" />}
      right={<Rail key={`${view}-right`} side="right" name={`${view}:right`} title="inspect" />}
    >
      {view === "play" ? <PlayWorkspace /> : <OntoWorkspace />}
    </Shell>
  );
}

// a round, in one of three modes: its turns as they play, the review of what they said, the scores
type RoundMode = "turns" | "review" | "scores";
const ROUND_MODES: Choice<RoundMode>[] = [
  { id: "turns", label: "turns" },
  { id: "review", label: "review" },
  { id: "scores", label: "scores" },
];

function PlayWorkspace() {
  const [mode, setMode] = useRemembered<RoundMode>("play:mode", "review");
  return <Workspace header={<Header title="round" modes={<Tabs label="modes" items={ROUND_MODES} value={mode} onChange={setMode} />} />} />;
}

// a kind, in one of four modes: its subtree, its things, the evidence about it, its decisions
type KindMode = "graph" | "things" | "evidence" | "history";
const KIND_MODES: Choice<KindMode>[] = [
  { id: "graph", label: "graph" },
  { id: "things", label: "things" },
  { id: "evidence", label: "evidence" },
  { id: "history", label: "history" },
];

function OntoWorkspace() {
  const [mode, setMode] = useRemembered<KindMode>("onto:mode", "graph");
  return <Workspace header={<Header title="thing" modes={<Tabs label="modes" items={KIND_MODES} value={mode} onChange={setMode} />} />} />;
}
