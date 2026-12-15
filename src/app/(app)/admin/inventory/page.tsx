"use client";
import { History, Pencil, Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ActionDialog, Badge, Button, Card, Empty, Input, inputCls, Load, Modal, NumberInput, PageHeader, PageSkeleton, Select, Table } from "@/components/ui";
import { api, fmtDate, useApi, useTwin, words, type Line, type Room } from "@/lib/client";

const BLANK = { required_quantity: 0, working_quantity: 0, damaged_quantity: 0, maintenance_quantity: 0, unavailable_quantity: 0 };
const FIELDS = [["required_quantity", "Required"], ["working_quantity", "Working"], ["damaged_quantity", "Damaged"], ["maintenance_quantity", "Under maintenance"], ["unavailable_quantity", "Unavailable"]] as const;
function Trail({ line }: { line: Line }) {
  const log = useApi<any[]>(`/inventory/${line.id}/history`);
  return <Load of={log}>{(rows) => rows.length ? <ol className="max-h-96 space-y-3 overflow-y-auto text-sm">{rows.map((r) => { const d = r.details; return (
    <li key={r.id} className="border-l-2 border-line pl-3"><p className="font-medium">{words(r.action.replace("inventory.", ""))}</p>
      <p className="text-soft">{d.changes ? Object.entries<[number, number]>(d.changes).map(([k, [a, b]]) => `${words(k)} ${a} to ${b}`).join(", ") || "No quantity changed" : d.to_quantity != null ? `Working ${d.from_quantity ?? 0} to ${d.to_quantity}` : d.quantity ? `${d.quantity} items` : ""}{d.to && `, to ${d.to}`}{d.from && `, from ${d.from}`}{d.transfer && ` (${d.transfer})`}{d.report && ` (${d.report})`}{d.reason && `. ${d.reason}`}</p>
      <p className="text-xs text-mute">{r.user_name}, {new Date(r.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</p></li>); })}</ol> : <Empty icon={History} title="No changes yet">Changes to this item will be listed here.</Empty>}</Load>;
}
function View({ rooms }: { rooms: Room[] }) {
  const catalogue = useApi<{ id: string; name: string; category: string }[]>("/resources");
  const [roomId, setRoom] = useState(useSearchParams().get("room") ?? "");
  const [text, setText] = useState("");
  const [edit, setEdit] = useState<{ line?: Line; room: string; resource: string; reason: string; q: typeof BLANK } | null>(null);
  const [trail, setTrail] = useState<Line | null>(null);
  const [gone, setGone] = useState<(Line & { room: Room }) | null>(null);
  const [type, setType] = useState<{ name: string; category: string } | null>(null);
  const t = text.trim().toLowerCase();
  const rows = rooms.filter((r) => !roomId || r.id === roomId).flatMap((r) => r.inventory.map((l) => ({ ...l, room: r }))).filter((l) => !t || `${l.name} ${l.category} ${l.code} ${l.room.name}`.toLowerCase().includes(t));
  const total = edit ? edit.q.working_quantity + edit.q.damaged_quantity + edit.q.maintenance_quantity + edit.q.unavailable_quantity : 0;
  return (
    <>
      <PageHeader title="Inventory" sub="Every item in every room. Only working, unreserved items count as usable."><Button onClick={() => setType({ name: "", category: "Furniture" })}>New item type</Button><Button variant="primary" icon={Plus} onClick={() => setEdit({ room: roomId, resource: "", reason: "", q: { ...BLANK } })}>Add to a room</Button></PageHeader>
      <Card pad={false}>
        <div className="grid gap-3 p-4 sm:grid-cols-[1fr_280px]"><input type="search" aria-label="Search" placeholder="Search item, code or room" className={inputCls} value={text} onChange={(e) => setText(e.target.value)} /><select aria-label="Room" className={inputCls} value={roomId} onChange={(e) => setRoom(e.target.value)}><option value="">All rooms</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}, {r.building}</option>)}</select></div>
        <Table key={roomId + text} page={25} rows={rows} empty={<Empty title="No items here">Add the first item to this room.</Empty>} cols={[
          { head: "Item", cell: (l) => <><span className="font-medium">{l.name}</span><span className="block font-mono text-xs text-mute">{l.code}</span></> }, { head: "Room", cell: (l) => <>{l.room.name}<span className="block text-xs text-mute">{l.room.building}</span></> },
          { head: "Total", right: true, cell: (l) => l.quantity }, { head: "Required", right: true, cell: (l) => l.required }, { head: "Usable", right: true, cell: (l) => l.usable }, { head: "Out of service", right: true, hide: true, cell: (l) => l.damaged + l.maintenance + l.unavailable || "" }, { head: "Reserved", right: true, hide: true, cell: (l) => l.reserved || "" },
          { head: "Status", cell: (l) => l.shortage ? <Badge tone="red">Short {l.shortage}</Badge> : l.surplus ? <Badge tone="yellow">{l.surplus} spare</Badge> : <Badge tone="green">Enough</Badge> }, { head: "Updated", hide: true, cell: (l) => <span className="whitespace-nowrap text-mute">{fmtDate(l.updated_at, { day: "numeric", month: "short" })}</span> },
          { head: "Actions", right: true, cell: (l) => <span className="flex justify-end"><Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${l.name} in ${l.room.name}`} onClick={() => setEdit({ line: l, room: l.room.id, resource: l.resource_id, reason: "", q: { required_quantity: l.required, working_quantity: l.working, damaged_quantity: l.damaged, maintenance_quantity: l.maintenance, unavailable_quantity: l.unavailable } })} /><Button size="sm" variant="ghost" icon={History} aria-label={`History of ${l.name} in ${l.room.name}`} onClick={() => setTrail(l)} /><Button size="sm" variant="ghost" icon={Trash2} aria-label={`Retire ${l.name} from ${l.room.name}`} onClick={() => setGone(l)} /></span> }]} />
      </Card>
      <ActionDialog open={!!edit} onClose={() => setEdit(null)} title={edit?.line ? `${edit.line.name}, ${rooms.find((r) => r.id === edit.room)?.name}` : "Add an item to a room"} label="Save" done="Inventory saved. The digital twin is up to date." action={() => edit!.line ? api(`/inventory/${edit!.line.id}`, { method: "PATCH", body: { ...edit!.q, reason: edit!.reason } }) : api("/inventory", { body: { classroom_id: edit!.room, resource_id: edit!.resource, ...edit!.q } })}>
        {edit && <>
          {!edit.line && <><Select label="Room" required placeholder="Choose a room" value={edit.room} onChange={(e) => setEdit({ ...edit, room: e.target.value })} options={rooms.map((r) => [r.id, `${r.name}, ${r.building}`])} /><Select label="Item" required placeholder="Choose an item" value={edit.resource} onChange={(e) => setEdit({ ...edit, resource: e.target.value })} options={(catalogue.data ?? []).filter((c) => !rooms.find((r) => r.id === edit.room)?.inventory.some((l) => l.resource_id === c.id)).map((c) => [c.id, c.name])} /></>}
          <div className="grid grid-cols-2 gap-3">{FIELDS.map(([k, label]) => <NumberInput key={k} label={label} required min={0} max={5000} value={edit.q[k]} onValue={(n) => setEdit({ ...edit, q: { ...edit.q, [k]: n } })} />)}</div>
          {Number.isFinite(total) && <p>{total} in total. {edit.q.working_quantity < edit.q.required_quantity ? `Short by ${edit.q.required_quantity - edit.q.working_quantity}.` : edit.q.working_quantity > edit.q.required_quantity ? `${edit.q.working_quantity - edit.q.required_quantity} more than needed.` : "Exactly what is needed."}</p>}
          {edit.line && <Input label="Reason (optional)" maxLength={200} value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} />}</>}
      </ActionDialog>
      <Modal open={!!trail} onClose={() => setTrail(null)} title={trail ? `History of ${trail.name}, ${trail.code}` : ""}>{trail && <Trail line={trail} />}</Modal>
      <ActionDialog open={!!gone} onClose={() => setGone(null)} title="Retire this item?" label="Retire item" danger done="Item removed from the room." action={() => api(`/inventory/${gone!.id}`, { method: "DELETE" })}><p>All {gone?.quantity} of {gone?.name.toLowerCase()} will be removed from {gone?.room.name}, along with its requirement. The audit log keeps a record. This cannot be undone.</p></ActionDialog>
      <ActionDialog open={!!type} onClose={() => setType(null)} title="New item type" label="Create" done="Item type created." action={() => api("/resources", { body: type })}>{type && <><Input label="Name" required minLength={2} maxLength={40} value={type.name} onChange={(e) => setType({ ...type, name: e.target.value })} hint="In the 3D classroom, new types appear as plain boxes." /><Select label="Category" value={type.category} onChange={(e) => setType({ ...type, category: e.target.value })} options={["Furniture", "Teaching", "Electronics", "Electrical", "Lab equipment", "Other"].map((c) => [c, c])} /></>}</ActionDialog>
    </>
  );
}
export default function Page() { const twin = useTwin(); return <Suspense fallback={<PageSkeleton />}><Load of={twin}>{(t) => <View rooms={t.rooms} />}</Load></Suspense>; }
