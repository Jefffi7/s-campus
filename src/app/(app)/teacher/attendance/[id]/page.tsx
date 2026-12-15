"use client";
import { Download, Square } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Corrections } from "@/components/teaching";
import { Qr } from "@/components/qr";
import { ActionDialog, Badge, Button, Card, DemoTag, Empty, Load, PageHeader, Select, Stat, Table, Tabs, Textarea, Word } from "@/components/ui";
import { api, fmtDate, fmtTime, plural, useApi, useMe } from "@/lib/client";

function Left({ until }: { until: string }) {
  const [s, set] = useState<number | null>(null);
  useEffect(() => { const f = () => set(Math.max(0, Math.round((Date.parse(until) - Date.now()) / 1000))); f(); const t = setInterval(f, 1000); return () => clearInterval(t); }, [until]);
  return <span className="tnum">{s === null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}</span>;
}
export default function Page() {
  const { id } = useParams<{ id: string }>();
  const me = useMe(), data = useApi<any>(`/sessions/${id}`);
  const [show, setShow] = useState("all");
  const [closing, setClosing] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [form, setForm] = useState({ status: "present", reason: "" });
  const expires = data.data?.code?.expires_at, { mutate } = data;
  useEffect(() => { if (!expires) return; const t = setTimeout(() => void mutate(), Math.max(500, Date.parse(expires) - Date.now() + 150)); return () => clearTimeout(t); }, [expires, mutate]);
  return (
    <Load of={data}>{({ session: s, roster, failures, corrections, code }) => {
      const n = (k: string) => roster.filter((r: any) => r.status === k).length, live = s.status === "open";
      return (
        <>
          <PageHeader title={s.subject} sub={`${s.class_group}, ${s.room}, ${fmtDate(s.date, { weekday: "long", day: "numeric", month: "long" })}, ${s.start_time} to ${s.end_time}`}>
            <a href={`/api/sessions/${id}/export`} className="inline-flex h-10 items-center gap-2 rounded-ctl bg-raised px-4 text-sm font-medium ring-1 ring-line ring-inset hover:bg-line/70"><Download className="size-4" />Export CSV</a>
            {live && <Button variant="danger" icon={Square} onClick={() => setClosing(true)}>Close session</Button>}
          </PageHeader>
          <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-5"><Stat label="Present" value={n("present")} tone="var(--color-present)" /><Stat label="Late" value={n("late")} tone="var(--color-late)" /><Stat label="Absent" value={n("absent")} tone="var(--color-absent)" /><Stat label="Not marked yet" value={n("unmarked")} /><Stat label={live ? "Closes in" : "Session"} value={live ? <Left until={s.closes_at} /> : "Closed"} /></div>
          <div className={`grid items-start gap-4 ${live || failures.length || corrections.length ? "xl:grid-cols-[1fr_340px]" : ""}`}>
            <Card pad={false}>
              <div className="p-4"><Tabs label="Show" value={show} onChange={setShow} options={[["all", `All ${roster.length}`], ["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["unmarked", "Not marked"]]} /></div>
              <Table<any> key={show} page={60} rows={roster.filter((r: any) => show === "all" || r.status === show).map((r: any) => ({ ...r, id: r.student_id }))} empty={<Empty title="No students in this list" />} cols={[
                { head: "Student", cell: (r) => <>{r.name}<span className="block text-xs text-mute">{r.student_number}</span></> }, { head: "Status", cell: (r) => <Word of={r.status} /> },
                { head: "Check", hide: true, cell: (r) => r.verification_status === "not_marked" ? <span className="text-mute">None</span> : <Word of={r.verification_status} /> }, { head: "Time", hide: true, cell: (r) => r.marked_at ? fmtTime(r.marked_at) : "" },
                { head: "Action", right: true, cell: (r) => <Button size="sm" variant="ghost" onClick={() => { setEdit(r); setForm({ status: r.status === "present" ? "absent" : "present", reason: "" }); }}>Correct</Button> }]} />
            </Card>
            <div className="space-y-4">
              {live && code && <Card title="Room code" action={<Badge>{me.data?.settings.require_session_code ? "Required" : "Optional"}</Badge>}><Qr path={`/student/attendance?session=${id}&code=${code.code}`} size={220} /><p className="mt-4 text-center font-mono text-3xl font-semibold tracking-[0.25em]">{code.code}</p><p className="mt-2 text-center text-xs text-mute">Changes every 30 seconds. Scanning it opens this class on the student&apos;s phone.</p></Card>}
              {corrections.length > 0 && <Card title="Needs your check" pad={false}><Corrections items={corrections} /></Card>}
              {failures.length > 0 && <Card title={plural(failures.length, "failed check")} pad={false}><ul className="max-h-80 divide-y divide-line/50 overflow-y-auto">{failures.map((f: any) => <li key={f.id} className="px-5 py-3 text-sm"><p className="flex items-center justify-between gap-2"><span className="font-medium">{f.name}</span><span className="text-xs text-mute">{fmtTime(f.created_at)}</span></p><p className="mt-0.5 text-xs text-soft">{f.reason}</p>{f.simulated && <span className="mt-1.5 inline-block"><DemoTag /></span>}</li>)}</ul></Card>}
            </div>
          </div>
          <ActionDialog open={closing} onClose={() => setClosing(false)} title="Close this session?" label="Close session" danger done="Session closed." action={() => api(`/sessions/${id}/close`, { method: "POST" })}><p>{n("unmarked") ? `${plural(n("unmarked"), "student")} who ${n("unmarked") === 1 ? "has" : "have"} not checked in will be marked absent. You can still correct records afterwards.` : "Everyone has checked in."}</p></ActionDialog>
          <ActionDialog open={!!edit} onClose={() => setEdit(null)} title={`Correct ${edit?.name ?? ""}`} label="Save correction" done="Attendance corrected." action={() => api(`/sessions/${id}/records`, { body: { student_id: edit.student_id, ...form } })}>
            <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} options={[["present", "Present"], ["late", "Late"], ["absent", "Absent"]]} />
            <Textarea label="Reason" required minLength={3} maxLength={300} hint="Saved with your name in the audit log" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </ActionDialog>
        </>);
    }}</Load>
  );
}
