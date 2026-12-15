"use client";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { api, plural, useApi, type Room } from "@/lib/client";
import { Button, NumberInput, Select, Textarea, useAction } from "../ui";

export type Plan = { classroom: { id: string; name: string; building: string; floor: number }; resource_id: string; resource: string; quantity: number; covered: number; remaining: number; priority: number;
  moves: { source_id: string; destination_id: string; resource_id: string; quantity: number; distance_m: number; score: number; reasons: string[]; source: { id: string; name: string; building: string; floor: number } }[] };
export function Moves({ plan }: { plan: Plan }) {
  return (
    <div className="space-y-2">
      {plan.moves.map((m) => (
        <div key={m.source_id} className="rounded-ctl bg-base p-3 text-sm ring-1 ring-line/70 ring-inset">
          <p className="flex flex-wrap items-center gap-2"><b className="font-semibold">{m.source.name}</b><ArrowRight className="size-4 text-violet" /><b className="font-semibold">{plan.classroom.name}</b><span className="ml-auto tnum text-soft">{plural(m.quantity, plan.resource.toLowerCase())}</span></p>
          <p className="mt-1 text-xs text-mute">{m.reasons.join(". ")}. Match {m.score}/100.</p>
        </div>))}
      {plan.remaining > 0 && <p className="text-sm text-warn">{plan.moves.length ? `${plan.remaining} more cannot be covered from spare stock.` : "No other room has any to spare right now."}</p>}
    </div>
  );
}
export function RequestForm({ rooms, onDone }: { rooms: Room[]; onDone: () => void }) {
  const catalogue = useApi<{ id: string; name: string }[]>("/resources");
  const [f, set] = useState({ classroom_id: "", resource_id: "", quantity: 1, priority: "normal", reason: "" });
  const [plan, setPlan] = useState<Plan | null>(null);
  const { run, busy, error } = useAction();
  const room = rooms.find((r) => r.id === f.classroom_id), line = room?.inventory.find((l) => l.resource_id === f.resource_id);
  useEffect(() => {
    setPlan(null);
    if (!f.classroom_id || !f.resource_id || !(f.quantity > 0)) return;
    let live = true;
    const t = setTimeout(() => api<Plan>("/requests/preview", { body: { classroom_id: f.classroom_id, resource_id: f.resource_id, quantity: f.quantity } }).then((p) => live && setPlan(p)).catch(() => {}), 300);
    return () => { live = false; clearTimeout(t); };
  }, [f.classroom_id, f.resource_id, f.quantity]);
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api("/requests", { body: f }), "Request sent to the administrators.")) onDone(); }}>
      <Select label="Room" required placeholder="Choose a room" value={f.classroom_id} onChange={(e) => set({ ...f, classroom_id: e.target.value })} options={rooms.map((r) => [r.id, `${r.name}, ${r.building}`])} />
      <Select label="Item" required placeholder="Choose an item" value={f.resource_id} onChange={(e) => set({ ...f, resource_id: e.target.value })} options={(catalogue.data ?? []).map((r) => [r.id, r.name])} hint={line ? `This room has ${line.usable} usable and needs ${line.required}.` : undefined} />
      <div className="grid grid-cols-2 gap-3"><NumberInput label="Quantity" required min={1} max={500} value={f.quantity} onValue={(quantity) => set({ ...f, quantity })} /><Select label="Priority" value={f.priority} onChange={(e) => set({ ...f, priority: e.target.value })} options={[["low", "Low"], ["normal", "Normal"], ["high", "High"]]} /></div>
      <Textarea label="Why is it needed?" required minLength={5} maxLength={400} value={f.reason} onChange={(e) => set({ ...f, reason: e.target.value })} />
      {plan && <div><p className="mb-2 text-sm font-medium">Possible sources</p><Moves plan={plan} /></div>}
      {error && <p role="alert" className="rounded-ctl bg-short/10 px-3 py-2 text-sm text-bad">{error}</p>}
      <Button type="submit" variant="primary" busy={busy} className="w-full">Send request</Button>
    </form>
  );
}
