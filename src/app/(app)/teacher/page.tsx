"use client";
import { Radio, ScanFace } from "lucide-react";
import Link from "next/link";
import { cap, hello, Notes, spell } from "@/components/home";
import { ReportList, type Report } from "@/components/report-list";
import { summary } from "@/components/twin/floor-plan";
import { Corrections, TodayClasses, type Correction, type TeacherClass } from "@/components/teaching";
import { Card, Empty, LinkButton, Load, PageHeader, RoomBadge, Skeleton, Word } from "@/components/ui";
import { DAYS, fmtDate, pct, plural, useApi, useMe, useTwin } from "@/lib/client";

type T = { total: number; present: number; late: number; absent: number };
export type TeacherOverview = { now: { date: string; scheduleDow: number; substituted: boolean }; classes: TeacherClass[]; groups: (T & { id: string; name: string; subject: string; enrolled: number })[]; assigned_rooms: string[]; at_risk: (T & { id: string; name: string; student_number: string; class_group: string; subject: string })[] };
export default function Page() {
  const me = useMe(), data = useApi<TeacherOverview>("/teacher/overview"), twin = useTwin();
  const corrections = useApi<Correction[]>("/corrections"), requests = useApi<any[]>("/requests"), reports = useApi<Report[]>("/maintenance");
  return (
    <Load of={data}>{(d) => {
      const sum = d.groups.reduce((a, g) => ({ total: a.total + g.total, present: a.present + g.present, late: a.late + g.late }), { total: 0, present: 0, late: 0 });
      const rooms = twin.data?.rooms.filter((r) => d.assigned_rooms.includes(r.id)) ?? [], trouble = rooms.filter((r) => r.flags.shortage || r.flags.maintenance);
      const waiting = corrections.data?.filter((c) => c.status === "pending") ?? [], p = pct(sum);
      const live = d.classes.find((c) => c.session_status === "open"), next = d.classes.find((c) => !c.session_status && c.start_time >= me.data!.now.time), risk = [...new Set(d.at_risk.map((s) => s.name))];
      return (
        <>
          <PageHeader greeting title={hello(me.data!.user.name, me.data!.now.time)} sub={<>{d.classes.length ? `You teach ${spell(d.classes.length)} ${d.classes.length === 1 ? "class" : "classes"} today.` : "You have no classes today."} {live ? `${live.subject} is taking attendance now.` : next ? `${next.subject} is next, at ${next.start_time} in ${next.room}.` : d.classes.length ? "Your teaching day is done." : ""}{d.now.substituted && ` Demo mode shows ${DAYS[d.now.scheduleDow]}'s timetable on Sundays.`}</>}>
            {live ? <LinkButton size="lg" variant="primary" icon={Radio} href={`/teacher/attendance/${live.session_id}`}>Go to live session</LinkButton> : <LinkButton size="lg" variant="primary" icon={ScanFace} href="/teacher/attendance">Take attendance</LinkButton>}
          </PageHeader>
          <Notes items={[
            { figure: cap(spell(waiting.length)), text: waiting.length === 1 ? `${waiting[0].student} asked you to look at their attendance.` : waiting.length ? "students asked you to look at their attendance." : "attendance requests. You are all caught up.", href: "/teacher/attendance", action: waiting.length ? "Reply" : "See attendance" },
            { figure: cap(spell(risk.length)), text: risk.length === 1 ? `${risk[0]} has fallen below ${me.data!.settings.threshold_pct}% and may need a word.` : risk.length ? `students have fallen below ${me.data!.settings.threshold_pct}% and may need a word.` : `students below ${me.data!.settings.threshold_pct}%. Everyone is keeping up.`, href: "/teacher/classes", action: "See classes" },
            { figure: cap(spell(trouble.length)), text: trouble.length ? `of your rooms ${trouble.length === 1 ? "has" : "have"} something missing or broken.` : "problems in your rooms.", href: "/teacher/resources", action: "Check rooms" },
            { figure: p === null ? "None" : `${p}%`, text: p === null ? "attendance recorded yet." : "of your students turned up over the last weeks.", href: "/teacher/classes", action: "See the pattern" },
          ]} />
          <div className="grid items-start gap-5 xl:grid-cols-[1.4fr_1fr]">
            <div className="space-y-4">
              <Card title={`Your ${fmtDate(d.now.date, { weekday: "long" })}`} pad={false}><TodayClasses classes={d.classes} /></Card>
              <Card title="Attendance requests" pad={false}><Load of={corrections} skeleton={<Skeleton className="m-5 h-24" />}>{() => <Corrections items={waiting.slice(0, 4)} />}</Load></Card>
            </div>
            <div className="space-y-4">
              <Card title="Your rooms" pad={false} action={<LinkButton size="sm" variant="ghost" href="/teacher/resources">All rooms</LinkButton>}>
                {rooms.length ? <ul className="divide-y divide-line/50">{[...trouble, ...rooms.filter((r) => !trouble.includes(r))].slice(0, 6).map((r) => <li key={r.id}><Link href={`/campus/room/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-raised/50"><span><span className="font-medium">{r.name}</span><span className="block text-xs text-mute">{summary(r)}</span></span><RoomBadge status={r.status} /></Link></li>)}</ul> : <Empty title="No rooms assigned" />}
              </Card>
              <Card title="Your resource requests" pad={false} action={<LinkButton size="sm" variant="ghost" href="/teacher/requests">New request</LinkButton>}>
                {requests.data?.length ? <ul className="divide-y divide-line/50">{requests.data.slice(0, 4).map((r) => <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span>{plural(r.quantity, r.resource.toLowerCase())}<span className="block text-xs text-mute">{r.room}</span></span><Word of={r.status} /></li>)}</ul> : <Empty title="No requests yet" />}
              </Card>
              <Card title="Open maintenance" pad={false} action={<LinkButton size="sm" variant="ghost" href="/teacher/maintenance">Report</LinkButton>}><ReportList reports={(reports.data ?? []).filter((r) => r.status !== "resolved" && d.assigned_rooms.includes(r.classroom_id)).slice(0, 3)} empty="No open issues in your rooms" /></Card>
            </div>
          </div>
        </>);
    }}</Load>
  );
}
