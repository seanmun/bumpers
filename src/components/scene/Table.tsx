"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Hazards } from "@/game/hazards";
import { L, POCKETS, RAIL, W } from "@/game/table";
import { COLORS, wx, wz } from "./theme";

const CUSHION_H = 2.9;
const CUSHION_T = 2.6;
const RAIL_W = RAIL - CUSHION_T;
const RAIL_H = 3.3;
const TEX_SCALE = 5.12;

/** Paint the cloth with the course on it, the way the projector would show it. */
function paintFelt(g: CanvasRenderingContext2D, hazards: Hazards | undefined, headString: boolean) {
  g.setTransform(TEX_SCALE, 0, 0, TEX_SCALE, 0, 0);
  g.fillStyle = COLORS.felt;
  g.fillRect(0, 0, W, L);
  g.strokeStyle = "rgba(255,255,255,.09)";
  g.lineWidth = 0.3;
  g.beginPath();
  for (let q = 1; q < 4; q++) {
    g.moveTo(q * 25, 0);
    g.lineTo(q * 25, L);
  }
  for (let q = 1; q < 8; q++) {
    g.moveTo(0, q * 25);
    g.lineTo(W, q * 25);
  }
  g.stroke();
  if (headString) {
    g.strokeStyle = "rgba(255,255,255,.4)";
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(0, L / 4);
    g.lineTo(W, L / 4);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,.5)";
    g.beginPath();
    g.arc(W / 2, (L * 3) / 4, 0.8, 0, Math.PI * 2);
    g.fill();
  }
  if (!hazards) return;
  for (const z of hazards.water) {
    g.beginPath();
    g.ellipse(z.x, z.y, z.rx, z.ry, z.rot, 0, Math.PI * 2);
    g.globalAlpha = 0.88;
    g.fillStyle = COLORS.water;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = "rgba(255,255,255,.55)";
    g.lineWidth = 0.45;
    g.stroke();
  }
  const sp = POCKETS[hazards.sand];
  g.globalAlpha = 0.92;
  g.fillStyle = COLORS.sand;
  g.beginPath();
  g.arc(sp.artX, sp.artY, 12, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
}

function Box({ size, at, color, rough }: { size: [number, number, number]; at: [number, number, number]; color: string; rough: number }) {
  return (
    <mesh position={at} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} />
    </mesh>
  );
}

export function Table({ hazards, headString = false }: { hazards?: Hazards; headString?: boolean }) {
  const gl = useThree((s) => s.gl);

  const felt = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = W * TEX_SCALE;
    canvas.height = L * TEX_SCALE;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { ctx: canvas.getContext("2d")!, texture };
  }, []);

  useEffect(() => {
    felt.texture.anisotropy = gl.capabilities.getMaxAnisotropy();
  }, [felt, gl]);

  useEffect(() => {
    paintFelt(felt.ctx, hazards, headString);
    felt.texture.needsUpdate = true;
  }, [felt, hazards, headString]);

  useEffect(() => () => felt.texture.dispose(), [felt]);

  const sand = hazards ? POCKETS[hazards.sand] : null;
  const railX = 50 + CUSHION_T + RAIL_W / 2;
  const railZ = 100 + CUSHION_T + RAIL_W / 2;
  const cushion = { color: COLORS.feltDeep, rough: 0.95 };
  const wood = { color: COLORS.rail, rough: 0.55 };
  const dark = { color: COLORS.body, rough: 0.7 };

  const diamonds: [number, number][] = [];
  for (let q = 1; q < 4; q++) diamonds.push([q * 25 - 50, -railZ], [q * 25 - 50, railZ]);
  for (let q = 1; q < 8; q++) if (q !== 4) diamonds.push([-railX, q * 25 - 100], [railX, q * 25 - 100]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[W, L]} />
        <meshStandardMaterial map={felt.texture} roughness={0.95} />
      </mesh>

      {/* Cushions: two per long side, split at the side pockets, and one per end. */}
      {[-50 - CUSHION_T / 2, 50 + CUSHION_T / 2].flatMap((x) =>
        [-49.5, 49.5].map((z) => <Box key={`${x},${z}`} size={[CUSHION_T, CUSHION_H, 87]} at={[x, CUSHION_H / 2, z]} {...cushion} />),
      )}
      {[-1, 1].map((s) => (
        <Box key={s} size={[86, CUSHION_H, CUSHION_T]} at={[0, CUSHION_H / 2, s * (100 + CUSHION_T / 2)]} {...cushion} />
      ))}

      {/* Wooden rails, body and legs. */}
      {[-1, 1].map((s) => (
        <Box key={`x${s}`} size={[RAIL_W, RAIL_H, L + RAIL * 2]} at={[s * railX, RAIL_H / 2, 0]} {...wood} />
      ))}
      {[-1, 1].map((s) => (
        <Box key={`z${s}`} size={[W + CUSHION_T * 2, RAIL_H, RAIL_W]} at={[0, RAIL_H / 2, s * railZ]} {...wood} />
      ))}
      <Box size={[W + RAIL * 2 - 2, 13, L + RAIL * 2 - 2]} at={[0, -6.6, 0]} {...dark} />
      {[-44, 44].flatMap((x) => [-92, 92].map((z) => <Box key={`${x},${z}`} size={[10, 48, 10]} at={[x, -37, z]} {...dark} />))}
      <mesh rotation-x={-Math.PI / 2} position-y={-61}>
        <circleGeometry args={[900, 48]} />
        <meshStandardMaterial color={COLORS.floor} roughness={1} />
      </mesh>

      {POCKETS.map((p, i) => (
        <mesh key={i} position={[wx(p.artX), RAIL_H / 2 + 0.03, wz(p.artY)]}>
          <cylinderGeometry args={[p.artR + 0.3, p.artR + 0.3, RAIL_H + 0.12, 28]} />
          <meshBasicMaterial color={0x050a08} />
        </mesh>
      ))}
      {sand && (
        <mesh rotation-x={Math.PI / 2} position={[wx(sand.artX), RAIL_H + 0.15, wz(sand.artY)]}>
          <torusGeometry args={[5.4, 0.5, 8, 36]} />
          <meshBasicMaterial color={COLORS.sand} />
        </mesh>
      )}

      {diamonds.map(([x, z]) => (
        <mesh key={`${x},${z}`} rotation-x={-Math.PI / 2} position={[x, RAIL_H + 0.03, z]}>
          <circleGeometry args={[0.75, 12]} />
          <meshBasicMaterial color={COLORS.card} />
        </mesh>
      ))}
    </group>
  );
}
