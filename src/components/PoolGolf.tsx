"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { GolfGame } from "@/game/golf";
import { relativeToPar } from "@/game/scoring";
import { FineAim, PowerBar, SpinControl } from "./Controls";
import { Scorecard } from "./Scorecard";
import { Scene } from "./scene/Scene";

export default function PoolGolf() {
  const [game] = useState(() => new GolfGame());
  const ui = useSyncExternalStore(game.subscribe, game.getUi);
  const { holes } = game.course;
  const hole = holes[ui.hole];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") game.turnAim(e.shiftKey ? -0.02 : -0.003);
      else if (e.key === "ArrowRight") game.turnAim(e.shiftKey ? 0.02 : 0.003);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [game]);

  let played = 0;
  let diff = 0;
  ui.scores.forEach((sc, k) => {
    if (sc != null) {
      played++;
      diff += sc - holes[k].par;
    }
  });

  return (
    <div className="app">
      <header>
        <div>
          <div className="eyebrow">
            <Link href="/">&#8249; Games</Link> &middot; Golf &middot; {game.course.name}
          </div>
          <div className="title">
            <button className="nav" aria-label="Previous hole" onClick={() => game.loadHole(ui.hole - 1)}>
              &#8249;
            </button>
            <h1>Hole {hole.number}</h1>
            <button className="nav" aria-label="Next hole" onClick={() => game.loadHole(ui.hole + 1)}>
              &#8250;
            </button>
          </div>
        </div>
        <div className="stats">
          <div className="stat">
            <b>{hole.par}</b>
            <span>Par</span>
          </div>
          <div className="stat">
            <b>{ui.strokes}</b>
            <span>Strokes</span>
          </div>
          <div className="stat">
            <b>{played ? relativeToPar(diff) : "–"}</b>
            <span>{played ? `Thru ${played}` : "Round"}</span>
          </div>
        </div>
      </header>

      <div className="stage">
        <Scene game={game} hazards={game.hazards} />
        <button className="viewBtn" onClick={() => game.toggleOverhead()}>
          {ui.overhead ? "Cue view" : "Overhead"}
        </button>
        <SpinControl game={game} tip={ui.tip} />
        <FineAim game={game} />
        <PowerBar game={game} enabled={ui.mode === "aim"} />

        {ui.result && (
          <div className="result" role="dialog" aria-label="Hole result">
            <h2 className={ui.result.under ? "under" : undefined}>{ui.result.name}</h2>
            <p>{ui.result.detail}</p>
            <div className="row">
              <button onClick={() => game.loadHole(ui.hole)}>Replay hole</button>
              <button className="primary" onClick={() => game.loadHole(ui.hole + 1)}>
                {ui.hole === holes.length - 1 ? "Back to hole 1" : "Next hole"}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="bar">
        <div className="hint" aria-live="polite">
          {ui.hint}
        </div>
        {ui.mode === "place" && (
          <button className="go" onClick={() => game.confirmPlacement()}>
            Place ball
          </button>
        )}
        <button onClick={() => game.loadHole(ui.hole)}>Restart hole</button>
      </div>

      <Scorecard course={game.course} scores={ui.scores} current={ui.hole} onPick={(k) => game.loadHole(k)} />
    </div>
  );
}
