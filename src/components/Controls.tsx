"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { TableGame as Game } from "@/game/table-game";

function capture(e: PointerEvent<HTMLElement>) {
  e.preventDefault();
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // Capture is a nicety.
  }
}

/** Cue ball face: put the chalk mark where the tip should hit. */
export function SpinControl({ game, tip }: { game: Game; tip: { a: number; b: number } }) {
  const active = useRef<number | null>(null);
  const set = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    game.setTip((e.clientX - r.left - r.width / 2) / (r.width / 2), -(e.clientY - r.top - r.height / 2) / (r.height / 2));
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId === active.current) active.current = null;
  };
  return (
    <div className="float spinWrap">
      <div className="lbl">Spin</div>
      <div
        className="spin"
        role="img"
        aria-label="Where the tip hits the cue ball. Up is follow, down is draw, left and right are English. Double-click to centre."
        onPointerDown={(e) => {
          capture(e);
          active.current = e.pointerId;
          set(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerId === active.current) set(e);
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={() => game.setTip(0, 0)}
      >
        <i style={{ transform: `translate(${tip.a * 46}px, ${-tip.b * 46}px)` }} />
      </div>
    </div>
  );
}

/** Drag sideways to turn the aim slowly. */
export function FineAim({ game }: { game: Game }) {
  const drag = useRef<{ id: number; x: number } | null>(null);
  const [shift, setShift] = useState(0);
  const end = (e: PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  return (
    <div className="float fineWrap">
      <div className="lbl">Fine aim</div>
      <div
        className="fine"
        aria-label="Fine aim. Drag sideways."
        style={{ backgroundPosition: `${shift}px 0, 0 0` }}
        onPointerDown={(e) => {
          capture(e);
          drag.current = { id: e.pointerId, x: e.clientX };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x;
          d.x = e.clientX;
          game.turnAim(-dx * 0.0005);
          setShift((s) => (s + dx) % 10);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      />
    </div>
  );
}

const TRAVEL = 154;

/** Pull down like drawing the cue back, release to shoot. */
export function PowerBar({ game, enabled }: { game: Game; enabled: boolean }) {
  const drag = useRef<{ id: number; y: number } | null>(null);
  const [pull, setPullState] = useState(0);
  const setPull = (p: number) => {
    game.pull = p;
    setPullState(p);
  };
  return (
    <div className="float powerWrap">
      <div className="lbl">Power</div>
      <div
        className="power"
        aria-label="Power. Pull down and release to shoot."
        onPointerDown={(e) => {
          if (!enabled) return;
          capture(e);
          drag.current = { id: e.pointerId, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d && d.id === e.pointerId) setPull(Math.max(0, Math.min(1, (e.clientY - d.y) / TRAVEL)));
        }}
        onPointerUp={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          drag.current = null;
          const p = pull;
          setPull(0);
          if (p > 0.04) game.shoot(p);
        }}
        onPointerCancel={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          drag.current = null;
          setPull(0);
        }}
      >
        <div className="fill" style={{ height: pull > 0 ? pull * TRAVEL + 18 : 0 }} />
        <div className="knob" style={{ transform: `translateY(${pull * TRAVEL}px)` }} />
      </div>
    </div>
  );
}
