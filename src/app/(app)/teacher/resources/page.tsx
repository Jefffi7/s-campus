"use client";
import Link from "next/link";
import { ResourceExplorer } from "@/components/resource-explorer";
import { summary } from "@/components/twin/floor-plan";
import { LinkButton, Load, PageHeader, RoomBadge } from "@/components/ui";
import { plural, useApi, useTwin } from "@/lib/client";
import type { TeacherOverview } from "../page";
export default function Page() {
  const twin = useTwin(), data = useApi<TeacherOverview>("/teacher/overview");
  return (
    <>
      <PageHeader title="Classroom resources" sub="The rooms you teach in, then everything else on campus."><LinkButton href="/teacher/requests" variant="primary">Request an item</LinkButton></PageHeader>
      <Load of={twin}>{(t) => (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{t.rooms.filter((r) => data.data?.assigned_rooms.includes(r.id)).map((r) => (
            <Link key={r.id} href={`/campus/room/${r.id}`} className="rounded-card border border-line/70 bg-panel p-4 hover:border-blue/60"><span className="flex items-start justify-between gap-2"><b className="font-semibold">{r.name}</b><RoomBadge status={r.status} /></span><span className="mt-1 block text-sm text-mute">{r.building}, {plural(r.inventory.reduce((n, l) => n + l.usable, 0), "usable item")}</span><span className="mt-3 block text-sm text-soft">{summary(r)}</span></Link>))}</div>
          <ResourceExplorer rooms={t.rooms} />
        </>)}</Load>
    </>
  );
}
