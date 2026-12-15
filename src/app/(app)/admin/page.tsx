"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { ATT_LEGEND, AttendanceBars, ChartLegend, RankBars } from "@/components/charts";
import type { Plan } from "@/components/forms/request-form";
import { cap, hello, Notes, spell } from "@/components/home";
import { InsightList, type Insight } from "@/components/insights";
import { Card, LinkButton, Load, PageHeader, Skeleton, Word } from "@/components/ui";
import { fmtDate, pct, plural, useApi, useMe, useTwin, type Twin } from "@/lib/client";

const CampusScene = dynamic(() => import("@/components/twin/campus-scene"), { ssr: false, loading: () => <Skeleton className="h-full rounded-none" /> });
export type Tally = { total: number; present: number; late: number; absent: number };
export type Analytics = { totals: Record<"buildings" | "classrooms" | "students" | "teachers" | "inactive_users" | "pending_requests" | "pending_transfers" | "open_reports" | "moved" | "open_sessions", number>; weeks: (Tally & { week: string })[]; groups: (Tally & { name: string })[]; subjects: (Tally & { name: string })[]; weekdays: (Tally & { day_of_week: number })[]; verification: { name: string; total: number }[]; maintenance: { name: string; total: number }[]; at_risk: (Tally & { id: string; name: string; student_number: string; class_group: string })[] };
/** Share of owned items that are working and needed: idle and broken stock both lower it. */
export function utilisation(twin: Twin) {
  const cats = new Map<string, { used: number; owned: number }>();
  for (const l of twin.rooms.flatMap((r) => r.inventory)) {
    const c = cats.get(l.category) ?? { used: 0, owned: 0 };
    c.used += Math.min(l.working, l.required); c.owned += l.quantity;
    cats.set(l.category, c);
  }
  return [...cats].map(([name, c]) => ({ name, value: c.owned ? Math.round((100 * c.used) / c.owned) : 0, ...c })).sort((a, b) => b.value - a.value);
}
export default function Page() {
  const me = useMe(), data = useApi<Analytics>("/admin/analytics"), twin = useTwin(), insights = useApi<Insight[]>("/insights"), plans = useApi<Plan[]>("/exchange"), requests = useApi<any[]>("/requests"), router = useRouter();
  const flows = useMemo(() => (plans.data ?? []).flatMap((p) => p.moves.map((m) => ({ from: m.source_id, to: p.classroom.id }))), [plans.data]);
  return (
    <Load of={data}>{({ totals: t, weeks, groups }) => {
      const rooms = twin.data?.rooms ?? [], all = weeks.reduce((a, w) => ({ total: a.total + w.total, present: a.present + w.present, late: a.late + w.late }), { total: 0, present: 0, late: 0 });
      const pending = requests.data?.filter((r) => r.status === "pending") ?? [], util = twin.data ? utilisation(twin.data) : [];
      const used = util.reduce((n, c) => n + c.used, 0), owned = util.reduce((n, c) => n + c.owned, 0);
      const short = rooms.filter((r) => r.available).reduce((n, r) => n + r.shortage, 0), spare = rooms.reduce((n, r) => n + r.surplus, 0);
      return (
        <>
          <PageHeader greeting title={hello(me.data!.user.name, me.data!.now.time)} sub={<>{t.open_sessions ? `${cap(spell(t.open_sessions))} ${t.open_sessions === 1 ? "class is" : "classes are"} taking attendance right now.` : "No class is taking attendance right now."} {pct(all) !== null && `Over the last eight weeks, ${pct(all)}% of students turned up.`}</>}>
            <LinkButton href="/admin/exchange" variant="primary" size="lg">Review transfers</LinkButton>
          </PageHeader>
          <Notes items={[
            { figure: short, text: short ? `items are missing across ${plural(rooms.filter((r) => r.available && r.shortage).length, "room")}, while ${spare} sit unused elsewhere.` : "items missing. Every room has what it needs.", href: "/admin/exchange", action: short ? "Move things around" : "See the exchange" },
            { figure: cap(spell(t.pending_requests + t.pending_transfers)), text: t.pending_requests + t.pending_transfers === 1 ? "decision is waiting for you." : "decisions are waiting for you.", href: "/admin/transfers", action: "Decide" },
            { figure: cap(spell(t.open_reports)), text: t.open_reports === 1 ? "thing is being repaired or waiting for it." : "things are being repaired or waiting for it.", href: "/admin/maintenance", action: "Follow up" },
            { figure: owned ? `${Math.round((100 * used) / owned)}%` : "None", text: owned ? `of everything you own is in use. ${plural(owned - used, "item")} idle or broken.` : "equipment recorded yet.", href: "/admin/analytics", action: "See the numbers" },
          ]} />
          <section className="relative mb-5 h-[420px] overflow-hidden rounded-card border border-line/70 bg-base">
            {twin.data ? <CampusScene twin={twin.data} flows={flows} onBuilding={(id) => router.push(`/campus?building=${id}&floor=1`)} /> : <Skeleton className="h-full rounded-none" />}
            <dl className="pointer-events-none absolute inset-x-4 top-4 flex flex-wrap gap-x-8 gap-y-2">{[["Buildings", t.buildings], ["Classrooms and labs", t.classrooms], ["Students", t.students], ["Teachers", t.teachers], ["Live sessions", t.open_sessions]].map(([k, v]) => <div key={k}><dt className="text-xs text-soft">{k}</dt><dd className="text-2xl font-semibold">{v}</dd></div>)}</dl>
            <LinkButton href="/campus" size="sm" className="absolute right-4 bottom-4">Open digital twin</LinkButton>
          </section>
          <div className="grid items-start gap-4 xl:grid-cols-[1.3fr_1fr]">
            <div className="space-y-4">
              <Card title="Worth knowing" pad={false} action={<LinkButton href="/admin/intelligence" size="sm" variant="ghost">See all</LinkButton>}><Load of={insights} skeleton={<Skeleton className="m-5 h-60" />}>{(i) => <InsightList items={i.slice(0, 6)} />}</Load></Card>
              <Card title="Check-ins by week" action={<ChartLegend items={ATT_LEGEND} />}><AttendanceBars data={weeks.map((w) => ({ ...w, name: fmtDate(w.week, { day: "numeric", month: "short" }) }))} /></Card>
            </div>
            <div className="space-y-4">
              <Card title="Waiting for approval" pad={false} action={<LinkButton href="/admin/transfers" size="sm" variant="ghost">Open</LinkButton>}>{pending.length ? <ul className="divide-y divide-line/50">{pending.slice(0, 5).map((r) => <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span><span className="font-medium">{plural(r.quantity, r.resource.toLowerCase())}</span> for {r.room}<span className="block text-xs text-mute">{r.requested_by_name}, {fmtDate(r.created_at)}</span></span><Word of={r.priority} /></li>)}</ul> : <p className="px-5 pb-5 text-sm text-mute">No requests are waiting.</p>}</Card>
              <Card title="Attendance by class"><RankBars unit="%" max={100} data={groups.map((g) => ({ name: g.name, value: pct(g)! }))} /></Card>
              <Card title="Share of items in use"><RankBars unit="%" max={100} data={util} /></Card>
            </div>
          </div>
        </>);
    }}</Load>
  );
}
