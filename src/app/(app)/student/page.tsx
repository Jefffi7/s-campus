"use client";
import { ArrowRight, CalendarX, Map, ScanFace, TriangleAlert, Wrench } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AttendanceFlow, type ClassToday } from "@/components/attendance-flow";
import { ClassRow } from "@/components/class-row";
import { cap, hello, Register, spell } from "@/components/home";
import { Button, Card, Empty, LinkButton, Load, Modal, PageHeader, Skeleton } from "@/components/ui";
import { fmtDate, pct, plural, useApi, useMe, useTwin } from "@/lib/client";
import type { Overview } from "./attendance/page";

const CampusScene = dynamic(() => import("@/components/twin/campus-scene"), { ssr: false, loading: () => <Skeleton className="h-full rounded-none" /> });
export default function Page() {
  const me = useMe(), data = useApi<Overview>("/student/overview"), twin = useTwin(), router = useRouter();
  const [active, setActive] = useState<ClassToday | null>(null);
  return (
    <Load of={data}>{(d) => {
      const p = pct(d.overall), min = me.data!.settings.threshold_pct, low = d.subjects.filter((s) => pct(s)! < min);
      const later = d.classes.find((c) => !c.attendance_status && c.session_status !== "closed" && c.start_time >= me.data!.now.time);
      const weakest = [...d.subjects].sort((a, b) => pct(a)! - pct(b)!)[0];
      const next = d.classes.find((c) => c.session_status === "open" && !c.attendance_status && c.request_status !== "pending");
      return (
        <>
          <PageHeader greeting title={hello(me.data!.user.name, me.data!.now.time)} sub={<>{d.classes.length ? `${cap(spell(d.classes.length))} ${d.classes.length === 1 ? "class" : "classes"} today.` : "No classes today."} {next ? `${next.subject} is open now in ${next.room}.` : later ? `${later.subject} is next, at ${later.start_time} in ${later.room}.` : d.classes.length ? "Nothing is waiting for you." : "Enjoy the break."}</>}>
            {next ? <Button variant="primary" size="lg" icon={ScanFace} onClick={() => setActive(next)}>Mark attendance</Button> : <LinkButton size="lg" variant="primary" href="/student/attendance" icon={ScanFace}>Open attendance</LinkButton>}
          </PageHeader>
          <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-4">
              <Card title={`Your ${fmtDate(d.now.date, { weekday: "long" })}`} pad={false} action={<span className="text-sm text-mute">{me.data!.student?.class_group}, semester {me.data!.student?.semester}</span>}>{d.classes.length ? <ul className="day-path pb-2">{d.classes.map((c) => <ClassRow key={c.id} c={c} onMark={setActive} />)}</ul> : <Empty icon={CalendarX} title="No classes today" />}</Card>
              <Card title="Your register" action={<Link href="/student/history" className="text-sm font-semibold text-gold-text hover:underline">Full history</Link>}>
                <div className="grid gap-6 sm:grid-cols-[1.35fr_1fr]">{d.records.length ? <div><Register records={d.records} /></div> : <Empty title="No records yet" />}
                  <div className="self-start rounded-card bg-raised p-5"><p className="font-serif text-[46px] leading-none font-semibold">{p === null ? "None" : `${p}%`}</p><p className="mt-1 text-sm text-mute">attended so far</p>
                    <p className="mt-4 text-[15px] leading-relaxed text-soft">{low.length ? <span className="flex items-start gap-1.5 text-warn"><TriangleAlert className="mt-1 size-4 shrink-0" />{low.map((s) => s.subject).join(", ")} {low.length === 1 ? "is" : "are"} below the {min}% you need.</span> : weakest ? `You are above ${min}% in every subject. ${weakest.subject} is the closest to it, at ${pct(weakest)}%.` : "Your first class will show up here."}</p></div></div>
              </Card>
            </div>
            <div className="space-y-4">
              <Card pad={false} title="Find your way">
                <div className="h-64 overflow-hidden">{twin.data ? <CampusScene twin={twin.data} onBuilding={(id) => router.push(`/campus?building=${id}&floor=1`)} /> : <Skeleton className="h-full rounded-none" />}</div>
                <div className="flex items-center justify-between gap-3 p-4"><span className="text-sm text-soft">Choose a building to look inside</span><LinkButton size="sm" href="/campus" icon={Map}>Explore</LinkButton></div>
              </Card>
              {twin.data && (
                <Card title="Useful on campus" action={<Link href="/resources" className="flex items-center gap-1 text-sm text-blue-lift hover:underline">All resources<ArrowRight className="size-3.5" /></Link>}>
                  <ul className="space-y-2.5 text-sm">{["Computer", "Projector", "Microscope"].map((name) => { const ls = twin.data!.rooms.flatMap((r) => r.inventory.filter((l) => l.name === name && l.usable).map(() => r)), n = twin.data!.rooms.flatMap((r) => r.inventory).filter((l) => l.name === name).reduce((a, l) => a + l.usable, 0); return n ? <li key={name} className="flex justify-between"><span>{plural(n, name.toLowerCase())}</span><span className="text-mute">in {plural(ls.length, "room")}</span></li> : null; })}</ul>
                  <LinkButton href="/report" icon={Wrench} size="sm" className="mt-4">Report something broken</LinkButton>
                </Card>
              )}
            </div>
          </div>
          <Modal open={!!active} onClose={() => setActive(null)} title={active ? `${active.subject}, ${active.room}` : ""}>{active && <AttendanceFlow key={active.session_id} cls={active} me={me.data!} code="" onClose={() => setActive(null)} />}</Modal>
        </>);
    }}</Load>
  );
}
