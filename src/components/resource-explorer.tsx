"use client";
import Link from "next/link";
import { useState } from "react";
import { KIND, type Line, type Room } from "@/lib/client";
import { Badge, Card, Empty, inputCls, Table } from "./ui";

export function ResourceExplorer({ rooms }: { rooms: Room[] }) {
  const [text, setText] = useState("");
  const [item, setItem] = useState("");
  const [show, setShow] = useState("all");
  const all = rooms.flatMap((r) => r.inventory.map((l) => ({ ...l, room: r })));
  const names = [...new Set(all.map((l) => l.name))].sort();
  const t = text.trim().toLowerCase();
  const rows = all.filter((l) => (!item || l.name === item) && (!t || `${l.name} ${l.room.name} ${l.room.building} ${l.room.department}`.toLowerCase().includes(t))
    && (show === "all" || (show === "short" && l.shortage > 0) || (show === "spare" && l.surplus > 0) || (show === "fix" && l.damaged + l.maintenance > 0)));
  const sum = (f: (l: Line) => number) => rows.reduce((n, l) => n + f(l), 0);
  return (
    <Card pad={false}>
      <div className="grid gap-3 p-4 sm:grid-cols-[1fr_200px_200px]">
        <input aria-label="Search" type="search" placeholder="Search items, rooms or departments" value={text} onChange={(e) => setText(e.target.value)} className={inputCls} />
        <select aria-label="Item" value={item} onChange={(e) => setItem(e.target.value)} className={inputCls}><option value="">All items</option>{names.map((n) => <option key={n}>{n}</option>)}</select>
        <select aria-label="Availability" value={show} onChange={(e) => setShow(e.target.value)} className={inputCls}><option value="all">Any availability</option><option value="short">Short</option><option value="spare">Spare</option><option value="fix">Out of service</option></select>
      </div>
      <p className="px-5 pb-3 text-sm text-mute"><b className="font-semibold text-ink">{sum((l) => l.usable)}</b> usable in {rows.length} places, <b className="font-semibold text-ink">{sum((l) => l.surplus)}</b> spare, <b className="font-semibold text-ink">{sum((l) => l.shortage)}</b> short</p>
      <Table key={text + item + show} rows={rows} page={20} empty={<Empty title="Nothing matches">Try a different search or clear the filters.</Empty>} cols={[
        { head: "Item", cell: (l) => <><span className="font-medium">{l.name}</span><span className="block text-xs text-mute">{l.category}</span></> },
        { head: "Room", cell: (l) => <Link href={`/campus/room/${l.room.id}`} className="text-blue-lift hover:underline">{l.room.name}<span className="block text-xs text-mute">{l.room.building}, {KIND[l.room.kind].toLowerCase()}</span></Link> },
        { head: "Usable", right: true, cell: (l) => l.usable }, { head: "Required", right: true, hide: true, cell: (l) => l.required },
        { head: "Status", cell: (l) => <span className="flex flex-wrap gap-1">{l.shortage > 0 && <Badge tone="red">Short {l.shortage}</Badge>}{l.surplus > 0 && <Badge tone="yellow">{l.surplus} spare</Badge>}{l.damaged + l.maintenance > 0 && <Badge tone="orange">{l.damaged + l.maintenance} out of service</Badge>}{!l.shortage && !l.surplus && !(l.damaged + l.maintenance) && <Badge tone="green">Enough</Badge>}</span> },
      ]} />
    </Card>
  );
}
