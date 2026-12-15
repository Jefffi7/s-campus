"use client";
import { BookOpen, ChevronRight, DoorOpen, ExternalLink, FlaskConical, Map, MapPin, Monitor, Presentation, Projector } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Badge, Card, LinkButton, Load, PageHeader, Skeleton } from "@/components/ui";
import { plural, useMe, useTwin, type Twin } from "@/lib/client";
import { COLLEGE } from "@/lib/college";

const CampusScene = dynamic(() => import("@/components/twin/campus-scene"), { ssr: false, loading: () => <Skeleton className="h-full rounded-none" /> });
const KIND: Record<string, string> = { laboratory: "Laboratory", computer_lab: "Computer lab", library: "Library", seminar_hall: "Seminar hall", facility: "Student space" };

function View({ twin, name }: { twin: Twin; name: string }) {
  const router = useRouter(), open = (id: string) => router.push(`/campus?building=${id}&floor=1`);
  const of = (...k: string[]) => twin.rooms.filter((r) => k.includes(r.kind));
  const usable = (item: string) => twin.rooms.flatMap((r) => r.inventory).filter((l) => l.name === item).reduce((n, l) => n + l.usable, 0);
  const rooms = [[DoorOpen, "Classrooms", of("classroom").length], [FlaskConical, "Laboratories", of("laboratory", "computer_lab").length], [BookOpen, "Libraries", of("library").length], [Presentation, "Seminar halls", of("seminar_hall").length], [Monitor, "Working computers", usable("Computer")], [Projector, "Working projectors", usable("Projector")]] as const;
  const reference = name === COLLEGE.name;
  return (
    <>
      <PageHeader title="Campus overview" sub={reference ? COLLEGE.intro : name}><LinkButton href="/campus" variant="primary" icon={Map}>Open digital twin</LinkButton></PageHeader>
      <section className="relative h-[52dvh] min-h-[360px] overflow-hidden rounded-card border border-line/70 shadow-card">
        <CampusScene twin={twin} real onBuilding={open} />
        <p className="pointer-events-none absolute bottom-3 left-3 rounded-ctl bg-panel/90 px-3 py-1.5 text-[13px] text-soft">Drag to look around. Choose a block to go inside.</p>
      </section>
      <div className="my-4 grid gap-4 lg:grid-cols-3">{twin.buildings.map((b) => {
        const rs = twin.rooms.filter((r) => r.building_id === b.id), special = rs.filter((r) => KIND[r.kind]);
        return (
          <button key={b.id} type="button" onClick={() => open(b.id)} className="lift group flex flex-col rounded-card border border-line/70 bg-panel p-5 text-left shadow-card">
            <span className="flex items-center justify-between font-serif text-[22px] font-medium">{b.name}<ChevronRight className="size-5 text-gold transition-transform group-hover:translate-x-1" /></span>
            <span className="mt-1 text-sm text-soft">{b.description}</span>
            <span className="mt-4 mb-3 text-sm font-medium">{plural(b.number_of_floors, "floor")}, {plural(rs.length, "room")}</span>
            {special.length > 0 && <span className="mt-auto flex flex-wrap gap-1.5">{special.map((r) => <Badge key={r.id} tone="blue">{r.name}</Badge>)}</span>}
          </button>);
      })}</div>
      <div className="grid items-start gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Card title="Rooms and equipment right now">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">{rooms.map(([Icon, label, n]) => <div key={label} className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-ctl bg-gold-lift/20 text-gold-text"><Icon className="size-5" strokeWidth={1.7} /></span><div className="flex flex-col-reverse"><dt className="text-[13px] text-mute">{label}</dt><dd className="font-serif text-2xl leading-tight font-medium">{n}</dd></div></div>)}</dl>
        </Card>
        {reference && <Card title="About the college" className="lg:row-span-2">
          <dl className="space-y-3 text-sm">{COLLEGE.facts.map(([k, v]) => <div key={k} className="grid grid-cols-[96px_1fr] gap-3"><dt className="text-mute">{k}</dt><dd className="font-medium">{v}</dd></div>)}<div className="grid grid-cols-[96px_1fr] gap-3"><dt className="text-mute">Clubs</dt><dd className="font-medium">{COLLEGE.clubs.join(", ")}</dd></div></dl>
          <div className="mt-5 flex flex-wrap gap-2"><a href={COLLEGE.map} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-ctl px-3 text-[13px] font-medium ring-1 ring-line ring-inset hover:bg-raised"><MapPin className="size-4" />Find on the map</a><a href={COLLEGE.site} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-ctl px-3 text-[13px] font-medium ring-1 ring-line ring-inset hover:bg-raised"><ExternalLink className="size-4" />College website</a></div>
        </Card>}
        {reference && <Card title="Programmes on the college website" pad={false}><ul className="divide-y divide-line/60">{COLLEGE.programmes.map(([short, full, level]) => <li key={short + full} className="flex items-center gap-4 px-5 py-3 text-sm"><span className="w-14 shrink-0 font-serif text-lg font-medium text-gold-text">{short}</span><span className="flex-1 font-medium">{full}</span><Badge tone={level === "PG" ? "yellow" : "grey"}>{level === "PG" ? "Postgraduate" : "Undergraduate"}</Badge></li>)}</ul></Card>}
      </div>
      {reference && <p className="mt-4 max-w-3xl text-[13px] text-mute">The three blocks are drawn from photographs on the college website. Block names, positions, rooms and equipment are sample data. An administrator can correct them under Buildings and Classrooms.</p>}
    </>
  );
}
export default function Page() {
  const twin = useTwin(), me = useMe();
  return <Load of={twin}>{(t) => <View twin={t} name={me.data?.settings.college_name ?? ""} />}</Load>;
}
