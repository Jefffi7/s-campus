"use client";
import { ArrowLeft, ChevronRight } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { FloorPlan, Legend, summary } from "@/components/twin/floor-plan";
import { Button, Card, Load, PageHeader, PageSkeleton, RoomBadge, Skeleton, Tabs } from "@/components/ui";
import { ordinal, plural, useApi, useMe, useTwin, STATUS, type Status, type Twin } from "@/lib/client";

const CampusScene = dynamic(() => import("@/components/twin/campus-scene"), { ssr: false, loading: () => <Skeleton className="h-full rounded-none" /> });

function Explorer({ twin }: { twin: Twin }) {
  const router = useRouter();
  const sp = useSearchParams();
  const me = useMe();
  const admin = me.data?.user.role === "admin";
  const plans = useApi<{ classroom: { id: string }; moves: { source_id: string }[] }[]>(admin ? "/exchange" : null);
  const flows = useMemo(() => (plans.data ?? []).flatMap((p) => p.moves.map((m) => ({ from: m.source_id, to: p.classroom.id }))), [plans.data]);
  const [only, setOnly] = useState<Status | null>(null);
  const b = twin.buildings.find((x) => x.id === sp.get("building"));
  const floor = b ? Math.min(Math.max(Number(sp.get("floor")) || 1, 1), b.number_of_floors) : 1;
  const go = (id: string | null, f = 1) => router.replace(id ? `/campus?building=${id}&floor=${f}` : "/campus", { scroll: false });
  const rooms = b ? twin.rooms.filter((r) => r.building_id === b.id) : twin.rooms;
  const onFloor = rooms.filter((r) => r.floor === floor);
  const open = (id: string) => router.push(`/campus/room/${id}`);
  const total = (f: (r: (typeof rooms)[0]) => number) => rooms.reduce((n, r) => n + f(r), 0);
  return (
    <>
      <PageHeader title={b ? b.name : "Digital twin"} sub={b ? b.description : "Each coloured block is a room, showing what its inventory says right now. Choose a building to open it up."}>
        {b && <Button icon={ArrowLeft} onClick={() => go(null)}>Whole campus</Button>}
      </PageHeader>
      <div className={b ? "grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""}>
        <div className={`relative overflow-hidden rounded-card border border-line/70 bg-base ${b ? "h-[380px] xl:h-auto xl:min-h-[640px]" : "h-[62dvh] min-h-[420px]"}`}>
          <div className="absolute inset-0"><CampusScene twin={twin} building={b?.id} floor={b ? floor : null} only={only} flows={flows} onBuilding={(id) => go(id)} onRoom={(r) => open(r.id)} /></div>
          <div className="absolute inset-x-3 bottom-3"><Legend rooms={rooms} only={only} onOnly={setOnly} /></div>
          {!b && admin && flows.length > 0 && <p className="absolute top-3 left-3 flex items-center gap-2 rounded-ctl bg-base/85 px-3 py-1.5 text-[13px] text-soft"><i className="h-0.5 w-5 rounded bg-violet" />{plural(flows.length, "suggested transfer")}</p>}
        </div>
        {b ? (
          <Card className="min-w-0">
            <dl className="grid grid-cols-3 gap-x-4 gap-y-3 border-b border-line/60 pb-5 sm:grid-cols-6">
              {[["Floors", b.number_of_floors], ["Rooms", rooms.length], ["Usable items", total((r) => r.inventory.reduce((n, l) => n + l.usable, 0))], ["Short", total((r) => r.shortage)], ["Spare", total((r) => r.surplus)], ["Open issues", total((r) => r.reports)]].map(([k, v]) => (
                <div key={k}><dt className="text-xs text-mute">{k}</dt><dd className="mt-0.5 text-xl font-semibold">{v}</dd></div>))}
            </dl>
            <div className="my-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold">{ordinal(floor)} floor</h2>
              <Tabs label="Floor" value={floor} onChange={(f) => go(b.id, f)} options={Array.from({ length: b.number_of_floors }, (_, i) => [i + 1, `Floor ${i + 1}`])} />
            </div>
            <FloorPlan building={b} rooms={onFloor} only={only} onRoom={(r) => open(r.id)} />
            <ul className="mt-4 divide-y divide-line/50">{onFloor.map((r) => (
              <li key={r.id}><button type="button" onClick={() => open(r.id)} className="flex w-full items-center gap-3 rounded-lg py-2.5 text-left text-sm hover:bg-raised/50"><span className="min-w-0 flex-1"><span className="font-medium">{r.name}</span><span className="block text-xs text-mute">{summary(r)}</span></span><RoomBadge status={r.status} /><ChevronRight className="size-4 text-mute" /></button></li>))}</ul>
          </Card>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-3">{twin.buildings.map((x) => {
            const rs = twin.rooms.filter((r) => r.building_id === x.id), bad = rs.filter((r) => r.status === "shortage" || r.status === "maintenance").length;
            return (
              <button key={x.id} type="button" onClick={() => go(x.id)} className="lift rounded-card border border-line/70 bg-panel p-5 text-left shadow-card">
                <span className="flex items-center justify-between font-semibold">{x.name}<ChevronRight className="size-4 text-mute" /></span>
                <span className="mt-1 block text-sm text-mute">{plural(x.number_of_floors, "floor")}, {plural(rs.length, "room")}. {bad ? `${bad} need attention.` : "All in order."}</span>
                <span className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full">{rs.map((r) => <i key={r.id} className="flex-1" style={{ background: STATUS[r.status].color }} />)}</span>
              </button>);
          })}</div>
        )}
      </div>
    </>
  );
}
export default function Page() {
  const twin = useTwin();
  return <Suspense fallback={<PageSkeleton />}><Load of={twin}>{(t) => <Explorer twin={t} />}</Load></Suspense>;
}
