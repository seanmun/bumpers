"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { TableGame } from "@/game/table-game";
import { R } from "@/game/table";
import { wx, wz } from "./theme";

const MIN_DIST = 32;
const MAX_DIST = 340;
const clampDist = (d: number) => Math.max(MIN_DIST, Math.min(MAX_DIST, d));

/**
 * The camera walks around the cue ball, and the direction it faces is the
 * shot line. While balls roll it backs up and rises to show the whole table,
 * then eases back behind the cue ball.
 *
 * Pointer: one finger walks around and changes height, two fingers zoom, and
 * in ball-in-hand a drag that starts on the cue ball moves it.
 */
export function CameraRig({ game }: { game: TableGame }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const view = useRef({ wide: 0, tx: 50, ty: 100, lastX: 50, lastY: 100, layout: -1 });

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const v = view.current;
    const { cue, cam, theta } = game;
    if (v.layout !== game.layout) {
      v.layout = game.layout;
      v.tx = v.lastX = cue.x;
      v.ty = v.lastY = cue.y;
    }
    if (cue.on) {
      v.lastX = cue.x;
      v.lastY = cue.y;
    }
    const rolling = game.ui.mode === "rolling";
    v.wide += ((rolling ? 1 : 0) - v.wide) * (1 - Math.exp(-dt * 4));
    const centre = game.ui.overhead || rolling;
    const k = 1 - Math.exp(-dt * (rolling ? 4 : 6));
    v.tx += ((centre ? 50 : v.lastX) - v.tx) * k;
    v.ty += ((centre ? 100 : v.lastY) - v.ty) * k;

    // Distance at which the whole table fits the narrower of the two view angles.
    const vHalf = (camera.fov / 2) * (Math.PI / 180);
    const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
    const fitDist = Math.min(520, 108 / Math.sin(Math.min(vHalf, hHalf)));
    const phi = cam.phi + (Math.max(cam.phi, 1.0) - cam.phi) * v.wide;
    const dist = cam.dist + (Math.max(cam.dist, fitDist) - cam.dist) * v.wide;
    const lead = 0.16 * (1 - v.wide);
    const ux = Math.cos(theta);
    const uy = Math.sin(theta);
    const flat = dist * Math.cos(phi);
    camera.position.set(wx(v.tx) - ux * flat, R + dist * Math.sin(phi), wz(v.ty) - uy * flat);
    camera.lookAt(wx(v.tx) + ux * flat * lead, R, wz(v.ty) + uy * flat * lead);
  });

  useEffect(() => {
    const el = gl.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch: { spread: number; dist: number } | null = null;
    let grab: { id: number; ox: number; oy: number } | null = null;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    /** Where a screen point lands on the plane through the ball centres, in table units. */
    const tablePoint = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const o = ray.ray.origin;
      const d = ray.ray.direction;
      const t = (R - o.y) / d.y;
      if (!(t > 0)) return null;
      return { x: o.x + d.x * t + 50, y: o.z + d.z * t + 100 };
    };
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const down = (e: PointerEvent) => {
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Capture is a nicety.
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        pinch = { spread: spread(), dist: game.cam.dist };
        grab = null;
      } else if (pointers.size === 1 && game.ui.mode === "place") {
        const p = tablePoint(e);
        if (p && Math.hypot(p.x - game.cue.x, p.y - game.cue.y) < 9) {
          grab = { id: e.pointerId, ox: game.cue.x - p.x, oy: game.cue.y - p.y };
        }
      }
    };
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 2 && pinch) {
        game.cam.dist = clampDist((pinch.dist * pinch.spread) / Math.max(20, spread()));
      } else if (grab && grab.id === e.pointerId) {
        const tp = tablePoint(e);
        if (tp) game.moveCue(tp.x + grab.ox, tp.y + grab.oy);
      } else if (pointers.size === 1) {
        game.turnAim(-dx * 0.0042);
        game.cam.phi = Math.max(0.1, Math.min(1.45, game.cam.phi + dy * 0.004));
      }
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (grab && grab.id === e.pointerId) grab = null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      game.cam.dist = clampDist(game.cam.dist * Math.exp(e.deltaY * 0.001));
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [gl, camera, game]);

  return null;
}
