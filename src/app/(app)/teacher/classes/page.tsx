"use client";
import { Download } from "lucide-react";
import { Week } from "@/components/teaching";
import { Card, Empty, Load, Meter, PageHeader, Table } from "@/components/ui";
import { pct, plural, useApi, useMe, type Entry } from "@/lib/client";
import type { TeacherOverview } from "../page";
export default function Page() {
  const me = useMe(), data = useApi<TeacherOverview>("/teacher/overview"), all = useApi<Entry[]>("/timetable");
  const min = me.data?.settings.threshold_pct ?? 75;
  return (
    <>
      <PageHeader title="Classes" sub="Your week, and how each class is attending."><a href="/api/reports/attendance" className="inline-flex h-10 items-center gap-2 rounded-ctl bg-raised px-4 text-sm font-medium ring-1 ring-line ring-inset hover:bg-line/70"><Download className="size-4" />Export summary</a></PageHeader>
      <Load of={data}>{(d) => (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{d.groups.map((g) => { const p = pct(g); return (
            <Card key={g.id + g.subject}><p className="font-semibold">{g.subject}</p><p className="text-sm text-mute">{g.name}, {plural(g.enrolled, "student")}</p><p className="mt-4 mb-2 text-2xl font-semibold">{p === null ? "No data" : `${p}%`}</p><Meter value={p ?? 0} mark={min} /><p className="mt-2 text-xs text-mute">{g.present} present, {g.late} late, {g.absent} absent</p></Card>); })}</div>
          <Card title="Weekly timetable" pad={false}><Load of={all}>{(t) => <Week entries={t.filter((e) => e.teacher === me.data?.user.name)} today={d.now.scheduleDow} show={(e) => <div className="rounded-ctl border-l-2 border-blue bg-raised p-2.5 text-xs"><p className="tnum text-mute">{e.start_time} to {e.end_time}</p><p className="mt-0.5 text-[13px] font-medium">{e.subject}</p><p className="text-mute">{e.class_group}, {e.room}</p></div>} />}</Load></Card>
          <Card title={`Students below ${min}%`} pad={false}><Table rows={d.at_risk.map((s) => ({ ...s, key: s.id, id: s.id + s.subject }))} empty={<Empty title="Everyone is above the minimum" />} cols={[
            { head: "Student", cell: (s) => <>{s.name}<span className="block text-xs text-mute">{s.student_number}</span></> }, { head: "Class", cell: (s) => s.class_group }, { head: "Subject", hide: true, cell: (s) => s.subject },
            { head: "Absent", right: true, hide: true, cell: (s) => `${s.absent} of ${s.total}` }, { head: "Attendance", right: true, cell: (s) => <b className="text-bad">{pct(s)}%</b> }]} /></Card>
        </div>)}</Load>
    </>
  );
}
