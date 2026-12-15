"use client";
import { CameraControls, Edges } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { layoutFloor } from "@/lib/floorplan";
import { plural, STATUS, type Building, type Room, type Status, type Twin } from "@/lib/client";
import { Label, Scene, useReducedMotion } from "./canvas";

const H = 1.5, GAP = 1.25;
export type Flow = { from: string; to: string };
/** Finishes taken from photographs of the college: slate bands on one block, maroon bands and blue glass on another. */
type Finish = { band: string; strip?: string; core: string; porch?: boolean; glass?: boolean };
const PLAIN: Finish = { band: "#3f4a5c", core: "#e4e6e6" };
const FINISH: Record<string, Finish> = { A: { band: "#8d97a6", strip: "#7b3a33", core: "#7fa3cf", glass: true }, M: { ...PLAIN, porch: true }, P: { ...PLAIN, strip: "#7b3a33" } };
const WALL = "#f4f3ee";
type Props = {
  twin: Twin; building?: string | null; floor?: number | null; only?: Status | null; flows?: Flow[]; hero?: boolean;
  /** Draws the blocks as they look, instead of colouring rooms by status. */
  real?: boolean;
  onBuilding?: (id: string) => void; onRoom?: (r: Room) => void;
};

function RoomBlock({ room, pos, size, dim, live, onOver, onClick }: { room: Room; pos: [number, number, number]; size: [number, number, number]; dim: boolean; live: boolean; onOver: (r: Room | null) => void; onClick: () => void }) {
  const [hot, setHot] = useState(false);
  const color = STATUS[room.status].color;
  const [w, h, d] = size;
  return (
    <group position={pos}>
    <mesh castShadow={!dim} onPointerOver={(e) => { if (!live) return; e.stopPropagation(); setHot(true); onOver(room); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { setHot(false); onOver(null); document.body.style.cursor = ""; }} onClick={(e) => { if (e.delta > 5) return; e.stopPropagation(); onClick(); }}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={dim ? 0.04 : hot ? 0.7 : 0.22} transparent={dim} opacity={dim ? 0.12 : 1} roughness={0.5} />
      {hot && <Edges color="#22324a" />}
    </mesh>
    {!dim && <>{/* Window bands, so the blocks read as buildings */}
      <mesh raycast={() => null} position-y={0.06}><boxGeometry args={[w + 0.02, h * 0.44, d + 0.02]} /><meshStandardMaterial color="#27406e" roughness={0.15} metalness={0.4} /></mesh>
      {Array.from({ length: Math.max(1, Math.round(w / 0.85)) }, (_, i, n = Math.max(1, Math.round(w / 0.85))) => <mesh key={i} raycast={() => null} position={[(i / n - 0.5) * w + w / n / 2, 0.06, 0]}><boxGeometry args={[0.09, h * 0.46, d + 0.05]} /><meshStandardMaterial color={color} /></mesh>)}
    </>}
    </group>
  );
}

/** One floor as it looks from outside: white walls with separate windows on every side. */
function Facade({ b, onClick }: { b: Building; onClick: () => void }) {
  const panes = useMemo(() => {
    const out: { at: [number, number, number]; size: [number, number, number] }[] = [];
    const along = (len: number) => { const n = Math.floor(len / 1.45); return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * (len / n)); };
    for (const s of [-1, 1]) {
      for (const x of along(b.width - 1.4)) out.push({ at: [x, 0.86, (s * b.depth) / 2], size: [0.78, 0.52, 0.06] });
      for (const z of along(b.depth - 1.4)) out.push({ at: [(s * b.width) / 2, 0.86, z], size: [0.06, 0.52, 0.78] });
    }
    return out;
  }, [b.width, b.depth]);
  return (
    <>
      <mesh position-y={0.85} castShadow receiveShadow onClick={(e) => { if (e.delta > 5) return; e.stopPropagation(); onClick(); }} onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}><boxGeometry args={[b.width, 1.3, b.depth]} /><meshStandardMaterial color={WALL} /></mesh>
      {panes.map((p, i) => <mesh key={i} raycast={() => null} position={p.at}><boxGeometry args={p.size} /><meshStandardMaterial color="#2b3a52" roughness={0.2} metalness={0.3} /></mesh>)}
    </>
  );
}

