"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import type { Hazards } from "@/game/hazards";
import type { TableGame } from "@/game/table-game";
import { AimGuides } from "./AimGuides";
import { Balls } from "./Balls";
import { CameraRig } from "./CameraRig";
import { Table } from "./Table";
import { COLORS } from "./theme";

/** Runs the simulation before anything else reads ball positions this frame. */
function GameLoop({ game }: { game: TableGame }) {
  useFrame((_, dt) => game.tick(Math.min(0.05, dt)), -1);
  return null;
}

interface Props {
  game: TableGame;
  /** Golf course markings to paint on the cloth. */
  hazards?: Hazards;
  /** Paint the head string and foot spot. */
  headString?: boolean;
}

export function Scene({ game, hazards, headString }: Props) {
  return (
    <Canvas
      className="cv"
      shadows
      flat
      dpr={[1, 2]}
      camera={{ fov: 46, near: 1, far: 2000 }}
      aria-label="3D pool table. Drag to walk around the cue ball and aim."
    >
      <color attach="background" args={[COLORS.hall]} />
      <hemisphereLight args={[0xffffff, 0x1a2a22, 1.3]} />
      <spotLight
        position={[0, 170, 0]}
        color={0xfff4dc}
        intensity={2.5}
        angle={0.95}
        penumbra={0.7}
        decay={0}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={60}
        shadow-camera-far={260}
        shadow-bias={-0.0006}
      />
      <GameLoop game={game} />
      <Table hazards={hazards} headString={headString} />
      <Balls game={game} looks={game.looks} />
      <AimGuides game={game} />
      <CameraRig game={game} />
    </Canvas>
  );
}
