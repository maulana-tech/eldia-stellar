"use client";

import { useEffect, useRef } from "react";
import { LAND } from "./geo-globe-land";

/**
 * A dotted globe of the land with payments flying between places: each one a dotted arc that rises
 * higher the farther it goes, a bright head riding it, and the land around the destination lighting
 * up in a ring when it lands. Drag to turn it; it coasts, settles, and turns slowly on its own.
 *
 * Our own engine, in the spirit of a geo-globe component that relied on helper modules we did not
 * have: one canvas, the land from `geo-globe-land.ts`, nothing fetched. The routes are illustrative
 * (where a card might be sent), not traffic anyone measured.
 */

export type GlobePlace = { id: string; label: string; lat: number; lon: number };
export type GlobeRoute = { from: string; to: string };

type Props = {
  places: GlobePlace[];
  routes: GlobeRoute[];
  /** Accessible name of the whole picture. */
  label: string;
  className?: string;
};

const DEG = Math.PI / 180;
const TILT = 18 * DEG;
const SPIN = 5 * DEG; // radians per second when idle
const ACCENT: [number, number, number] = [43, 120, 184]; // the landing's sky blue
const HOT: [number, number, number] = [140, 202, 247];
const INK: [number, number, number] = [24, 22, 27];
const SEGMENTS = 64;
const RIPPLE_S = 1.1;

type Arc = {
  from: GlobePlace;
  to: GlobePlace;
  samples: Float32Array; // xyz per sample, lifted
  duration: number;
  age: number;
  landed: boolean;
};
type Ripple = { v: [number, number, number]; age: number };

function vec(lat: number, lon: number): [number, number, number] {
  const c = Math.cos(lat * DEG);
  return [c * Math.sin(lon * DEG), Math.sin(lat * DEG), c * Math.cos(lon * DEG)];
}

