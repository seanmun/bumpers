"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { RunOutGame } from "@/game/runout";
import { POINTS, RACKS_PER_MATCH, VARIANT_LABEL, type Variant } from "@/game/runout-scoring";
import { FineAim, PowerBar, SpinControl } from "./Controls";
import { ShareButton } from "./ShareButton";
import { Scene } from "./scene/Scene";

export default function RunOut({ variant }: { variant: Variant }) {
  const [game] = useState(() => new RunOutGame(variant));
  const ui = useSyncExternalStore(game.subscribe, game.getUi);
  const size = game.suitSize;
  const total = game.total;
  const done = game.matchDone;
  const rackNo = Math.min(ui.racks.length + (ui.mode === "done" ? 0 : 1), RACKS_PER_MATCH);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") game.turnAim(e.shiftKey ? -0.02 : -0.003);
      else if (e.key === "ArrowRight") game.turnAim(e.shiftKey ? 0.02 : 0.003);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [game]);

  const down = ui.suit ? ui[ui.suit] : Math.max(ui.solids, ui.stripes);
  const newMatch = () => {
    if (ui.racks.length === 0 || done || window.confirm("Start a new match? This one will be lost.")) game.newMatch();
  };

  return (
    <div className="app">
      <header>
        <div>
          <div className="eyebrow">
            <Link href="/">&#8249; Games</Link> &middot; {VARIANT_LABEL[variant]}
          </div>
          <div className="title">
            <h1>
              Rack {rackNo} of {RACKS_PER_MATCH}
            </h1>
          </div>
        </div>
        <div className="stats">
          <div className="stat">
            <b>{ui.suit === "solids" ? "Solids" : ui.suit === "stripes" ? "Stripes" : "Open"}</b>
            <span>Suit</span>
          </div>
          <div className="stat">
            <b>
              {down}/{size}
            </b>
            <span>Down</span>
          </div>
          <div className="stat">
            <b>{total}</b>
            <span>Points</span>
          </div>
        </div>
      </header>

      <div className="stage">
        <Scene game={game} headString />
        <button className="viewBtn" onClick={() => game.toggleOverhead()}>
          {ui.overhead ? "Cue view" : "Overhead"}
        </button>
        <SpinControl game={game} tip={ui.tip} />
        <FineAim game={game} />
        <PowerBar game={game} enabled={ui.mode === "aim"} />

        {ui.result && (
          <div className="result" role="dialog" aria-label="Rack result">
            {done ? (
              <>
                <h2 className={total >= 500 ? "under" : undefined}>{total} points</h2>
                <p>
                  {RACKS_PER_MATCH} racks, {(total / RACKS_PER_MATCH).toFixed(1)} per rack. Last rack: {ui.result.title.toLowerCase()},{" "}
                  {ui.result.points}.
                </p>
                <div className="row">
                  <ShareButton
                    text={`I scored ${total} in ${VARIANT_LABEL[variant]} (${RACKS_PER_MATCH} racks, ${(total / RACKS_PER_MATCH).toFixed(1)} per rack). Can you beat it?`}
                  />
                  <button className="primary" onClick={() => game.newMatch()}>
                    New match
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className={ui.result.points >= POINTS.BALL_IN_HAND_RUN ? "under" : undefined}>{ui.result.title}</h2>
                <p>{ui.result.detail}</p>
                <div className="row">
                  <button className="primary" onClick={() => game.nextRack()}>
                    Next rack
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="bar">
        <div className="hint" aria-live="polite">
          {ui.hint}
        </div>
        {ui.mode === "place" && (
          <button className="go" onClick={() => game.confirmPlacement()}>
            {ui.phase === "break" ? "Break from here" : "Place ball"}
          </button>
        )}
        {ui.ask === "eight" && (
          <>
            <button onClick={() => game.rebreak()}>Break again</button>
            <button className="go" onClick={() => game.spotEight()}>
              Spot the 8
            </button>
          </>
        )}
        {ui.ask === "suit" && (
          <>
            <button className="go" onClick={() => game.chooseSuit("solids")}>
              Solids ({size - ui.solids} left)
            </button>
            <button className="go" onClick={() => game.chooseSuit("stripes")}>
              Stripes ({size - ui.stripes} left)
            </button>
          </>
        )}
        {ui.mode === "aim" && ui.phase === "run" && <button onClick={() => game.takeBallInHand()}>Ball in hand</button>}
        <button onClick={newMatch}>New match</button>
      </div>

      <div className="card frames" aria-label="Match scorecard">
        <div className="labels">
          <span>Rack</span>
          <span>Result</span>
          <span>Points</span>
        </div>
        {Array.from({ length: RACKS_PER_MATCH }, (_, k) => {
          const r = ui.racks[k];
          return (
            <div key={k} className="cell" aria-current={k === ui.racks.length && !done ? "true" : undefined}>
              <span className="h">{k + 1}</span>
              <span className="p">{r ? SHORT[r.outcome] : ""}</span>
              <span>{r ? r.points : ""}</span>
            </div>
          );
        })}
        <div className="cell total">
          <span className="h">Tot</span>
          <span className="p">{RACKS_PER_MATCH * POINTS.MAX}</span>
          <span>{ui.racks.length ? total : ""}</span>
        </div>
      </div>
    </div>
  );
}

const SHORT = {
  break_and_run: "B&R",
  dry_break_and_run: "Dry",
  ball_in_hand_run: "BIH",
  salvage: "Salv",
  incomplete: "Miss",
} as const;
