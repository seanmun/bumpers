"use client";

import dynamic from "next/dynamic";
import type { Variant } from "@/game/runout-scoring";

// The games need WebGL and local storage, so they only ever render in the browser.
const PoolGolf = dynamic(() => import("./PoolGolf"), { ssr: false });
const RunOut = dynamic(() => import("./RunOut"), { ssr: false });

export function GolfLoader() {
  return <PoolGolf />;
}

export function RunOutLoader({ variant }: { variant: Variant }) {
  return <RunOut variant={variant} />;
}
