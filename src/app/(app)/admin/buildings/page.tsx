"use client";
import { Building2, Plus } from "lucide-react";
import { useState } from "react";
import { ActionDialog, Button, Card, Empty, Input, LinkButton, Load, NumberInput, PageHeader, Textarea } from "@/components/ui";
import { api, plural, useTwin, type Building } from "@/lib/client";
type Form = Omit<Building, "id"> & { id?: string };
export default function Page() {
  const twin = useTwin();
  const [f, set] = useState<Form | null>(null);
  const [gone, setGone] = useState<Building | null>(null);
  const free = (bs: Building[]) => { // First open spot on the plan, so a new building never lands on another.
    for (let r = 0; r <= 24; r += 4) for (let a = 0; a < 12; a++) { const x = Math.round(Math.cos((a * Math.PI) / 6) * r), z = Math.round(Math.sin((a * Math.PI) / 6) * r); if (r >= 8 && bs.every((b) => Math.abs(x - b.pos_x) > (12 + b.width) / 2 + 2 || Math.abs(z - b.pos_z) > (8 + b.depth) / 2 + 2)) return { pos_x: x, pos_z: z }; }
    return { pos_x: 0, pos_z: 28 };
  };
  return (
    <>
      <PageHeader title="Buildings" sub="New buildings appear in the digital twin straight away."><Button variant="primary" icon={Plus} onClick={() => set({ name: "", code: "", description: "", number_of_floors: 2, width: 12, depth: 8, ...free(twin.data?.buildings ?? []) })}>Add building</Button></PageHeader>
      <Load of={twin}>{(t) => t.buildings.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{t.buildings.map((b) => { const rooms = t.rooms.filter((r) => r.building_id === b.id); return (
        <Card key={b.id}><div className="flex items-start justify-between gap-3"><h2 className="text-lg font-semibold">{b.name}</h2><span className="rounded-md bg-raised px-2 py-0.5 font-mono text-sm text-soft">{b.code}</span></div><p className="mt-1 min-h-10 text-sm text-mute">{b.description}</p><p className="mt-3 text-sm">{plural(b.number_of_floors, "floor")}, {plural(rooms.length, "room")}, {plural(rooms.reduce((n, r) => n + r.capacity, 0), "seat")}</p>
          <div className="mt-4 flex gap-2"><LinkButton size="sm" href={`/campus?building=${b.id}&floor=1`}>Open</LinkButton><Button size="sm" onClick={() => set(b)}>Edit</Button><Button size="sm" variant="ghost" disabled={!!rooms.length} title={rooms.length ? "Remove its rooms first" : undefined} onClick={() => setGone(b)}>Delete</Button></div></Card>); })}</div> : <Card><Empty icon={Building2} title="No buildings yet">Add the first one to start your digital twin.</Empty></Card>}</Load>
      <ActionDialog open={!!f} onClose={() => set(null)} title={f?.id ? "Edit building" : "Add building"} label="Save" done="Building saved." action={() => { const { name, code, description, number_of_floors, pos_x, pos_z, width, depth } = f!; return api(f!.id ? `/buildings/${f!.id}` : "/buildings", { method: f!.id ? "PATCH" : "POST", body: { name, code, description, number_of_floors, pos_x, pos_z, width, depth } }); }}>
        {f && <><div className="grid grid-cols-[1fr_6rem] gap-3"><Input label="Name" required minLength={2} maxLength={60} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /><Input label="Code" required maxLength={6} value={f.code} onChange={(e) => set({ ...f, code: e.target.value.toUpperCase() })} /></div><Textarea label="Description" maxLength={300} value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} />
          <div className="grid grid-cols-3 gap-3"><NumberInput label="Floors" required min={1} max={12} value={f.number_of_floors} onValue={(n) => set({ ...f, number_of_floors: n })} /><NumberInput label="Width" hint="In the model" required min={6} max={24} value={f.width} onValue={(n) => set({ ...f, width: n })} /><NumberInput label="Depth" required min={6} max={24} value={f.depth} onValue={(n) => set({ ...f, depth: n })} /></div></>}
      </ActionDialog>
      <ActionDialog open={!!gone} onClose={() => setGone(null)} title={`Delete ${gone?.name}?`} label="Delete building" danger done="Building deleted." action={() => api(`/buildings/${gone!.id}`, { method: "DELETE" })}><p>This cannot be undone.</p></ActionDialog>
    </>
  );
}
