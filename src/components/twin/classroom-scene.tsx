"use client";
import { CameraControls } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import { Minus, Plus, RotateCcw, Square } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Line, Room } from "@/lib/client";
import { Label, Scene, useReducedMotion } from "./canvas";

/* Furniture: each model is a list of boxes [width, height, depth, x, y, z, colour], merged into one geometry. */
type Part = [number, number, number, number, number, number, string];
const legs = (w: number, d: number, h: number, c: string): Part[] => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [0.05, h, 0.05, (x * w) / 2, h / 2, (z * d) / 2, c]);
const STEEL = "#8290b8", WOOD = "#c79a6b", DARK = "#27304d";
const MODELS: Record<string, Part[]> = {
  chair: [[0.44, 0.05, 0.44, 0, 0.46, 0, "#3f68b3"], [0.44, 0.46, 0.05, 0, 0.74, 0.2, "#3f68b3"], ...legs(0.36, 0.36, 0.45, STEEL)],
  desk: [[0.95, 0.05, 0.52, 0, 0.74, 0, WOOD], [0.85, 0.22, 0.03, 0, 0.58, -0.2, "#a47d54"], ...legs(0.85, 0.42, 0.72, STEEL)],
  bench: [[1.7, 0.06, 0.36, 0, 0.45, 0, "#b98554"], [0.06, 0.42, 0.32, -0.7, 0.21, 0, STEEL], [0.06, 0.42, 0.32, 0.7, 0.21, 0, STEEL]],
  table: [[1.8, 0.07, 0.8, 0, 0.76, 0, "#8d6442"], [1.7, 0.5, 0.04, 0, 0.5, -0.34, "#74513a"], ...legs(1.6, 0.64, 0.74, DARK)],
  workbench: [[2.6, 0.08, 0.95, 0, 0.88, 0, "#d5dcf0"], [2.4, 0.7, 0.7, 0, 0.45, 0, "#5d6c9c"]],
  bookshelf: [[1.5, 2, 0.06, 0, 1, 0.17, "#7b573a"], ...[0.05, 0.55, 1.05, 1.55, 2].map((y): Part => [1.5, 0.05, 0.4, 0, y, 0, "#8d6442"]), [0.05, 2, 0.4, -0.74, 1, 0, "#8d6442"], [0.05, 2, 0.4, 0.74, 1, 0, "#8d6442"],
    ...["#4f7dff", "#c9506b", "#e0b04a", "#4aa98a", "#8b6ce0", "#d07b4a", "#5f90d8", "#b04f86"].map((c, i): Part => [0.62, 0.34, 0.24, i % 2 ? 0.36 : -0.36, 0.26 + Math.floor(i / 2) * 0.5, -0.02, c])],
  whiteboard: [[3, 1.3, 0.05, 0, 0, 0, "#f6f8ff"], [3.1, 0.06, 0.07, 0, 0.67, 0, STEEL], [3.1, 0.06, 0.12, 0, -0.67, 0.03, STEEL]],
  blackboard: [[3, 1.3, 0.05, 0, 0, 0, "#22443c"], [3.1, 0.07, 0.07, 0, 0.67, 0, WOOD], [3.1, 0.07, 0.12, 0, -0.67, 0.03, WOOD]],
  projector: [[0.5, 0.18, 0.4, 0, 0, 0, "#eef1fb"], [0.14, 0.12, 0.06, 0.1, 0, -0.22, "#4f7dff"], [0.05, 0.45, 0.05, 0, 0.3, 0, STEEL]],
  computer: [[0.58, 0.36, 0.04, 0, 0.34, -0.1, "#1b2444"], [0.52, 0.3, 0.02, 0, 0.34, -0.075, "#6fa0ff"], [0.06, 0.16, 0.06, 0, 0.1, -0.1, STEEL], [0.26, 0.02, 0.18, 0, 0.02, -0.1, STEEL], [0.5, 0.02, 0.16, 0, 0.02, 0.14, "#39456f"]],
  speaker: [[0.3, 0.55, 0.26, 0, 0, 0, "#303a60"], [0.18, 0.18, 0.03, 0, -0.1, 0.14, "#9aa8d4"], [0.1, 0.1, 0.03, 0, 0.14, 0.14, "#9aa8d4"]],
  microscope: [[0.2, 0.04, 0.26, 0, 0.02, 0, DARK], [0.06, 0.34, 0.06, 0, 0.2, 0.09, "#eef1fb"], [0.09, 0.2, 0.09, 0, 0.32, -0.02, "#eef1fb"], [0.16, 0.02, 0.14, 0, 0.14, -0.02, STEEL]],
  fan: [[0.05, 0.4, 0.05, 0, 0.2, 0, STEEL], [0.26, 0.1, 0.26, 0, 0, 0, "#dfe5f7"], [1.5, 0.02, 0.16, 0, -0.02, 0, "#b7c2e2"], [0.16, 0.02, 1.5, 0, -0.02, 0, "#b7c2e2"]],
  light: [[1.2, 0.05, 0.22, 0, 0, 0, "#fff6d8"], [1.26, 0.04, 0.28, 0, 0.04, 0, STEEL]],
  generic: [[0.6, 0.6, 0.6, 0, 0.3, 0, "#7d8ec4"]],
};
const HEIGHT: Record<string, number> = { chair: 1, desk: 0.8, bench: 0.5, table: 0.8, workbench: 0.95, bookshelf: 2.1, whiteboard: 0.7, blackboard: 0.7, projector: 0.55, computer: 0.6, speaker: 0.3, microscope: 0.45, fan: 0.4, light: 0.1, generic: 0.7 };
const cache = new Map<string, THREE.BufferGeometry>();
function geometry(model: string) {
  const key = MODELS[model] ? model : "generic";
  if (!cache.has(key))
    cache.set(key, mergeGeometries(MODELS[key].map(([w, h, d, x, y, z, hex]) => {
      const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
      const c = new THREE.Color(hex), n = g.attributes.position.count;
      g.setAttribute("color", new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
      return g;
    })));
  return cache.get(key)!;
}

export type UnitState = "working" | "surplus" | "damaged" | "maintenance" | "unavailable" | "missing";
export const UNIT: Record<UnitState, { label: string; color: string }> = {
  working: { label: "In use", color: "#ffffff" }, surplus: { label: "Surplus", color: "#dba11c" }, damaged: { label: "Damaged", color: "#d8434f" },
  maintenance: { label: "Under maintenance", color: "#df7425" }, unavailable: { label: "Unavailable", color: "#8a93a8" }, missing: { label: "Missing", color: "#d8434f" },
};
type Spot = { x: number; y: number; z: number; r?: number };
type Group = { line: Line; state: UnitState; spots: Spot[] };
const SHOW_MAX = 160, WALL = 3.2;

/** Turns inventory numbers into furniture. Every object drawn stands for one unit in the database. */
function arrange(room: Room) {
  const by = (m: string) => room.inventory.find((l) => l.model === m);
  const seatsOf = (m: string) => { const l = by(m); return l ? Math.max(l.required, Math.min(l.working, l.required || l.working)) : 0; };
  const desks = seatsOf("desk"), chairs = seatsOf("chair"), work = seatsOf("workbench"), benches = seatsOf("bench");
  const unit = desks ? { n: desks, w: 1.45, d: 1.75 } : work ? { n: work, w: 3.5, d: 2.6 } : chairs ? { n: chairs, w: 0.72, d: 1.05 } : { n: Math.max(benches, 1), w: 2.2, d: 1.15 };
  const cols = Math.max(work && !desks ? 2 : 4, Math.ceil(Math.sqrt((unit.n * unit.d * 1.15) / unit.w)));
  const rows = Math.ceil(unit.n / cols);
  const sideBenches = benches > 0 && (desks > 0 || work > 0);
  const W = Math.max(8, cols * unit.w + (sideBenches ? 4 : 2.4)), D = Math.max(8, rows * unit.d + 6.2);
  const front = -D / 2, back = D / 2;
  const cell = (i: number): Spot => ({ x: ((i % cols) - (cols - 1) / 2) * unit.w, y: 0, z: front + 3.6 + Math.floor(i / cols) * unit.d });
  const spread = (i: number, n: number, span: number) => ((i + 0.5) / n - 0.5) * span;
  const ceiling = (i: number, n: number, y: number, off: number): Spot => {
    const c = Math.max(1, Math.ceil(Math.sqrt((n * W) / D))), r = Math.ceil(n / c);
    return { x: spread(i % c, c, W - 1) + off, y, z: spread(Math.floor(i / c), r, D - 1) + off };
  };
  const surface = (i: number): Spot => {
    if (desks) { const c = cell(i % Math.max(desks, 1)); return { ...c, y: 0.77 }; }
    if (work) { const c = cell(i % work); return { x: c.x + (Math.floor(i / work) - 1) * 0.8, y: 0.92, z: c.z }; }
    return { x: spread(i, 10, W - 2), y: 0, z: back - 0.6 };
  };
  const seat = (m: string, i: number, n: number): Spot => {
    switch (m) {
      case "desk": return cell(i);
      case "chair": {
        if (desks) { const c = cell(i % desks), side = Math.floor(i / desks); return side ? { x: c.x, y: 0, z: c.z - 0.55, r: Math.PI } : { ...c, z: c.z + 0.55 }; }
        if (work) { const c = cell(Math.floor(i / 3) % work); return { x: c.x + ((i % 3) - 1) * 0.8, y: 0, z: c.z + 0.85 }; }
        return cell(i);
      }
      case "workbench": return cell(i);
      case "bench": {
        if (!sideBenches) return cell(i);
        const left = i % 2 === 0, k = Math.floor(i / 2), per = Math.ceil(n / 2);
        return { x: (left ? -1 : 1) * (W / 2 - 0.45), y: 0, z: front + 2.6 + (k * (D - 4.6)) / Math.max(per, 1), r: Math.PI / 2 };
      }
      case "table": return { x: -W / 2 + 2.2 + i * 2.2, y: 0, z: front + 1.7 };
      case "whiteboard": case "blackboard": {
        const boards = (by("whiteboard")?.quantity ?? 0) + (by("blackboard")?.quantity ?? 0), k = m === "blackboard" ? (by("whiteboard")?.quantity ?? 0) + i : i;
        return { x: (k - (Math.max(boards, 1) - 1) / 2) * 3.3, y: 1.75, z: front + 0.12 };
      }
      case "projector": return { x: spread(i, n, W * 0.6), y: WALL - 0.55, z: front + 3 };
      case "speaker": return { x: (i % 2 ? 1 : -1) * (W / 2 - 0.5 - Math.floor(i / 2) * 0.5), y: 2.6, z: front + 0.25 };
      case "fan": return ceiling(i, n, WALL - 0.4, 0);
      case "light": return ceiling(i, n, WALL, 0.7);
      case "computer": return surface(i);
      case "microscope": return work ? { ...cell(i % work), y: 0.92 } : surface(i);
      case "bookshelf": { const half = Math.ceil(n / 2); return { x: i < half ? -W / 2 + 0.35 : W / 2 - 0.35, y: 0, z: front + 2.2 + ((i % half) * (D - 3.6)) / half, r: i < half ? Math.PI / 2 : -Math.PI / 2 }; }
      default: return { x: spread(i, Math.max(n, 6), W - 2), y: 0, z: back - 0.7 };
    }
  };
  let over = 0;
  const overflow = (m: string): Spot => {
    if (["fan", "light", "projector", "speaker", "whiteboard", "blackboard"].includes(m)) { const i = over++; return { x: spread(i % 8, 8, W - 1.5), y: m.endsWith("board") ? 0.75 : 0.5, z: back - 0.45 }; }
    const wide = { bench: 1.9, workbench: 2.8, desk: 1.1, table: 2, bookshelf: 1.7 }[m] ?? 0.65;
    const per = Math.max(1, Math.floor((W - 1) / wide)), i = over++;
    return { x: -W / 2 + 0.5 + wide * ((i % per) + 0.5), y: 0, z: back - 0.45 - Math.floor(i / per) * 0.75 };
  };
  const groups: Group[] = [];
  for (const line of room.inventory) {
    const inPlace = Math.min(line.working, line.required), missing = Math.max(0, line.required - line.working);
    const n = inPlace + missing;
    const add = (state: UnitState, count: number, at: (i: number) => Spot) => { if (count > 0) groups.push({ line, state, spots: Array.from({ length: Math.min(count, SHOW_MAX) }, (_, i) => at(i)) }); };
    add("working", inPlace, (i) => seat(line.model, i, n));
    add("missing", missing, (i) => seat(line.model, inPlace + i, n));
    over = Math.ceil(over / 8) * 8;
    add("surplus", line.working - inPlace, () => overflow(line.model));
    add("damaged", line.damaged, () => overflow(line.model));
    add("maintenance", line.maintenance, () => overflow(line.model));
    add("unavailable", line.unavailable, () => overflow(line.model));
  }
  return { W, D, groups };
}

const tmp = new THREE.Object3D();
function Units({ group, lit, dim, onPick, onHover }: { group: Group; lit: boolean; dim: boolean; onPick: (i: number) => void; onHover: (i: number | null) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { state, spots, line } = group, ghost = state === "missing";
  useLayoutEffect(() => {
    const m = ref.current!;
    const tint = new THREE.Color(ghost ? "#ffffff" : UNIT[state].color);
    spots.forEach((s, i) => {
      tmp.position.set(s.x, s.y, s.z);
      tmp.rotation.set(0, s.r ?? 0, state === "damaged" && s.y === 0 ? 0.16 : 0);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
      m.setColorAt(i, tint);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [spots, state, ghost]);
  return (
    <instancedMesh ref={ref} args={[geometry(line.model), undefined, spots.length]} castShadow={!ghost} receiveShadow={!ghost}
      onClick={(e: ThreeEvent<MouseEvent>) => { if (e.delta > 5) return; e.stopPropagation(); onPick(e.instanceId ?? 0); }}
      onPointerMove={(e) => { e.stopPropagation(); document.body.style.cursor = "pointer"; onHover(e.instanceId ?? 0); }} onPointerOut={() => { document.body.style.cursor = ""; onHover(null); }}>
      {ghost ? <meshBasicMaterial key="ghost" color="#d8434f" transparent opacity={dim ? 0.1 : lit ? 0.6 : 0.32} depthWrite={false} />
        : <meshStandardMaterial key="solid" vertexColors roughness={0.65} emissive={lit ? "#e3a01b" : state === "working" ? "#000" : UNIT[state].color} emissiveIntensity={lit ? 0.45 : 0.18} transparent={dim} opacity={dim ? 0.22 : 1} />}
    </instancedMesh>
  );
}

type Pick = { line: string; state: UnitState; i: number };
export default function ClassroomScene({ room, selected, onSelect }: { room: Room; selected: string | null; onSelect: (lineId: string | null, state?: UnitState) => void }) {
  const controls = useRef<CameraControls>(null);
  const still = useReducedMotion();
  const [ceiling, setCeiling] = useState(true);
  const [pick, setPick] = useState<Pick | null>(null);
  const [hover, setHover] = useState<Pick | null>(null);
  const { W, D, groups } = useMemo(() => arrange(room), [room]);
  const shown = groups.filter((g) => ceiling || !["fan", "light"].includes(g.line.model));
  const home = (animate: boolean) => { const far = Math.max(W, D) * 0.95 + 2; void controls.current?.setLookAt(far * 0.5, far * 0.72, far * 0.95, 0, 0.5, 0.3, animate); };
  const top = () => void controls.current?.setLookAt(0, Math.max(W, D) * 1.45, 0.01, 0, 0, 0, !still);
  useEffect(() => { const t = setTimeout(() => home(false), 50); return () => clearTimeout(t); }, [room.id, W, D]);
  useEffect(() => { if (!selected || (pick && pick.line !== selected)) setPick(null); }, [selected]);
  const mark = hover ?? pick;
  const g = mark && shown.find((x) => x.line.id === mark.line && x.state === mark.state);
  const spot = g?.spots[mark!.i];
  const tool = "grid size-9 place-items-center rounded-lg text-soft hover:bg-raised hover:text-ink";
  return (
    <div className="relative h-full">
      <Scene shadows frameloop="demand" camera={{ fov: 38, position: [8, 10, 14] }} onPointerMissed={() => { setPick(null); onSelect(null); }} label={`Three-dimensional view of ${room.name} with its furniture and equipment.`}>
        <color attach="background" args={["#e3ecf7"]} />
        <ambientLight intensity={1.5} color="#ffffff" />
        <directionalLight position={[W * 0.6, 12, D * 0.5]} intensity={2.1} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-W} shadow-camera-right={W} shadow-camera-top={D} shadow-camera-bottom={-D} shadow-bias={-0.0005} />
        <mesh position={[0, -0.06, 0]} receiveShadow><boxGeometry args={[W, 0.12, D]} /><meshStandardMaterial color="#d9c6a5" /></mesh>
        <gridHelper args={[Math.max(W, D) * 2.4, 40, "#cbd6e6", "#d5dfed"]} position-y={-0.13} />
        <mesh position={[0, WALL / 2, -D / 2 - 0.06]} receiveShadow><boxGeometry args={[W, WALL, 0.12]} /><meshStandardMaterial color="#d8d0bf" /></mesh>
        <mesh position={[-W / 2 - 0.06, WALL / 2, 0]} receiveShadow><boxGeometry args={[0.12, WALL, D]} /><meshStandardMaterial color="#cec5b2" /></mesh>
        {Array.from({ length: Math.max(2, Math.floor(D / 4)) }, (_, i, n = Math.max(2, Math.floor(D / 4))) => <mesh key={i} position={[-W / 2 + 0.01, 1.8, ((i + 0.5) / n - 0.5) * D]}><boxGeometry args={[0.04, 1.2, 2]} /><meshBasicMaterial color="#b5dcff" /></mesh>)}
        {shown.map((x) => (
          <Units key={`${x.line.id}-${x.state}-${x.spots.length}`} group={x} lit={selected === x.line.id} dim={!!selected && selected !== x.line.id} onHover={(i) => setHover(i === null ? null : { line: x.line.id, state: x.state, i })}
            onPick={(i) => { setPick({ line: x.line.id, state: x.state, i }); onSelect(x.line.id, x.state); }} />))}
        {g && spot && (
          <Label position={[spot.x, spot.y + (HEIGHT[g.line.model] ?? 0.7) + 0.3, spot.z]} center zIndexRange={[8, 0]}>
            <div className="pointer-events-none flex items-center gap-2 rounded-ctl border border-line bg-raised px-2.5 py-1.5 text-xs whitespace-nowrap shadow-xl"><i className="size-2 rounded-full" style={{ background: g.state === "working" ? "#2e9e68" : UNIT[g.state].color }} /><b className="font-semibold">{g.line.name}</b><span className="text-soft">{UNIT[g.state].label}</span></div>
          </Label>)}
        <CameraControls ref={controls} minDistance={3} maxDistance={60} maxPolarAngle={1.5} smoothTime={0.25} />
      </Scene>
      <div className="absolute top-3 right-3 flex flex-col rounded-ctl border border-line bg-panel/95 p-1">
        <button type="button" className={tool} aria-label="Zoom in" title="Zoom in" onClick={() => void controls.current?.dolly(3, !still)}><Plus className="size-4" /></button>
        <button type="button" className={tool} aria-label="Zoom out" title="Zoom out" onClick={() => void controls.current?.dolly(-3, !still)}><Minus className="size-4" /></button>
        <button type="button" className={tool} aria-label="View from above" title="View from above" onClick={top}><Square className="size-4" /></button>
        <button type="button" className={tool} aria-label="Reset view" title="Reset view" onClick={() => home(!still)}><RotateCcw className="size-4" /></button>
      </div>
      <button type="button" aria-pressed={ceiling} onClick={() => setCeiling(!ceiling)} className="absolute top-3 left-3 rounded-ctl border border-line bg-panel/95 px-3 py-1.5 text-[13px] text-soft hover:text-ink">{ceiling ? "Hide" : "Show"} ceiling items</button>
      <p className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-base/80 px-2 py-1 text-xs text-mute">Drag to turn, scroll or pinch to zoom, right-drag or two fingers to pan</p>
    </div>
  );
}
