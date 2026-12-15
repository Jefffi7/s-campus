"use client";
import Link from "next/link";
import { useState } from "react";
import { Corrections, TodayClasses, type Correction } from "@/components/teaching";
import { Card, Empty, Load, PageHeader, Skeleton, Table, Tabs, Word } from "@/components/ui";
import { fmtDate, useApi } from "@/lib/client";
import type { TeacherOverview } from "../page";
export default function Page() {
  const data = useApi<TeacherOverview>("/teacher/overview"), sessions = useApi<any[]>("/sessions"), corrections = useApi<Correction[]>("/corrections");
  const [tab, setTab] = useState<"pending" | "decided">("pending");
  return (
    <>
      <PageHeader title="Attendance" sub="Open a session when class starts. Students who have not checked in when it closes are marked absent." />
      <div className="grid items-start gap-4 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          <Card title="Today" pad={false}><Load of={data} skeleton={<Skeleton className="m-5 h-40" />}>{(d) => <TodayClasses classes={d.classes} />}</Load></Card>
          <Card title="Past sessions" pad={false}><Load of={sessions} skeleton={<Skeleton className="m-5 h-60" />}>{(s) => <Table rows={s} empty={<Empty title="No sessions yet" />} cols={[
            { head: "Class", cell: (r) => <Link href={`/teacher/attendance/${r.id}`} className="text-blue-lift hover:underline">{r.subject}<span className="block text-xs text-mute">{r.class_group}, {r.room}</span></Link> },
            { head: "Date", cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.date, { day: "numeric", month: "short" })}, {r.start_time}</span> },
            { head: "In", right: true, cell: (r) => r.present + r.late }, { head: "Absent", right: true, cell: (r) => r.absent }, { head: "Session", hide: true, cell: (r) => <Word of={r.status} /> }]} />}</Load></Card>
        </div>
        <Card title="Student requests" pad={false} action={<Tabs label="Requests" value={tab} onChange={setTab} options={[["pending", "Waiting"], ["decided", "Decided"]]} />}><Load of={corrections} skeleton={<Skeleton className="m-5 h-40" />}>{(c) => <Corrections items={c.filter((x) => (x.status === "pending") === (tab === "pending"))} empty={tab === "pending" ? "Nothing is waiting for you" : "No decisions yet"} />}</Load></Card>
      </div>
    </>
  );
}
