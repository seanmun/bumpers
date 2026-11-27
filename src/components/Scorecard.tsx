"use client";

import { useEffect, useRef } from "react";
import type { Course } from "@/game/course";
import { markClass } from "@/game/scoring";

interface Props {
  course: Course;
  scores: (number | null)[];
  current: number;
  onPick: (hole: number) => void;
}

/** Paper scorecard across all 18 holes: a circle for under par, a square for over. */
export function Scorecard({ course, scores, current, onPick }: Props) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = card.current;
    const cur = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (el && cur) el.scrollLeft = Math.max(0, cur.offsetLeft - el.clientWidth / 2 + 20);
  }, [current]);

  const played = scores.filter((s) => s != null);
  const total = played.reduce((sum, s) => sum + s, 0);

  return (
    <div className="card" ref={card} aria-label="Scorecard">
      <div className="labels">
        <span>Hole</span>
        <span>Par</span>
        <span>Score</span>
      </div>
      {course.holes.map((h, k) => {
        const sc = scores[k];
        return (
          <button
            key={h.number}
            className="cell"
            aria-current={k === current ? "true" : undefined}
            aria-label={`Hole ${h.number}, par ${h.par}${sc != null ? `, scored ${sc}` : ""}`}
            onClick={() => onPick(k)}
          >
            <span className="h">{h.number}</span>
            <span className="p">{h.par}</span>
            <span>{sc != null && <i className={`mark ${markClass(sc - h.par)}`}>{sc}</i>}</span>
          </button>
        );
      })}
      <div className="cell total">
        <span className="h">Tot</span>
        <span className="p">{course.par}</span>
        <span>{played.length ? total : ""}</span>
      </div>
    </div>
  );
}