function BuildingModel({ b, rooms, selected, faded, floor, only, hero, real, onBuilding, onRoom }: { b: Building; rooms: Room[]; selected: boolean; faded: boolean } & Pick<Props, "floor" | "only" | "hero" | "real" | "onBuilding" | "onRoom">) {
  const floors = useRef<(THREE.Group | null)[]>([]);
  const [hover, setHover] = useState<Room | null>(null);
  const still = useReducedMotion();
  useFrame((_, dt) => floors.current.forEach((g, i) => {
    if (!g) return;
    const y = i * (H + (selected ? GAP : 0));
    g.position.y = still ? y : THREE.MathUtils.damp(g.position.y, y, 5, Math.min(dt, 0.05));
  }));
  const look = FINISH[b.code] ?? PLAIN, top = b.number_of_floors - 1, see = { transparent: true, opacity: faded ? 0.3 : 1 };
  const issues = rooms.filter((r) => r.status === "shortage" || r.status === "maintenance").length;
  return (
    <group position={[b.pos_x, 0, b.pos_z]}>
      <mesh position={[0, 0.06, 0]} receiveShadow><boxGeometry args={[b.width + 1.4, 0.12, b.depth + 1.4]} /><meshStandardMaterial color={selected ? "#d8a53c" : "#cfcabf"} /></mesh>
      {Array.from({ length: b.number_of_floors }, (_, i) => {
        const { slots } = layoutFloor(rooms.filter((r) => r.floor === i + 1));
        const floorDim = selected && floor != null && floor !== i + 1;
        return (
          <group key={i} ref={(g) => { floors.current[i] = g; }} position={[0, i * H, 0]}>
            <mesh position={[0, 0.2, 0]} castShadow receiveShadow onClick={(e) => { if (e.delta > 5) return; e.stopPropagation(); onBuilding?.(b.id); }}
              onPointerOver={(e) => { if (hero) return; e.stopPropagation(); document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
              <boxGeometry args={[b.width + 0.35, 0.2, b.depth + 0.35]} /><meshStandardMaterial color={look.band} {...see} />{selected && <Edges color="#22324a" />}
            </mesh>
            <mesh position={[-b.width / 2 + b.width * 0.045, 0.82, 0]}><boxGeometry args={[b.width * 0.07, 1.08, b.depth * 0.5]} /><meshStandardMaterial color={look.core} {...see} /></mesh>
            {real && look.strip && <mesh position={[0, 1.3, 0]}><boxGeometry args={[b.width + 0.08, 0.2, b.depth + 0.08]} /><meshStandardMaterial color={look.strip} /></mesh>}
            {look.glass && !faded && [-1, 1].flatMap((x) => [-1, 1].map((z) => <mesh key={`${x}${z}`} position={[x * (b.width / 2 - 0.12), 0.82, z * (b.depth / 2 - 0.12)]} castShadow><boxGeometry args={[0.6, 1.3, 0.6]} /><meshStandardMaterial color="#7fa3cf" roughness={0.25} metalness={0.25} /></mesh>))}
            {look.porch && i === 0 && !faded && <group position={[0, 0, b.depth / 2 + 1.1]}>{[-2.4, -0.8, 0.8, 2.4].map((x) => <mesh key={x} position={[x, 0.7, 0.75]} castShadow><boxGeometry args={[0.26, 1.2, 0.26]} /><meshStandardMaterial color={WALL} /></mesh>)}<mesh position={[0, 1.42, 0]} castShadow><boxGeometry args={[6, 0.34, 2.3]} /><meshStandardMaterial color={look.band} /></mesh></group>}
            {real && i === top && <mesh position={[0, 1.46, 0]} castShadow><boxGeometry args={[b.width + 0.9, 0.26, b.depth + 0.9]} /><meshStandardMaterial color={look.band} /></mesh>}
            {real ? <Facade b={b} onClick={() => onBuilding?.(b.id)} /> : slots.map((s) => (
              <RoomBlock key={s.room.id} room={s.room} live={!hero} dim={faded || floorDim || (!!only && s.room.status !== only)} onOver={setHover} onClick={() => (selected || hero ? onRoom?.(s.room) : onBuilding?.(b.id))}
                pos={[(s.x + s.w / 2 - 0.5) * b.width, 0.8, (s.y + s.h / 2 - 0.5) * b.depth]} size={[s.w * b.width - 0.28, 1.04, s.h * b.depth - 0.22]} />))}
            {selected && <Label position={[-b.width / 2 - 0.8, 0.8, b.depth / 2]} center zIndexRange={[8, 0]}><span className="pointer-events-none rounded-md bg-base/85 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-soft">Floor {i + 1}</span></Label>}
          </group>
        );
      })}
      {!selected && !hero && (
        <Label position={[0, b.number_of_floors * H + 1.6, 0]} center zIndexRange={[8, 0]}>
          <div className="pointer-events-none flex flex-col items-center rounded-ctl border border-line bg-base/90 px-3 py-1.5 text-center whitespace-nowrap" style={{ opacity: faded ? 0.5 : 1 }}>
            <span className="text-[13px] font-semibold">{b.name}</span><span className="text-[11px] text-mute">{real ? plural(b.number_of_floors, "floor") : issues ? `${plural(issues, "room")} need attention` : "All rooms in order"}</span>
          </div>
        </Label>
      )}
      {hover && !hero && (
        <Label position={[0, b.number_of_floors * (H + (selected ? GAP : 0)) + 1, 0]} center zIndexRange={[9, 0]}>
          <div className="pointer-events-none flex items-center gap-2 rounded-ctl border border-line bg-raised px-3 py-2 text-[13px] whitespace-nowrap shadow-xl"><i className="size-2 rounded-full" style={{ background: STATUS[hover.status].color }} /><b className="font-semibold">{hover.name}</b><span className="text-mute">{STATUS[hover.status].label}</span></div>
        </Label>
      )}
    </group>
  );
}

/** A travelling light from a room with spare items to a room that needs them. */
function FlowLine({ a, b, i }: { a: THREE.Vector3; b: THREE.Vector3; i: number }) {
  const dot = useRef<THREE.Mesh>(null);
  const still = useReducedMotion();
  const [curve, tube] = useMemo(() => {
    const mid = a.clone().lerp(b, 0.5);
    mid.y += 3 + a.distanceTo(b) * 0.28;
    const c = new THREE.QuadraticBezierCurve3(a, mid, b);
    return [c, new THREE.TubeGeometry(c, 40, 0.045, 6)] as const;
  }, [a, b]);
  useFrame(({ clock }) => { if (dot.current) curve.getPoint(still ? 0.5 : (clock.elapsedTime * 0.3 + i * 0.23) % 1, dot.current.position); });
  return <><mesh geometry={tube}><meshBasicMaterial color="#6b46c1" transparent opacity={0.75} /></mesh><mesh ref={dot}><sphereGeometry args={[0.2, 14, 14]} /><meshBasicMaterial color="#4b2aa0" /></mesh></>;
}

function Palm({ at: [x, z], s }: { at: [number, number]; s: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position-y={1.5} castShadow><cylinderGeometry args={[0.07, 0.13, 3, 7]} /><meshStandardMaterial color="#9a8a74" /></mesh>
      {Array.from({ length: 8 }, (_, i) => <group key={i} position-y={3} rotation-y={(i / 8) * Math.PI * 2}><mesh position={[0.62, i % 2 ? 0.04 : -0.14, 0]} rotation-z={i % 2 ? -0.3 : -0.65} castShadow><coneGeometry args={[0.17, 1.5, 4]} /><meshStandardMaterial color={i % 2 ? "#4f8f4a" : "#3f7a41"} flatShading /></mesh></group>)}
    </group>
  );
}
const PALMS: [number, number][] = [[-17, -2.6], [-13, -2.6], [-9, -2.6], [-5, -2.6], [5.5, -2.6], [9, -2.6], [12.5, -2.6], [16, -2.6], [-2, 17], [17.5, 15]];
function Grounds({ buildings }: { buildings: Building[] }) {
  const clear = useMemo(() => (x: number, z: number, gap: number) => buildings.every((b) => Math.abs(x - b.pos_x) > b.width / 2 + gap || Math.abs(z - b.pos_z) > b.depth / 2 + gap), [buildings]);
  const trees = useMemo(() => {
    const out: [number, number, number][] = [];
    for (let i = 0; i < 130 && out.length < 52; i++) {
      const a = i * 2.399, r = 6 + 2.7 * Math.sqrt(i), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const paved = Math.abs(x) < 21 && z > -5 && z < 4.5, parking = x > -2 && x < 20 && z > 12 && z < 20;
      if (r < 32 && !paved && !parking && clear(x, z, 2)) out.push([x, z, 0.7 + ((i * 7) % 5) * 0.14]);
    }
    return out;
  }, [clear]);
  const flat = (x: number, z: number, w: number, d: number, color: string, y: number) => <mesh rotation-x={-Math.PI / 2} position={[x, y, z]} receiveShadow><planeGeometry args={[w, d]} /><meshStandardMaterial color={color} /></mesh>;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[36, 80]} /><meshStandardMaterial color="#a9c78e" /></mesh>
      {/* The paved court between the blocks, and the red earth in front of the entrance */}
      {flat(0, 0, 41, 7, "#c9c4ba", 0.02)}{flat(9, 16, 20, 6.5, "#bf7a52", 0.02)}{flat(-5, 18, 3.4, 30, "#c9c4ba", 0.015)}
      {Array.from({ length: 20 }, (_, i) => <mesh key={i} rotation-x={-Math.PI / 2} position={[-19.5 + i * 2.05, 0.03, 0]}><planeGeometry args={[0.05, 7]} /><meshBasicMaterial color="#b4aea2" /></mesh>)}
      {PALMS.filter(([x, z]) => clear(x, z, 0.8)).map((at, i) => <Palm key={i} at={at} s={1 + (i % 3) * 0.12} />)}
      {trees.map(([x, z, s], i) => <group key={i} position={[x, 0, z]} scale={s}><mesh position-y={0.4}><cylinderGeometry args={[0.1, 0.14, 0.8, 6]} /><meshStandardMaterial color="#6d4f38" /></mesh><mesh position-y={1.35} castShadow><icosahedronGeometry args={[0.9, 1]} /><meshStandardMaterial color={["#4f8446", "#5f9450", "#41753f"][i % 3]} flatShading /></mesh></group>)}
    </>
  );
}

