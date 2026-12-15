"use client";
import { History } from "lucide-react";
import { useState } from "react";
import { AttendanceBars, ATT_LEGEND, ChartLegend, RankBars } from "@/components/charts";
import { ActionDialog, Badge, Button, Card, Empty, Load, PageHeader, Select, Stat, Table, Tabs, Textarea, Word } from "@/components/ui";
import { api, fmtDate, fmtTime, pct, useApi, useMe } from "@/lib/client";
import type { Overview } from "../attendance/page";

export default function Page() {
  const me = useMe(), data = useApi<Overview>("/student/overview");
  const [show, setShow] = useState("all");
  const [subject, setSubject] = useState("");
  const [fix, setFix] = useState<any>(null);
  const [form, setForm] = useState({ requested_status: "present", reason: "" });
  return (
    <Load of={data}>{(d) => {
      const min = me.data!.settings.threshold_pct, o = d.overall, p = pct(o);
      const rows = d.records.filter((r) => (show === "all" || r.attendance_status === show) && (!subject || r.subject === subject));
      const low = d.subjects.filter((s) => pct(s)! < min);
      return (
        <>
          <PageHeader title="Attendance history" sub="Every class on record. If something is wrong, ask your teacher to correct it." />
          {low.length > 0 && <p className="mb-4 rounded-card border border-fix/35 bg-fix/10 px-4 py-3 text-sm text-warn"><b>Attendance shortage.</b> {low.map((s) => { const need = Math.max(0, Math.ceil((min * s.total - 100 * (s.present + s.late)) / (100 - min || 1))); return `${s.subject} is at ${pct(s)}%. Attend the next ${need} to get back to ${min}%.`; }).join(" ")}</p>}
          <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4"><Stat label="Overall" value={p === null ? "No data" : `${p}%`} note={`Minimum ${min}%`} /><Stat label="Present" value={o.present} tone="var(--color-present)" /><Stat label="Late" value={o.late} tone="var(--color-late)" /><Stat label="Absent" value={o.absent} tone="var(--color-absent)" /></div>
          {o.total > 0 && <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <Card title="Classes by month" action={<ChartLegend items={ATT_LEGEND} />}><AttendanceBars data={d.months.map((m) => ({ ...m, name: fmtDate(m.month + "-01", { month: "short" }) }))} /></Card>
            <Card title="Attendance by subject"><RankBars unit="%" max={100} data={d.subjects.map((s) => ({ name: s.subject, value: pct(s)! }))} /></Card>
          </div>}
          <Card pad={false}>
            <div className="flex flex-wrap items-end justify-between gap-3 p-4"><Tabs label="Status" value={show} onChange={setShow} options={[["all", "All"], ["present", "Present"], ["late", "Late"], ["absent", "Absent"]]} /><div className="w-56"><Select label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="All subjects" options={d.subjects.map((s) => [s.subject, s.subject])} /></div></div>
            <Table key={show + subject} rows={rows} empty={<Empty icon={History} title="No classes match" />} cols={[
              { head: "Date", cell: (r) => <span className="whitespace-nowrap">{fmtDate(r.date)}<span className="block text-xs text-mute">{r.start_time}</span></span> },
              { head: "Subject", cell: (r) => <>{r.subject}<span className="block text-xs text-mute">{r.room}, {r.teacher}</span></> },
              { head: "Status", cell: (r) => <Word of={r.attendance_status} /> },
              { head: "Check", hide: true, cell: (r) => r.verification_status === "not_marked" ? <span className="text-mute">None</span> : <Word of={r.verification_status} /> },
              { head: "Marked", hide: true, cell: (r) => r.marked_at ? fmtTime(r.marked_at) : "" },
              { head: "Record", hide: true, cell: (r) => <span className="font-mono text-xs text-mute">{r.code}</span> },
              { head: "Correction", right: true, cell: (r) => r.correction === "pending" ? <Badge tone="yellow">Requested</Badge> : r.correction ? <Word of={r.correction} /> : r.attendance_status !== "present" ? <Button size="sm" variant="ghost" onClick={() => { setFix(r); setForm({ requested_status: "present", reason: "" }); }}>Request</Button> : null },
            ]} />
          </Card>
          <ActionDialog open={!!fix} onClose={() => setFix(null)} title="Request a correction" label="Send to teacher" done="Request sent to your teacher." action={() => api("/attendance/correction", { body: { session_id: fix.session_id, ...form } })}>
            <p>{fix?.subject} on {fix && fmtDate(fix.date)}, currently {fix?.attendance_status}.</p>
            <Select label="It should be" value={form.requested_status} onChange={(e) => setForm({ ...form, requested_status: e.target.value })} options={fix?.attendance_status === "late" ? [["present", "Present"]] : [["present", "Present"], ["late", "Late"]]} />
            <Textarea label="What happened?" required minLength={10} maxLength={400} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </ActionDialog>
        </>);
    }}</Load>
  );
}
