"use client";
import { Download } from "lucide-react";
import { ATT_LEGEND, AttendanceBars, ChartLegend, RankBars, RateLine } from "@/components/charts";
import { Card, Empty, Load, PageHeader, Stat, Table } from "@/components/ui";
import { DAYS, fmtDate, pct, useApi, useMe, useTwin, words } from "@/lib/client";
import { utilisation, type Analytics } from "../page";
const CHECK: Record<string, string> = { simulated: "Simulated (demo)", manual: "Checked by teacher", verified: "Verified", pending_review: "Pending review" };
export default function Page() {
  const me = useMe(), data = useApi<Analytics>("/admin/analytics"), twin = useTwin();
  const min = me.data?.settings.threshold_pct ?? 75;
  return (
    <>
      <PageHeader title="Analytics" sub="Closed sessions and current inventory."><a href="/api/reports/attendance" className="inline-flex h-10 items-center gap-2 rounded-ctl bg-raised px-4 text-sm font-medium ring-1 ring-line ring-inset hover:bg-line/70"><Download className="size-4" />Export attendance</a></PageHeader>
      <Load of={data}>{(d) => !d.weeks.length ? <Card><Empty title="No closed attendance sessions yet" /></Card> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Attendance rate by week"><RateLine threshold={min} data={d.weeks.map((w) => ({ name: fmtDate(w.week, { day: "numeric", month: "short" }), value: pct(w) }))} /></Card>
          <Card title="Check-ins by weekday" action={<ChartLegend items={ATT_LEGEND} />}><AttendanceBars data={d.weekdays.map((w) => ({ ...w, name: DAYS[w.day_of_week].slice(0, 3) }))} /></Card>
          <Card title="Attendance by subject, lowest first"><RankBars unit="%" max={100} data={d.subjects.map((s) => ({ name: s.name, value: pct(s)! }))} /></Card>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4"><Stat label="Items moved instead of bought" value={d.totals.moved} /><Stat label={`Students below ${min}%`} value={d.at_risk.length} /></div>
            <Card title="How check-ins were verified"><RankBars data={d.verification.map((v) => ({ name: CHECK[v.name] ?? words(v.name), value: v.total }))} /></Card>
            <Card title="Maintenance reports by status"><RankBars data={["reported", "under_review", "assigned", "in_progress", "resolved"].map((s) => ({ name: words(s), value: d.maintenance.find((m) => m.name === s)?.total ?? 0 }))} /></Card>
            {twin.data && <Card title="Share of items in use"><RankBars unit="%" max={100} data={utilisation(twin.data)} /></Card>}
          </div>
          <Card title={`Students below ${min}%`} pad={false} className="lg:col-span-2"><Table rows={d.at_risk} empty={<Empty title="Everyone is above the minimum" />} cols={[
            { head: "Student", cell: (s) => <>{s.name}<span className="block text-xs text-mute">{s.student_number}</span></> }, { head: "Class", cell: (s) => s.class_group }, { head: "Absent", right: true, cell: (s) => `${s.absent} of ${s.total}` }, { head: "Attendance", right: true, cell: (s) => <b className="text-bad">{pct(s)}%</b> }]} /></Card>
        </div>)}</Load>
    </>
  );
}
