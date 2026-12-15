"use client";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Moves, type Plan } from "@/components/forms/request-form";
import { ActionDialog, Button, Card, Empty, LinkButton, Load, PageHeader, Skeleton, Table, Tabs, Textarea, Word } from "@/components/ui";
import { api, fmtDate, plural, useApi } from "@/lib/client";

function Request({ r }: { r: any }) {
  const plan = useApi<Plan>(`/requests/${r.id}/plan`);
  const [ask, setAsk] = useState<null | boolean>(null);
  const [note, setNote] = useState("");
  return (
    <Card>
      <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{plural(r.quantity, r.resource.toLowerCase())} for {r.room}</h2><p className="text-sm text-mute">{r.code}, {r.requested_by_name}, {fmtDate(r.created_at)}</p></div><Word of={r.priority} /></div>
      <p className="my-3 text-sm text-soft">{r.reason}</p>
      <Load of={plan} skeleton={<Skeleton className="h-16" />}>{(p) => <Moves plan={p} />}</Load>
      <div className="mt-4 flex gap-2"><Button variant="primary" size="sm" disabled={!plan.data?.moves.length} onClick={() => { setNote(""); setAsk(true); }}>Approve</Button><Button size="sm" onClick={() => { setNote(""); setAsk(false); }}>Reject</Button></div>
      <ActionDialog open={ask !== null} onClose={() => setAsk(null)} title={ask ? "Approve this request?" : "Reject this request?"} label={ask ? "Approve and transfer" : "Reject"} danger={ask === false} done={ask ? "Request approved and inventory updated." : "Request rejected."} action={() => api(`/requests/${r.id}/decide`, { body: { approve: ask, note } })}>
        {ask && plan.data ? <p>{plural(plan.data.covered, "item")} will move now{plan.data.remaining ? `. ${plan.data.remaining} will stay uncovered, and the request will be marked partly fulfilled` : ""}. If this takes the room above its recorded requirement, the requirement goes up to match.</p> : <p>{r.requested_by_name} will see your reason.</p>}
        <Textarea label={ask ? "Note (optional)" : "Reason"} required={!ask} minLength={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </ActionDialog>
    </Card>
  );
}
export default function Page() {
  const requests = useApi<any[]>("/requests"), transfers = useApi<any[]>("/transfers");
  const [tab, setTab] = useState("all");
  const [go, setGo] = useState<{ t: any; approve: boolean } | null>(null);
  return (
    <>
      <PageHeader title="Transfer approvals" sub="Requests from teachers, reserved transfers and the full history."><LinkButton href="/admin/exchange">Recommendations</LinkButton></PageHeader>
      <Load of={requests}>{(rs) => { const p = rs.filter((r) => r.status === "pending"), done = rs.filter((r) => r.status !== "pending"); return (
        <>
          {p.length ? <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">{p.map((r) => <Request key={r.id} r={r} />)}</div> : <Card className="mb-4"><p className="text-sm text-mute">No teacher requests are waiting.</p></Card>}
          <Card pad={false} title="Transfers" className="mb-4" action={<Tabs label="Status" value={tab} onChange={setTab} options={[["all", "All"], ["pending", "Pending"], ["completed", "Completed"], ["rejected", "Rejected"]]} />}>
            <Load of={transfers} skeleton={<Skeleton className="m-5 h-40" />}>{(ts) => <Table key={tab} rows={ts.filter((t) => tab === "all" || t.status === tab)} empty={<Empty title="No transfers here" />} cols={[
              { head: "Transfer", cell: (t) => <span className="font-mono text-xs">{t.code}</span> }, { head: "Item", cell: (t) => plural(t.quantity, t.resource.toLowerCase()) },
              { head: "Route", cell: (t) => <span className="flex min-w-48 items-center gap-2">{t.source}<ArrowRight className="size-3.5 shrink-0 text-violet" />{t.destination}</span> },
              { head: "Requested by", hide: true, cell: (t) => <>{t.requested_by_name}{t.request_code && <span className="block font-mono text-xs text-mute">{t.request_code}</span>}</> }, { head: "Decided by", hide: true, cell: (t) => t.approved_by_name ?? "" }, { head: "Date", hide: true, cell: (t) => fmtDate(t.decided_at ?? t.created_at) },
              { head: "Status", cell: (t) => <Word of={t.status} /> }, { head: "Action", right: true, cell: (t) => t.status === "pending" ? <span className="flex justify-end gap-1"><Button size="sm" variant="primary" onClick={() => setGo({ t, approve: true })}>Approve</Button><Button size="sm" variant="ghost" onClick={() => setGo({ t, approve: false })}>Reject</Button></span> : null }]} />}</Load>
          </Card>
          <Card pad={false} title="Decided requests"><Table rows={done} empty={<Empty title="No decisions yet" />} cols={[{ head: "Request", cell: (r) => <>{plural(r.quantity, r.resource.toLowerCase())} for {r.room}<span className="block font-mono text-xs text-mute">{r.code}</span></> }, { head: "Teacher", hide: true, cell: (r) => r.requested_by_name }, { head: "Moved", right: true, cell: (r) => r.fulfilled_quantity }, { head: "Status", cell: (r) => <Word of={r.status} /> }, { head: "Note", hide: true, cell: (r) => <span className="text-mute">{r.decision_note}</span> }]} /></Card>
        </>); }}</Load>
      <ActionDialog open={!!go} onClose={() => setGo(null)} title={go?.approve ? "Approve this transfer?" : "Reject this transfer?"} danger={!go?.approve} label={go?.approve ? "Approve and update inventory" : "Reject"} done={go?.approve ? "Both rooms are updated." : "Reservation released."} action={() => api(`/transfers/${go!.t.id}/decide`, { body: { approve: go!.approve } })}>
        {go && <p>{plural(go.t.quantity, go.t.resource.toLowerCase())} from {go.t.source} to {go.t.destination}. {go.approve ? "Both inventories change straight away." : "The items go back to being spare."}</p>}
      </ActionDialog>
    </>
  );
}