/** A great-circle arc from a to b, lifted off the surface in proportion to its length. */
function arcSamples(a: GlobePlace, b: GlobePlace) {
  const p = vec(a.lat, a.lon);
  const q = vec(b.lat, b.lon);
  const dot = Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]));
  const omega = Math.acos(dot);
  const lift = 0.08 + 0.32 * (omega / Math.PI);
  const out = new Float32Array((SEGMENTS + 1) * 3);
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    const s = Math.sin(omega) || 1;
    const k1 = Math.sin((1 - t) * omega) / s;
    const k2 = Math.sin(t * omega) / s;
    const h = 1 + lift * Math.sin(Math.PI * t);
    out[i * 3] = (k1 * p[0] + k2 * q[0]) * h;
    out[i * 3 + 1] = (k1 * p[1] + k2 * q[1]) * h;
    out[i * 3 + 2] = (k1 * p[2] + k2 * q[2]) * h;
  }
  return { samples: out, duration: 1.1 + 1.2 * (omega / Math.PI) };
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const rgba = (c: [number, number, number], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  a.map((v, i) => Math.round(v + (b[i] - v) * t)) as [number, number, number];

export function GeoGlobe({ places, routes, label, className }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !canvas || !ctx) return;
    const byId = new Map(places.map((p) => [p.id, p]));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Land as unit vectors, computed once.
    const n = LAND.length / 2;
    const land = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = vec(LAND[i * 2] / 10, LAND[i * 2 + 1] / 10);
      land.set(v, i * 3);
    }

    let W = 1;
    let H = 1;
    let dpr = 1;
    let lon = -105 * DEG; // Asia and the Pacific facing, where the page's own example lives
    let vel = 0;
    let dragging = false;
    let lastX = 0;
    let lastT = 0;
    let idleAt = 0;
    let raf = 0;
    let prev = 0;
    let visible = true;
    let nextRoute = 0;
    let nextAt = 0.4;
    let clock = 0;
    const arcs: Arc[] = [];
    const ripples: Ripple[] = [];

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      kick();
    };

    // Rotation: spin about the vertical axis by lon, then tilt toward the viewer.
    const project = (x: number, y: number, z: number, out: number[]) => {
      const cl = Math.cos(lon);
      const sl = Math.sin(lon);
      const x1 = x * cl + z * sl;
      const z1 = -x * sl + z * cl;
      const ct = Math.cos(TILT);
      const st = Math.sin(TILT);
      const y2 = y * ct - z1 * st;
      const z2 = y * st + z1 * ct;
      out[0] = x1;
      out[1] = y2;
      out[2] = z2;
    };

    const launch = () => {
      if (!routes.length) return;
      const r = routes[nextRoute++ % routes.length];
      const from = byId.get(r.from);
      const to = byId.get(r.to);
      if (!from || !to) return;
      const { samples, duration } = arcSamples(from, to);
      arcs.push({ from, to, samples, duration, age: 0, landed: false });
    };

    const p = [0, 0, 0];
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const R = Math.min(W, H / 1.3) * 0.47;
      const cx = W / 2;
      const cy = H / 2;

      // Atmosphere and disc.
      const glow = ctx.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * 1.12);
      glow.addColorStop(0, rgba(ACCENT, 0.16));
      glow.addColorStop(1, rgba(ACCENT, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
      ctx.fill();
      const disc = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      disc.addColorStop(0, "#ffffff");
      disc.addColorStop(1, "#e9f2fa");
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // Land: front dots only, brighter toward the centre; lit where a payment just landed.
      for (let i = 0; i < n; i++) {
        const x = land[i * 3];
        const y = land[i * 3 + 1];
        const z = land[i * 3 + 2];
        project(x, y, z, p);
        if (p[2] < 0.05) continue;
        let lit = 0;
        for (const r of ripples) {
          const d = Math.acos(Math.min(1, x * r.v[0] + y * r.v[1] + z * r.v[2]));
          const front = (r.age / RIPPLE_S) * 0.32;
          const band = 1 - Math.abs(d - front) / 0.05;
          if (band > lit) lit = band * (1 - r.age / RIPPLE_S);
        }
        const a = 0.18 + 0.6 * p[2] ** 0.7;
        ctx.fillStyle =
          lit > 0.02 ? rgba(mix(ACCENT, HOT, lit), Math.min(1, a + lit)) : rgba(INK, a * 0.55);
        const s = lit > 0.02 ? 1.9 : 1.35;
        ctx.fillRect(cx + p[0] * R - s / 2, cy - p[1] * R - s / 2, s, s);
      }

      // Rim.
      ctx.strokeStyle = rgba(INK, 0.08);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R - 0.5, 0, Math.PI * 2);
      ctx.stroke();

      // Arcs: dots between the erasing tail and the drawing head; hidden behind the disc.
      for (const arc of arcs) {
        const head = ease(Math.min(1, arc.age / arc.duration));
        const tail = ease(Math.max(0, Math.min(1, (arc.age - arc.duration - 0.4) / arc.duration)));
        const last = Math.floor(head * SEGMENTS);
        for (let i = Math.floor(tail * SEGMENTS); i <= last; i++) {
          const x = arc.samples[i * 3];
          const y = arc.samples[i * 3 + 1];
          const z = arc.samples[i * 3 + 2];
          project(x, y, z, p);
          const r2 = p[0] * p[0] + p[1] * p[1];
          if (p[2] < 0 && r2 < 1) continue;
          const near = Math.max(0, 1 - (last - i) / 10);
          ctx.fillStyle = rgba(mix(ACCENT, HOT, near), 0.55 + 0.45 * near);
          const s = 1.6 + near * 1.2;
          ctx.fillRect(cx + p[0] * R - s / 2, cy - p[1] * R - s / 2, s, s);
        }
      }

      // Places: a small dot and its name, front side only.
      ctx.font = "500 11px Geist, ui-sans-serif, system-ui, sans-serif";
      ctx.textBaseline = "middle";
      for (const place of places) {
        const v = vec(place.lat, place.lon);
        project(v[0], v[1], v[2], p);
        if (p[2] < 0.15) continue;
        const fade = Math.min(1, (p[2] - 0.15) / 0.2);
        const x = cx + p[0] * R;
        const y = cy - p[1] * R;
        ctx.fillStyle = rgba(ACCENT, fade);
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba(INK, 0.7 * fade);
        ctx.fillText(place.label, x + 7, y);
      }
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60;
      prev = now;
      clock += dt;
      if (!dragging) {
        if (Math.abs(vel) > 0.001) {
          lon += vel * dt;
          vel *= 0.94;
        } else if (!reduced && now - idleAt > 2500) {
          lon += SPIN * dt;
        }
      }
      if (!reduced && clock >= nextAt) {
        launch();
        nextAt = clock + 0.9;
      }
      for (const arc of arcs) {
        arc.age += dt;
        if (!arc.landed && arc.age >= arc.duration) {
          arc.landed = true;
          ripples.push({ v: vec(arc.to.lat, arc.to.lon), age: 0 });
        }
      }
      for (let i = arcs.length - 1; i >= 0; i--) {
        if (arcs[i].age > arcs[i].duration * 2 + 0.4) arcs.splice(i, 1);
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age > RIPPLE_S) ripples.splice(i, 1);
      }
      draw();
      if (visible && !reduced) raf = requestAnimationFrame(frame);
      else prev = 0;
    };

    function kick() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    if (reduced) {
      // A still picture: two routes drawn whole.
      for (let i = 0; i < Math.min(3, routes.length); i++) {
        launch();
        const a = arcs[arcs.length - 1];
        if (a) a.age = a.duration;
      }
    }

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastT = e.timeStamp;
      vel = 0;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const R = Math.min(W, H / 1.3) * 0.47;
      const d = (e.clientX - lastX) / R;
      lon += d;
      const dts = Math.max(1, e.timeStamp - lastT) / 1000;
      vel = vel * 0.5 + (d / dts) * 0.5;
      lastX = e.clientX;
      lastT = e.timeStamp;
      kick();
    };
    const onUp = () => {
      dragging = false;
      idleAt = performance.now();
      canvas.style.cursor = "grab";
      kick();
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    const ro = new ResizeObserver(resize);
    ro.observe(root);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) kick();
    });
    io.observe(root);
    resize();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
  }, [places, routes]);

  return (
    <div ref={rootRef} className={`relative ${className ?? ""}`} role="img" aria-label={label}>
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas is not focusable; the wrapper carries the name */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-x-0 -top-[15%] block h-[130%] w-full cursor-grab touch-pan-y"
      />
    </div>
  );
}
