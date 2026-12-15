"use client";
import { Crosshair } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Button, Card, Input, LinkButton, Load, NumberInput, PageHeader, Skeleton, toast, useAction } from "@/components/ui";
import { api, useMe, useTwin, type Building, type Me } from "@/lib/client";
const GeofenceMap = dynamic(() => import("@/components/geofence-map"), { ssr: false, loading: () => <Skeleton className="h-80 rounded-none" /> });

function Fence({ s }: { s: Me["settings"] }) {
  const [f, set] = useState({ latitude: s.latitude, longitude: s.longitude, radius_m: s.radius_m });
  const { run, busy, error } = useAction();
  const here = () => navigator.geolocation?.getCurrentPosition((p) => set({ ...f, latitude: +p.coords.latitude.toFixed(6), longitude: +p.coords.longitude.toFixed(6) }), () => toast("Your location could not be read. Check the browser's site settings.", true), { enableHighAccuracy: true, timeout: 15000 });
  return (
    <Card title="Attendance boundary" pad={false}>
      <GeofenceMap lat={f.latitude} lng={f.longitude} radius={f.radius_m} onMove={(latitude, longitude) => set((x) => ({ ...x, latitude, longitude }))} />
      <form className="space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); void run(() => api("/settings", { method: "PATCH", body: f }), "Boundary saved."); }}>
        <p className="text-sm text-mute">Click the map to move the centre. Students outside the circle cannot check in automatically.{s.demo_mode && " Demo mode ignores real positions, so this takes effect once demo mode is off."}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><NumberInput label="Latitude" step="any" required min={-85} max={85} value={f.latitude} onValue={(latitude) => set({ ...f, latitude })} /><NumberInput label="Longitude" step="any" required min={-180} max={180} value={f.longitude} onValue={(longitude) => set({ ...f, longitude })} /><NumberInput label="Radius (metres)" required min={25} max={10000} value={f.radius_m} onValue={(radius_m) => set({ ...f, radius_m })} /></div>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" variant="primary" busy={busy}>Save boundary</Button><Button icon={Crosshair} onClick={here}>Use my location</Button></div>
      </form>
    </Card>
  );
}
const R = 34;
function Layout({ buildings }: { buildings: Building[] }) {
  const svg = useRef<SVGSVGElement>(null);
  const [moved, setMoved] = useState<Record<string, { pos_x: number; pos_z: number }>>({});
  const drag = useRef<{ id: string; dx: number; dz: number } | null>(null);
  const { run, busy, error } = useAction();
  const at = (b: Building) => moved[b.id] ?? { pos_x: b.pos_x, pos_z: b.pos_z };
  const point = (e: React.PointerEvent) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [p.x, p.y]; };
  const place = (b: Building, x: number, z: number) => { const lim = (v: number, half: number) => Math.round(Math.max(-R + half, Math.min(R - half, v)) * 2) / 2; setMoved((m) => ({ ...m, [b.id]: { pos_x: lim(x, b.width / 2), pos_z: lim(z, b.depth / 2) } })); };
  const hits = (a: Building) => buildings.some((b) => b.id !== a.id && Math.abs(at(a).pos_x - at(b).pos_x) < (a.width + b.width) / 2 + 1 && Math.abs(at(a).pos_z - at(b).pos_z) < (a.depth + b.depth) / 2 + 1);
  const clash = buildings.some(hits);
  return (
    <Card title="Building layout">
      <p className="mb-4 text-sm text-mute">Drag a building, or focus it and use the arrow keys. The 3D campus and the walking distances used for transfers follow this layout.</p>
      <svg ref={svg} viewBox={`${-R} ${-R} ${R * 2} ${R * 2}`} className="w-full touch-none rounded-ctl bg-base" onPointerMove={(e) => { const d = drag.current; if (!d) return; const [x, z] = point(e), b = buildings.find((q) => q.id === d.id)!; place(b, x - d.dx, z - d.dz); }} onPointerUp={() => (drag.current = null)}>
        {Array.from({ length: 16 }, (_, i) => <g key={i} stroke="#e1e6ef" strokeWidth="0.1"><line x1={-R} x2={R} y1={-R + i * 4.5} y2={-R + i * 4.5} /><line y1={-R} y2={R} x1={-R + i * 4.5} x2={-R + i * 4.5} /></g>)}
        <circle r="2.4" fill="none" stroke="#b4573d" strokeWidth="0.35" />
        {buildings.map((b) => { const p = at(b), bad = hits(b); return (
          <g key={b.id} role="button" tabIndex={0} aria-label={`Move ${b.name}`} transform={`translate(${p.pos_x} ${p.pos_z})`} className="cursor-grab active:cursor-grabbing" onPointerDown={(e) => { const [x, z] = point(e); drag.current = { id: b.id, dx: x - p.pos_x, dz: z - p.pos_z }; e.currentTarget.setPointerCapture(e.pointerId); }}
            onKeyDown={(e) => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (s) { e.preventDefault(); place(b, p.pos_x + s[0], p.pos_z + s[1]); } }}>
            <rect x={-b.width / 2} y={-b.depth / 2} width={b.width} height={b.depth} rx="0.8" fill={bad ? "#d8434f33" : "#1f57a822"} stroke={bad ? "#d8434f" : "#22324a"} strokeWidth="0.25" /><text textAnchor="middle" y="0.5" fontSize="1.6" className="fill-ink font-medium">{b.name}</text></g>); })}
      </svg>
      {clash && <p className="mt-3 text-sm text-bad">Buildings overlap or are too close. Move them apart to save.</p>}{error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
      <div className="mt-4 flex gap-2"><Button variant="primary" busy={busy} disabled={!Object.keys(moved).length || clash} onClick={async () => { if (await run(async () => { for (const [id, p] of Object.entries(moved)) await api(`/buildings/${id}`, { method: "PATCH", body: p }); }, "Layout saved.")) setMoved({}); }}>Save layout</Button><Button variant="ghost" disabled={!Object.keys(moved).length} onClick={() => setMoved({})}>Undo changes</Button></div>
    </Card>
  );
}
function Name({ s }: { s: Me["settings"] }) {
  const [college_name, set] = useState(s.college_name);
  const { run, busy, error } = useAction();
  return <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => api("/settings", { method: "PATCH", body: { college_name } }), "Name saved."); }}><div className="flex-1"><Input label="College name" required minLength={2} maxLength={80} value={college_name} onChange={(e) => set(e.target.value)} hint={error} /></div><Button type="submit" busy={busy} disabled={college_name === s.college_name}>Save</Button></form>;
}
export default function Page() {
  const me = useMe(), twin = useTwin();
  return (
    <>
      <PageHeader title="Campus layout" sub="Where the college is, and how its buildings sit together."><LinkButton href="/admin/buildings">Buildings</LinkButton><LinkButton href="/admin/classrooms">Classrooms</LinkButton></PageHeader>
      <div className="grid items-start gap-4 xl:grid-cols-2"><div className="space-y-4">{me.data && <><Card><Name s={me.data.settings} /></Card><Fence s={me.data.settings} /></>}</div><Load of={twin} skeleton={<Skeleton className="h-[600px]" />}>{(t) => <Layout buildings={t.buildings} />}</Load></div>
    </>
  );
}
