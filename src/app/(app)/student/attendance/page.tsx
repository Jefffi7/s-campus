"use client";
import { CalendarX } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AttendanceFlow, type ClassToday } from "@/components/attendance-flow";
import { ClassRow } from "@/components/class-row";
import { Card, Empty, Load, Meter, Modal, PageHeader, PageSkeleton } from "@/components/ui";
import { DAYS, fmtDate, pct, useApi, useMe } from "@/lib/client";

function Clock({ tz }: { tz: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  return <span className="tnum">{now?.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: tz }) ?? "--:--:--"}</span>;
}
type Tally = { total: number; present: number; late: number; absent: number };
export type Overview = { now: { date: string; dow: number; scheduleDow: number; substituted: boolean }; classes: ClassToday[]; overall: Tally; subjects: (Tally & { subject: string })[]; months: (Tally & { month: string })[]; records: any[] };

function View() {
  const me = useMe(), data = useApi<Overview>("/student/overview");
  const sp = useSearchParams(), router = useRouter();
  const [active, setActive] = useState<ClassToday | null>(null);
  const linked = sp.get("session");
  useEffect(() => {
    const c = linked && data.data?.classes.find((x) => x.session_id === linked && x.session_status === "open" && !x.attendance_status);
    if (c) setActive((a) => a ?? c);
  }, [linked, data.data]);
  const close = () => { setActive(null); if (linked) router.replace("/student/attendance"); };
  return (
    <Load of={data}>{(d) => {
      const p = pct(d.overall), min = me.data!.settings.threshold_pct;
      return (
        <>
          <PageHeader title="Attendance" sub={<>{fmtDate(d.now.date, { weekday: "long", day: "numeric", month: "long" })}, <Clock tz={me.data!.settings.timezone} /></>} />
          <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
            <Card title="Today's classes" pad={false}>
              {d.now.substituted && <p className="px-5 pb-2 text-[13px] text-sim">There are no Sunday classes, so demo mode shows {DAYS[d.now.scheduleDow]}&apos;s timetable.</p>}
              {d.classes.length ? <ul className="day-path pb-2">{d.classes.map((c) => <ClassRow key={c.id} c={c} onMark={setActive} />)}</ul> : <Empty icon={CalendarX} title="No classes today" />}
            </Card>
            <Card title="Your attendance">
              <p className="text-4xl font-semibold">{p === null ? "No data" : `${p}%`}</p>
              <p className={`mt-1 text-sm ${p !== null && p < min ? "text-bad" : "text-mute"}`}>{p !== null && p < min ? `Below the ${min}% minimum` : `The minimum is ${min}%`}</p>
              <ul className="mt-5 space-y-4">{d.subjects.map((s) => { const v = pct(s)!; return <li key={s.subject}><div className="mb-1.5 flex justify-between gap-2 text-sm"><span className="truncate">{s.subject}</span><span className={`tnum ${v < min ? "text-bad" : "text-soft"}`}>{v}%</span></div><Meter value={v} mark={min} color={v < min ? "var(--color-absent)" : undefined} /></li>; })}</ul>
            </Card>
          </div>
          <Modal open={!!active} onClose={close} title={active ? `${active.subject}, ${active.room}` : ""}>{active && <AttendanceFlow key={active.session_id} cls={active} me={me.data!} code={sp.get("code") ?? ""} onClose={close} />}</Modal>
        </>);
    }}</Load>
  );
}
export default function Page() { return <Suspense fallback={<PageSkeleton />}><View /></Suspense>; }
