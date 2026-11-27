"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { TableGame } from "@/game/table-game";
import { L, R, W } from "@/game/table";
import { COLORS, wx, wz } from "./theme";

const UP = new THREE.Vector3(0, 1, 0);
/** Cue stick elevation above the cloth, radians. */
const ELEVATION = 0.11;

function layStrip(o: THREE.Mesh, x1: number, y1: number, x2: number, y2: number, width: number) {
  const dx = x2 - x1;
  const dz = y2 - y1;
  o.position.set(wx((x1 + x2) / 2), 0.08, wz((y1 + y2) / 2));
  o.scale.set(Math.max(Math.hypot(dx, dz), 0.01), 1, width);
  o.rotation.y = -Math.atan2(dz, dx);
}

/** Aim line, ghost ball, object ball direction, cue stick, and the ball-in-hand ring. */
export function AimGuides({ game }: { game: TableGame }) {
  const aimStrip = useRef<THREE.Mesh>(null!);
  const objStrip = useRef<THREE.Mesh>(null!);
  const ghost = useRef<THREE.Mesh>(null!);
  const placeRing = useRef<THREE.Mesh>(null!);
  const stick = useRef<THREE.Group>(null!);

  const geo = useMemo(() => {
    const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
    return {
      strip: flat(new THREE.PlaneGeometry(1, 1)),
      ghost: flat(new THREE.RingGeometry(R - 0.4, R, 32)),
      place: flat(new THREE.RingGeometry(R + 1.5, R + 2.1, 32)),
    };
  }, []);
  const axis = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const { cue, balls, theta } = game;
    const { mode, tip } = game.ui;
    const show = mode === "aim" && cue.on;
    aimStrip.current.visible = ghost.current.visible = stick.current.visible = show;
    objStrip.current.visible = false;
    placeRing.current.visible = mode === "place" && cue.on;
    if (placeRing.current.visible) placeRing.current.position.set(wx(cue.x), 0.1, wz(cue.y));
    if (!show) return;

    // First thing the cue ball meets along the shot line: an object ball or a cushion.
    const ux = Math.cos(theta);
    const uy = Math.sin(theta);
    let t = Infinity;
    let hit: (typeof balls)[number] | null = null;
    for (const b of balls) {
      if (b.cue || !b.on) continue;
      const cx = b.x - cue.x;
      const cy = b.y - cue.y;
      const proj = cx * ux + cy * uy;
      if (proj <= 0) continue;
      const disc = proj * proj - (cx * cx + cy * cy - 4 * R * R);
      if (disc < 0) continue;
      const tt = proj - Math.sqrt(disc);
      if (tt < t) {
        t = tt;
        hit = b;
      }
    }
    let wall = Infinity;
    if (ux > 0) wall = Math.min(wall, (W - R - cue.x) / ux);
    if (ux < 0) wall = Math.min(wall, (R - cue.x) / ux);
    if (uy > 0) wall = Math.min(wall, (L - R - cue.y) / uy);
    if (uy < 0) wall = Math.min(wall, (R - cue.y) / uy);
    if (wall < t) {
      t = wall;
      hit = null;
    }
    t = Math.max(t, 0);
    const gx = cue.x + ux * t;
    const gy = cue.y + uy * t;
    layStrip(aimStrip.current, cue.x, cue.y, gx, gy, 0.45);
    ghost.current.position.set(wx(gx), 0.09, wz(gy));
    if (hit) {
      const hx = hit.x - gx;
      const hy = hit.y - gy;
      const hl = Math.hypot(hx, hy) || 1;
      objStrip.current.visible = true;
      layStrip(objStrip.current, hit.x, hit.y, hit.x + (hx / hl) * 20, hit.y + (hy / hl) * 20, 0.6);
    }

    // The stick lines up with the chosen tip position and draws back with the power bar.
    const depth = Math.sqrt(Math.max(0, 1 - tip.a * tip.a - tip.b * tip.b));
    axis.set(ux * Math.cos(ELEVATION), -Math.sin(ELEVATION), uy * Math.cos(ELEVATION));
    stick.current.quaternion.setFromUnitVectors(UP, axis);
    const back = R * depth + 0.7 + game.pull * 26;
    stick.current.position.set(
      wx(cue.x) + tip.a * R * -uy - axis.x * back,
      R + tip.b * R - axis.y * back,
      wz(cue.y) + tip.a * R * ux - axis.z * back,
    );
  });

  return (
    <group>
      <mesh ref={aimStrip} geometry={geo.strip}>
        <meshBasicMaterial color={0xffffff} transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <mesh ref={objStrip} geometry={geo.strip}>
        <meshBasicMaterial color={COLORS.chalk} transparent opacity={0.95} depthWrite={false} />
      </mesh>
      <mesh ref={ghost} geometry={geo.ghost}>
        <meshBasicMaterial color={0xffffff} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={placeRing} geometry={geo.place}>
        <meshBasicMaterial color={COLORS.chalk} />
      </mesh>
      {/* Cue stick: tip at the group origin, butt trailing along -Y. */}
      <group ref={stick}>
        <mesh position-y={-38.8}>
          <cylinderGeometry args={[0.28, 0.5, 76, 12]} />
          <meshStandardMaterial color="#d9b77a" roughness={0.5} />
        </mesh>
        <mesh position-y={-96.8}>
          <cylinderGeometry args={[0.5, 0.64, 40, 12]} />
          <meshStandardMaterial color={COLORS.body} roughness={0.5} />
        </mesh>
        <mesh position-y={-0.4}>
          <cylinderGeometry args={[0.27, 0.28, 0.8, 12]} />
          <meshStandardMaterial color={COLORS.chalk} roughness={0.9} />
        </mesh>
      </group>
    </group>
  );
}
