"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Game } from "@/game/game";
import { R } from "@/game/table";
import { COLORS, wx, wz } from "./theme";

const MAX_BALLS = 5;
const SINK_TIME = 0.25;

/** Object balls carry their number. The cue ball carries red dots so its spin is visible. */
function ballTexture(color: string, n: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 128);
  if (n) {
    for (const u of [64, 192]) {
      g.fillStyle = COLORS.cueBall;
      g.beginPath();
      g.arc(u, 64, 17, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#16221c";
      g.font = "bold 24px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), u, 66);
    }
  } else {
    g.fillStyle = "#c23b2e";
    for (const u of [0, 64, 128, 192, 256]) {
      g.beginPath();
      g.arc(u, 64, 6, 0, Math.PI * 2);
      g.fill();
    }
    g.fillRect(0, 0, 256, 6);
    g.fillRect(0, 122, 256, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function Balls({ game }: { game: Game }) {
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const seen = useRef(-1);
  const textures = useMemo(
    () => Array.from({ length: MAX_BALLS }, (_, i) => ballTexture(i === 0 ? COLORS.cueBall : COLORS.balls[i - 1], i)),
    [],
  );
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);

  const scratch = useMemo(() => ({ axis: new THREE.Vector3(), dq: new THREE.Quaternion(), e: new THREE.Euler() }), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const { axis, dq, e } = scratch;
    const fresh = seen.current !== game.layout;
    seen.current = game.layout;
    const rolling = game.ui.mode === "rolling";

    meshes.current.forEach((m, k) => {
      if (!m) return;
      const b = game.balls[k];
      if (!b) {
        m.visible = false;
        return;
      }
      if (fresh) m.quaternion.setFromEuler(e.set(-Math.PI / 2 + 0.5, k * 1.3, 0));
      const sink = game.sinks.get(b.id);
      if (b.on) {
        m.visible = true;
        m.scale.setScalar(1);
        m.position.set(wx(b.x), R, wz(b.y));
        if (rolling) {
          // Turn the ball by its actual spin: rolling spin about a level axis, side spin about the vertical.
          const ax = -b.sy / R;
          const ay = b.wz;
          const az = b.sx / R;
          const w = Math.hypot(ax, ay, az);
          if (w > 1e-4) {
            axis.set(ax / w, ay / w, az / w);
            m.quaternion.premultiply(dq.setFromAxisAngle(axis, w * dt));
          }
        }
      } else if (sink) {
        sink.t += dt;
        const f = sink.t / SINK_TIME;
        if (f >= 1) {
          m.visible = false;
          game.sinks.delete(b.id);
        } else {
          m.visible = true;
          m.position.set(wx(sink.x + (sink.px - sink.x) * f), R - f * 5, wz(sink.y + (sink.py - sink.y) * f));
          m.scale.setScalar(1 - 0.35 * f);
        }
      } else {
        m.visible = false;
      }
    });
  });

  return (
    <group>
      {textures.map((map, i) => (
        <mesh
          key={i}
          ref={(m) => {
            meshes.current[i] = m;
          }}
          castShadow
          visible={false}
        >
          <sphereGeometry args={[R, 32, 20]} />
          <meshStandardMaterial map={map} roughness={0.22} metalness={0.05} />
        </mesh>
      ))}
    </group>
  );
}