function Rig({ target, hero, real }: { target?: Building; hero?: boolean; real?: boolean }) {
  const ref = useRef<CameraControls>(null);
  const still = useReducedMotion();
  const aspect = useThree((s) => s.size.width / s.size.height);
  // Narrow views need more distance to fit the same campus.
  const fit = Math.round(Math.max(1, 1.45 / aspect) * 10) / 10;
  const placed = useRef(false);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const glide = !still && placed.current; // The first view appears in place; later moves glide.
    placed.current = true;
    if (target) {
      const top = target.number_of_floors * (H + GAP), far = Math.max(target.width, target.depth, top) * 1.05 * fit + 5;
      c.setLookAt(target.pos_x + far * 0.55, top / 2 + far * 0.55, target.pos_z + far * 0.95, target.pos_x, top / 2 - 0.6, target.pos_z, glide);
    } else if (real) c.setLookAt(-17 * fit, 13 * fit, 36 * fit, 0.5, 1.5, 1, glide);
    else c.setLookAt((hero ? 24 : 13) * fit, (hero ? 19 : 27) * fit, (hero ? 30 : 38) * fit, hero ? 0 : -1, hero ? 1 : 2.5, 1, glide && !hero);
  }, [target?.id, hero, real, still, fit]);
  useFrame((_, dt) => { if (hero && !still) ref.current?.rotate(dt * 0.06, 0, false); });
  // In the hero the page must still scroll over the canvas, so every gesture is off.
  const N = 0 as const;
  return <CameraControls ref={ref} minDistance={8} maxDistance={110} maxPolarAngle={1.45} smoothTime={0.35} enabled={!hero} {...(hero ? { mouseButtons: { left: N, middle: N, right: N, wheel: N }, touches: { one: N, two: N, three: N } } : {})} />;
}

