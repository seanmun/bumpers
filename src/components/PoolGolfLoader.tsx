"use client";

import dynamic from "next/dynamic";

// The game needs WebGL and local storage, so it only ever renders in the browser.
const PoolGolf = dynamic(() => import("./PoolGolf"), { ssr: false });

export function PoolGolfLoader() {
  return <PoolGolf />;
}
