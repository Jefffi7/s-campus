"use client";
import { DoorOpen, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ActionDialog, Button, Card, Empty, Input, inputCls, Load, NumberInput, PageHeader, RoomBadge, Select, Table, Toggle } from "@/components/ui";
import { api, KIND, plural, useTwin, type Room } from "@/lib/client";
type Form = { id?: string; building_id: string; name: string; kind: string; floor: number; capacity: number; department: string; available: boolean; unavailable_reason: string };
export default function Page() {
  const twin = useTwin();
  const [f, set] = useState<Form | null>(null);
  const [gone, setGone] = useState<Room | null>(null);
  const [b, setB] = useState("");
  return (
    <>
      <PageHeader title="Classrooms" sub="Classrooms, laboratories and shared spaces."><Button variant="primary" icon={Plus} onClick={() => set({ building_id: b, name: "", kind: "classroom", floor: 1, capacity: 30, department: "", available: true, unavailable_reason: "" })}>Add room</Button></PageHeader>
      <Load of={twin}>{(t) => (
        <Card pad={false}><div className="p-4 sm:w-72"><select aria-label="Building" className={inputCls} value={b} onChange={(e) => setB(e.target.value)}><option value="">All buildings</option>{t.buildings.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <Table key={b} page={30} rows={t.rooms.filter((r) => !b || r.building_id === b)} empty={<Empty icon={DoorOpen} title="No rooms yet" />} cols={[
            { head: "Room", cell: (r) => <Link href={`/campus/room/${r.id}`} className="font-medium text-blue-lift hover:underline">{r.name}<span className="block text-xs font-normal text-mute">{r.building}, floor {r.floor}</span></Link> }, { head: "Type", hide: true, cell: (r) => KIND[r.kind] }, { head: "Department", hide: true, cell: (r) => r.department }, { head: "Capacity", right: true, cell: (r) => r.capacity }, { head: "Status", cell: (r) => <RoomBadge status={r.status} /> },
            { head: "Actions", right: true, cell: (r) => <span className="flex justify-end gap-1"><Button size="sm" variant="ghost" onClick={() => set({ ...r, unavailable_reason: r.unavailable_reason ?? "" })}>Edit</Button><Button size="sm" variant="ghost" onClick={() => setGone(r)}>Delete</Button></span> }]} /></Card>)}</Load>
      <ActionDialog open={!!f} onClose={() => set(null)} title={f?.id ? "Edit room" : "Add room"} label="Save" done="Room saved." action={() => { const { building_id, name, kind, floor, capacity, department, available, unavailable_reason } = f!; return api(f!.id ? `/classrooms/${f!.id}` : "/classrooms", { method: f!.id ? "PATCH" : "POST", body: { building_id, name, kind, floor, capacity, department, available, unavailable_reason: available ? null : unavailable_reason } }); }}>
        {f && <><Input label="Name" required minLength={2} maxLength={60} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /><div className="grid grid-cols-2 gap-3"><Select label="Building" required placeholder="Choose" value={f.building_id} onChange={(e) => set({ ...f, building_id: e.target.value })} options={(twin.data?.buildings ?? []).map((x) => [x.id, x.name])} /><Select label="Type" value={f.kind} onChange={(e) => set({ ...f, kind: e.target.value })} options={Object.entries(KIND)} /><NumberInput label="Floor" required min={1} max={twin.data?.buildings.find((x) => x.id === f.building_id)?.number_of_floors ?? 12} value={f.floor} onValue={(n) => set({ ...f, floor: n })} /><NumberInput label="Capacity" required min={1} max={2000} value={f.capacity} onValue={(n) => set({ ...f, capacity: n })} /></div>
          <Input label="Department" maxLength={60} value={f.department} onChange={(e) => set({ ...f, department: e.target.value })} /><Toggle label="Open for use" checked={f.available} onChange={(available) => set({ ...f, available })} />{!f.available && <Input label="Why is it closed?" maxLength={120} value={f.unavailable_reason} onChange={(e) => set({ ...f, unavailable_reason: e.target.value })} />}</>}
      </ActionDialog>
      <ActionDialog open={!!gone} onClose={() => setGone(null)} title={`Delete ${gone?.name}?`} label="Delete room" danger done="Room deleted." action={() => api(`/classrooms/${gone!.id}`, { method: "DELETE" })}><p>{gone?.inventory.some((l) => l.quantity) ? `It still holds ${plural(gone.inventory.reduce((n, l) => n + l.quantity, 0), "item")}, so it cannot be deleted until they are transferred or retired.` : "This also removes its reports and transfer history. It cannot be undone."}</p></ActionDialog>
    </>
  );
}
