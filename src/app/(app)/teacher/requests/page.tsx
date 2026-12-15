"use client";
import { useState } from "react";
import { RequestForm } from "@/components/forms/request-form";
import { Card, Empty, Load, PageHeader, Skeleton, Word } from "@/components/ui";
import { fmtDate, plural, useApi, useTwin } from "@/lib/client";
export default function Page() {
  const twin = useTwin(), requests = useApi<any[]>("/requests");
  const [n, setN] = useState(0);
  return (
    <>
      <PageHeader title="Resource requests" sub="Ask for what a room needs. S.Campus looks for spare items on campus before anyone buys new ones." />
      <div className="grid items-start gap-4 lg:grid-cols-[420px_1fr]">
        <Card title="New request"><Load of={twin} skeleton={<Skeleton className="h-96" />}>{(t) => <RequestForm key={n} rooms={t.rooms} onDone={() => setN(n + 1)} />}</Load></Card>
        <Card title="Your requests" pad={false}><Load of={requests} skeleton={<Skeleton className="m-5 h-40" />}>{(rs) => rs.length ? <ul className="divide-y divide-line/50">{rs.map((r) => (
          <li key={r.id} className="px-5 py-3.5 text-sm"><div className="flex items-start justify-between gap-3"><p className="font-medium">{plural(r.quantity, r.resource.toLowerCase())} for {r.room}</p><Word of={r.status} /></div><p className="mt-1 text-soft">{r.reason}</p><p className="mt-1 text-xs text-mute">{r.code}, {fmtDate(r.created_at)}{r.fulfilled_quantity > 0 && `, ${r.fulfilled_quantity} delivered`}{r.decision_note && `. ${r.decided_by_name}: ${r.decision_note}`}</p></li>))}</ul> : <Empty title="You have not asked for anything yet" />}</Load></Card>
      </div>
    </>
  );
}