export default function CampusScene({ twin, building, floor, only, flows = [], hero, real, onBuilding, onRoom }: Props) {
  const selected = twin.buildings.find((b) => b.id === building);
  const lines = useMemo(() => {
    const at = (id: string) => {
      const r = twin.rooms.find((x) => x.id === id), b = r && twin.buildings.find((x) => x.id === r.building_id);
      if (!r || !b) return null;
      const s = layoutFloor(twin.rooms.filter((x) => x.building_id === b.id && x.floor === r.floor)).slots.find((x) => x.room.id === id)!;
      return new THREE.Vector3(b.pos_x + (s.x + s.w / 2 - 0.5) * b.width, (r.floor - 1) * H + 1.3, b.pos_z + (s.y + s.h / 2 - 0.5) * b.depth);
    };
    return flows.map((f) => [at(f.from), at(f.to)] as const).filter((p): p is readonly [THREE.Vector3, THREE.Vector3] => !!p[0] && !!p[1]);
  }, [twin, flows]);
  return (
    <Scene shadows quiet={hero} label={real ? "Three-dimensional model of the campus: three white blocks around a paved court with palms." : "Three-dimensional model of the campus. Each block is a room, coloured by its resource status."} camera={{ fov: 36, position: [17, 23, 31], far: 200 }}>
      <color attach="background" args={["#dbe9f6"]} />
      <fog attach="fog" args={["#dbe9f6", 75, 170]} />
      <ambientLight intensity={1.25} color="#ffffff" />
      <directionalLight position={[14, 26, 12]} intensity={1.9} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-26} shadow-camera-right={26} shadow-camera-top={26} shadow-camera-bottom={-26} />
      <Grounds buildings={twin.buildings} />
      {twin.buildings.map((b) => <BuildingModel key={b.id} b={b} rooms={twin.rooms.filter((r) => r.building_id === b.id)} selected={b.id === building} faded={!!selected && b.id !== building} {...{ floor, only, hero, real, onBuilding, onRoom }} />)}
      {!selected && lines.map(([a, b], i) => <FlowLine key={i} a={a} b={b} i={i} />)}
      <Rig target={selected} hero={hero} real={real} />
    </Scene>
  );
}
