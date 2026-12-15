"use client";
import { ArrowRight, Clock, PackageCheck, ShoppingCart } from "lucide-react";
import { useState } from "react";
import type { Plan } from "@/components/forms/request-form";
import { ActionDialog, Badge, Button, Card, Empty, LinkButton, Load, PageHeader, Stat } from "@/components/ui";
import { api, plural, useApi, useTwin } from "@/lib/client";
type Move = Plan["moves"][0];
export default function Page() {
  const plans = useApi<Plan[]>("/exchange"), twin = useTwin();
  const [go, setGo] = useState<{ p: Plan; m: Move; reserve: boolean } | null>(null);
  const line = (room: string, res: string) => twin.data?.rooms.find((r) => r.id === room)?.inventory.find((l) => l.resource_id === res);
  return (
    <>
      <PageHeader title="Resource exchange" sub="S.Campus matches rooms that are short with rooms that have spare. A source room always keeps everything it needs."><LinkButton href="/admin/transfers" icon={Clock}>Transfers and history</LinkButton></PageHeader>
      <Load of={plans}>{(ps) => (
        <>
          <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4"><Stat label="Shortages found" value={ps.length} /><Stat label="Solved by moving items" value={ps.filter((p) => !p.remaining).length} /><Stat label="Items to move" value={ps.reduce((n, p) => n + p.covered, 0)} /><Stat label="Items to buy or repair" value={ps.reduce((n, p) => n + p.remaining, 0)} /></div>
          {!ps.length ? <Card><Empty icon={PackageCheck} title="Every room has what it needs">New shortages show up here as soon as the inventory changes.</Empty></Card> : (
            <div className="grid gap-4 xl:grid-cols-2">{ps.map((p) => (
              <Card key={p.classroom.id + p.resource_id}>
                <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{p.classroom.name} needs {plural(p.quantity, p.resource.toLowerCase())}</h2><p className="text-sm text-mute">{p.classroom.building}, floor {p.classroom.floor}</p></div>{!p.remaining ? <Badge tone="green">Fully covered</Badge> : p.moves.length ? <Badge tone="orange">Partly covered</Badge> : <Badge tone="red">No spare stock</Badge>}</div>
                <div className="my-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${p.covered} of ${p.quantity} covered`}>{p.moves.map((m) => <i key={m.source_id} className="bg-violet" style={{ width: `${(100 * m.quantity) / p.quantity}%` }} />)}</div>
                <ol className="space-y-3">{p.moves.map((m, i) => (
                  <li key={m.source_id} className="rounded-ctl bg-base p-4 ring-1 ring-line/70 ring-inset">
                    <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{m.source.name}</p><p className="text-xs text-mute">{line(m.source_id, p.resource_id)?.surplus ?? 0} spare</p></div><div className="flex flex-col items-center text-violet"><span className="text-lg leading-none font-semibold text-ink">{m.quantity}</span><ArrowRight className="size-5" /></div><div className="min-w-0 flex-1 text-right"><p className="truncate font-medium">{p.classroom.name}</p><p className="text-xs text-mute">{p.quantity} short</p></div></div>
                    <ul className="mt-3 flex flex-wrap gap-1.5">{i === 0 && <li><Badge tone="violet">Best match, {m.score}/100</Badge></li>}{m.reasons.map((r) => <li key={r}><Badge>{r}</Badge></li>)}</ul>
                    <div className="mt-3 flex gap-2"><Button size="sm" variant="primary" onClick={() => setGo({ p, m, reserve: false })}>Approve transfer</Button><Button size="sm" onClick={() => setGo({ p, m, reserve: true })}>Reserve for later</Button></div>
                  </li>))}</ol>
                {p.remaining > 0 && <p className="mt-4 flex items-center gap-2 text-sm text-warn"><ShoppingCart className="size-4 shrink-0" />{p.remaining} still to buy or repair. No other room can spare {p.remaining === 1 ? "one" : "them"}.</p>}
              </Card>))}</div>
          )}
        </>)}</Load>
      <ActionDialog open={!!go} onClose={() => setGo(null)} title={go?.reserve ? "Reserve these items?" : "Approve this transfer?"} label={go?.reserve ? "Reserve" : "Approve and update inventory"} done={go?.reserve ? "Reserved. Approve it from Transfers when it is ready to move." : "Transfer approved. Both rooms are updated."}
        action={() => api("/transfers", { body: { source_id: go!.m.source_id, destination_id: go!.p.classroom.id, resource_id: go!.p.resource_id, quantity: go!.m.quantity, reserve: go!.reserve } })}>
        {go && <><p>{plural(go.m.quantity, go.p.resource.toLowerCase())} from {go.m.source.name} to {go.p.classroom.name}.</p>
          {go.reserve ? <p>They stay in {go.m.source.name}, marked as reserved, until you approve or reject the transfer.</p> : <dl className="grid grid-cols-2 gap-3">{[[go.m.source, go.m.source_id, -1], [go.p.classroom, go.p.classroom.id, 1]].map(([r, id, s]: any) => { const l = line(id, go.p.resource_id); return <div key={id} className="rounded-ctl bg-base p-3 ring-1 ring-line ring-inset"><dt className="text-xs text-mute">{r.name}</dt><dd className="mt-1 text-lg font-semibold text-ink">{l?.working ?? 0} to {(l?.working ?? 0) + s * go.m.quantity}</dd><dd className="text-xs text-mute">needs {l?.required ?? 0}</dd></div>; })}</dl>}</>}
      </ActionDialog>
    </>
  );
}
