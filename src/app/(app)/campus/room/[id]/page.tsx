"use client";
import { ArrowLeft, DoorOpen, Pencil, QrCode, Wrench } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ReportForm } from "@/components/forms/report-form";
import { Qr } from "@/components/qr";
import { Badge, Button, Card, Empty, LinkButton, Load, Modal, PageHeader, RoomBadge, Skeleton, Tabs } from "@/components/ui";
import { DAYS, KIND, ordinal, useApi, useMe, useTwin, type Entry, type Line, type Room } from "@/lib/client";

const ClassroomScene = dynamic(() => import("@/components/twin/classroom-scene"), { ssr: false, loading: () => <Skeleton className="h-full rounded-none" /> });

const Gap = ({ l }: { l: Line }) => l.shortage ? <Badge tone="red">Short {l.shortage}</Badge> : l.surplus ? <Badge tone="yellow">{l.surplus} spare</Badge> : l.damaged + l.maintenance ? <Badge tone="orange">{l.damaged + l.maintenance} out of service</Badge> : <Badge tone="green">Enough</Badge>;

function View({ room, rooms }: { room: Room; rooms: Room[] }) {
  const me = useMe();
  const timetable = useApi<Entry[]>("/timetable");
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<"items" | "timetable" | "about">("items");
  const [reporting, setReporting] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const line = room.inventory.find((l) => l.id === sel);
  const admin = me.data?.user.role === "admin";
  const day = me.data?.now.scheduleDow;
  const today = timetable.data?.filter((t) => t.classroom_id === room.id && t.day_of_week === day) ?? [];
  const now = me.data?.now.time ?? "";
  const current = today.find((t) => t.start_time <= now && now < t.end_time);
  return (
    <>
      <PageHeader title={room.name} sub={<span className="flex flex-wrap items-center gap-2"><Link href={`/campus?building=${room.building_id}&floor=${room.floor}`} className="text-blue-lift hover:underline">{room.building}</Link>{ordinal(room.floor)} floor, {KIND[room.kind].toLowerCase()} <RoomBadge status={room.status} /></span>}>
        <LinkButton href={`/campus?building=${room.building_id}&floor=${room.floor}`} icon={ArrowLeft}>Floor plan</LinkButton>
        {me.data?.user.role !== "student" && <Button icon={QrCode} onClick={() => setQr(true)}>Door QR</Button>}
        {admin && <LinkButton href={`/admin/inventory?room=${room.id}`} icon={Pencil}>Edit inventory</LinkButton>}
        <Button variant="primary" icon={Wrench} onClick={() => setReporting(line?.id ?? "")}>Report a problem</Button>
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="h-[56dvh] min-h-[380px] overflow-hidden rounded-card border border-line/70 xl:h-[calc(100dvh-14rem)] xl:min-h-[560px]">
          {room.inventory.length ? <ClassroomScene room={room} selected={sel} onSelect={setSel} /> : <Empty icon={DoorOpen} title="This room is empty">Nothing is recorded in its inventory.{admin && " Add items from the inventory page."}</Empty>}
        </div>
        <div className="space-y-4">
          {line && (
            <Card title={line.name} action={<Gap l={line} />}>
              <dl className="grid grid-cols-3 gap-3 text-sm">{[["Required", line.required], ["Usable", line.usable], ["Spare", line.surplus], ["Damaged", line.damaged], ["In repair", line.maintenance], ["Reserved", line.reserved]].map(([k, v]) => <div key={k}><dt className="text-xs text-mute">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>)}</dl>
              {line.unavailable > 0 && <p className="mt-2 text-[13px] text-mute">{line.unavailable} unavailable.</p>}
              {line.incoming > 0 && <p className="mt-2 text-[13px] text-blue-lift">{line.incoming} on the way in a pending transfer.</p>}
              {line.open_reports > 0 && <p className="mt-2 text-[13px] text-warn">{line.open_reports} open maintenance report{line.open_reports > 1 && "s"}.</p>}
              <div className="mt-3 flex items-center justify-between text-xs text-mute"><span>{line.code}, updated {new Date(line.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span><Button size="sm" variant="ghost" onClick={() => setReporting(line.id)}>Report</Button></div>
            </Card>
          )}
          <Card pad={false}>
            <div className="p-4 pb-2"><Tabs label="Room details" value={tab} onChange={setTab} options={[["items", "Inventory"], ["timetable", "Today"], ["about", "About"]]} /></div>
            {tab === "items" && (room.inventory.length ? (
              <ul className="pb-2">{room.inventory.map((l) => (
                <li key={l.id}><button type="button" aria-pressed={sel === l.id} onClick={() => setSel(sel === l.id ? null : l.id)} className={`flex w-full items-center gap-3 px-5 py-2.5 text-left text-sm hover:bg-raised/60 ${sel === l.id ? "bg-raised" : ""}`}><span className="min-w-0 flex-1"><span className="font-medium">{l.name}</span><span className="tnum block text-xs text-mute">{l.usable} usable, {l.required} required</span></span><Gap l={l} /></button></li>))}</ul>
            ) : <Empty title="No items recorded" />)}
            {tab === "timetable" && (today.length ? (
              <ul className="pb-3">{today.map((t) => <li key={t.id} className="flex gap-4 px-5 py-2.5 text-sm"><span className="tnum w-24 shrink-0 text-mute">{t.start_time} to {t.end_time}</span><span><span className="font-medium">{t.subject}</span>{current?.id === t.id && <span className="ml-2"><Badge tone="blue">Now</Badge></span>}<span className="block text-xs text-mute">{t.class_group}, {t.teacher}</span></span></li>)}</ul>
            ) : <Empty title={`No classes here ${day ? `on ${DAYS[day]}` : "today"}`} />)}
            {tab === "about" && (
              <dl className="space-y-2.5 px-5 pt-2 pb-5 text-sm">{[["Building", room.building], ["Floor", room.floor], ["Type", KIND[room.kind]], ["Capacity", `${room.capacity} people`], ["Department", room.department || "None"], ["In use", current ? `${current.subject}, until ${current.end_time}` : "Free now"], ["Open issues", room.reports || "None"], ...(room.available ? [] : [["Closed", room.unavailable_reason || "Yes"]])].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-mute">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
            )}
          </Card>
        </div>
      </div>
      <Modal open={reporting !== null} onClose={() => setReporting(null)} title={`Report a problem in ${room.name}`}><ReportForm rooms={rooms} room={room.id} line={reporting ?? ""} onDone={() => setReporting(null)} /></Modal>
      <Modal open={qr} onClose={() => setQr(false)} title={`QR code for ${room.name}`}><p className="mb-4 text-sm text-mute">Put this by the door. Scanning it opens this room, so anyone signed in can check it or report a fault.</p><Qr path={`/campus/room/${room.id}`} /></Modal>
    </>
  );
}
export default function Page() {
  const { id } = useParams<{ id: string }>();
  const twin = useTwin();
  return <Load of={twin}>{(t) => { const r = t.rooms.find((x) => x.id === id); return r ? <View key={r.id} room={r} rooms={t.rooms} /> : <Empty icon={DoorOpen} title="This room does not exist"><LinkButton href="/campus" size="sm" className="mt-3">Back to campus</LinkButton></Empty>; }}</Load>;
}
