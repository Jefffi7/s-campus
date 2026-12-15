"use client";
import { ShieldAlert, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { OUTCOME, type Report } from "@/components/report-list";
import { Badge, Button, Card, Empty, Input, Load, Modal, PageHeader, Select, Tabs, Textarea, useAction, Word } from "@/components/ui";
import { api, fmtDate, plural, useApi, words } from "@/lib/client";

const STATUSES: [string, string][] = [["under_review", "Under review"], ["assigned", "Assigned"], ["in_progress", "In progress"], ["resolved", "Resolved"]];
function Manage({ r, close }: { r: Report; close: () => void }) {
  const [f, set] = useState({ confirm: false, status: r.status === "reported" ? "under_review" : r.status, assigned_to: r.assigned_to ?? "", outcome: "repaired", note: "" });
  const { run, busy, error } = useAction();
  const held = r.confirmed || f.confirm, resolving = f.status === "resolved", n = plural(r.quantity, r.resource.toLowerCase());
  const effect = resolving ? (f.outcome === "retired" ? `${n} will leave ${r.room}'s inventory for good.` : held ? `${n} will count as working again.` : "The inventory will not change.") : f.confirm && !r.confirmed ? `${n} will stop counting as usable straight away.` : held ? `${n} stay out of the usable count until this is resolved.` : "The inventory will not change until you confirm the damage.";
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api(`/maintenance/${r.id}`, { method: "PATCH", body: { ...(f.confirm && { confirm: true }), status: f.status, assigned_to: f.assigned_to, note: f.note, ...(resolving && { outcome: f.outcome }) } }), "Report updated.")) close(); }}>
      <p className="text-sm text-soft">{r.description}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {r.image_id && <img src={`/api/images/${r.image_id}`} alt={`Reported damage: ${r.resource}`} className="max-h-64 w-full rounded-ctl border border-line object-contain" />}
      {!r.confirmed && <label className="flex items-start gap-3 rounded-ctl bg-base p-3 text-sm ring-1 ring-line ring-inset"><input type="checkbox" className="mt-0.5 size-4 accent-blue" checked={f.confirm} onChange={(e) => set({ ...f, confirm: e.target.checked })} /><span><b className="font-medium">Confirm the damage</b><span className="block text-mute">Takes {n} out of working inventory</span></span></label>}
      <Select label="Status" value={f.status} onChange={(e) => set({ ...f, status: e.target.value })} options={STATUSES} />
      {f.status !== "under_review" && <Input label="Assigned to" required={f.status === "assigned"} maxLength={80} value={f.assigned_to} onChange={(e) => set({ ...f, assigned_to: e.target.value })} placeholder="Person or team" />}
      {resolving && <Select label="Outcome" value={f.outcome} onChange={(e) => set({ ...f, outcome: e.target.value })} options={Object.entries(OUTCOME)} />}
      <Textarea label="Note (optional)" maxLength={400} value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} />
      <p className="flex items-start gap-2 text-sm text-mute"><ShieldAlert className="mt-0.5 size-4 shrink-0" />{effect}</p>
      {error && <p role="alert" className="rounded-ctl bg-short/10 px-3 py-2 text-sm text-bad">{error}</p>}
      <Button type="submit" variant="primary" busy={busy} className="w-full">{resolving ? "Resolve report" : "Save"}</Button>
    </form>
  );
}
export default function Page() {
  const data = useApi<Report[]>("/maintenance");
  const [open, setOpen] = useState<Report | null>(null);
  const [view, setView] = useState<"board" | "resolved">("board");
  return (
    <>
      <PageHeader title="Maintenance" sub="Confirm damage, assign the work and put repaired items back into use."><Tabs label="View" value={view} onChange={setView} options={[["board", "Open"], ["resolved", "Resolved"]]} /></PageHeader>
      <Load of={data}>{(all) => {
        const card = (r: Report) => (
          <li key={r.id} className="rounded-card border border-line/70 bg-panel p-4 text-sm">
            <p className="flex items-center justify-between gap-2"><span className="font-mono text-xs text-mute">{r.code}</span>{r.confirmed && <Badge tone="orange">Out of service</Badge>}</p>
            <p className="mt-2 font-medium">{plural(r.quantity, r.resource.toLowerCase())}</p><Link href={`/campus/room/${r.classroom_id}`} className="text-blue-lift hover:underline">{r.room}</Link>
            <p className="mt-2 line-clamp-3 text-soft">{r.description}</p><p className="mt-2 text-xs text-mute">{r.reported_by_name}, {fmtDate(r.created_at, { day: "numeric", month: "short" })}{r.assigned_to && <span className="block">Assigned to {r.assigned_to}</span>}{r.outcome && <span className="block">{OUTCOME[r.outcome]}{r.resolution_note && `: ${r.resolution_note}`}</span>}</p>
            {r.status !== "resolved" && <Button size="sm" className="mt-3" onClick={() => setOpen(r)}>Manage</Button>}
          </li>);
        if (view === "resolved") { const done = all.filter((r) => r.status === "resolved"); return done.length ? <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{done.map(card)}</ul> : <Card><Empty icon={Wrench} title="Nothing resolved yet" /></Card>; }
        return <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">{["reported", "under_review", "assigned", "in_progress"].map((s) => { const own = all.filter((r) => r.status === s); return <section key={s}><h2 className="mb-3 flex items-center gap-2 text-sm"><Word of={s} /><span className="text-mute">{own.length}</span></h2>{own.length ? <ul className="space-y-3">{own.map(card)}</ul> : <p className="rounded-card border border-dashed border-line p-5 text-center text-sm text-mute">No reports {words(s).toLowerCase()}</p>}</section>; })}</div>;
      }}</Load>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `${open.resource} in ${open.room}` : ""}>{open && <Manage r={open} close={() => setOpen(null)} />}</Modal>
    </>
  );
}
