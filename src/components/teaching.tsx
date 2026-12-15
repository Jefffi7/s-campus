"use client";
import { CalendarX, Play, Radio } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, DAYS, fmtDate, type Entry } from "@/lib/client";
import { ActionDialog, Badge, Button, Empty, LinkButton, Textarea, useAction, Word, toast } from "./ui";

export type TeacherClass = Entry & { session_id: string | null; session_status: "open" | "closed" | null; closes_at: string | null; marked: number; enrolled: number };
export function TodayClasses({ classes }: { classes: TeacherClass[] }) {
  const router = useRouter();
  const { run, busy } = useAction();
  const start = async (id: string) => { await run(async () => { try { const s = await api("/sessions", { body: { timetable_id: id } }); router.push(`/teacher/attendance/${s.id}`); } catch (e) { toast((e as Error).message, true); } }); };
  if (!classes.length) return <Empty icon={CalendarX} title="No classes today" />;
  return (
    <ul className="day-path pb-2">{classes.map((c) => (
      <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
        <div className="tnum w-14 shrink-0 text-sm"><p className="font-medium">{c.start_time}</p><p className="text-mute">{c.end_time}</p></div>
        <i className={`relative z-10 -ml-1 size-3.5 shrink-0 rounded-full border-[3px] border-panel ring-2 ${c.session_status === "open" ? "bg-gold ring-gold" : c.session_status ? "bg-ok ring-ok" : "bg-[#d3c3aa] ring-[#d3c3aa]"}`} aria-hidden />
        <div className="min-w-36 flex-1"><p className="font-medium">{c.subject}</p><p className="text-sm text-mute">{c.class_group}, {c.room}</p></div>
        {c.session_status && <span className="tnum text-sm text-soft">{c.marked} of {c.enrolled} in</span>}
        {c.session_status === "open" ? <LinkButton href={`/teacher/attendance/${c.session_id}`} variant="primary" size="sm" icon={Radio}>Live session</LinkButton>
          : c.session_status === "closed" ? <><LinkButton href={`/teacher/attendance/${c.session_id}`} size="sm">View record</LinkButton><Button size="sm" variant="ghost" disabled={busy} onClick={() => start(c.id)}>Reopen</Button></>
          : <Button size="sm" icon={Play} disabled={busy} onClick={() => start(c.id)}>Start attendance</Button>}
      </li>))}</ul>
  );
}
export type Correction = { id: string; kind: string; student: string; student_number: string; subject: string; date: string; start_time: string; current_status: string | null; requested_status: string; reason: string; status: string; decision_note: string | null; decided_by_name: string | null; location_passed: boolean | null };
export function Corrections({ items, empty = "Nothing is waiting for you" }: { items: Correction[]; empty?: string }) {
  const [open, setOpen] = useState<{ c: Correction; approve: boolean } | null>(null);
  const [note, setNote] = useState("");
  if (!items.length) return <Empty title={empty} />;
  return (
    <>
      <ul className="divide-y divide-line/50">{items.map((c) => (
        <li key={c.id} className="px-5 py-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2"><p><span className="font-medium">{c.student}</span> <span className="text-mute">{c.student_number}</span><span className="block text-xs text-mute">{c.subject}, {fmtDate(c.date)} at {c.start_time}</span></p>{c.kind === "manual_verification" ? <Badge tone="violet">Manual verification</Badge> : <Badge tone="blue">Correction</Badge>}</div>
          <p className="mt-2 text-soft">{c.reason}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-mute">{c.current_status && <>Now <Word of={c.current_status} /></>}Asking for <Word of={c.requested_status} />{c.kind === "manual_verification" && (c.location_passed === null ? "No location check" : c.location_passed ? "Location check passed" : "Location check failed")}</p>
          {c.status === "pending" ? <div className="mt-3 flex gap-2"><Button size="sm" variant="primary" onClick={() => { setNote(""); setOpen({ c, approve: true }); }}>Approve</Button><Button size="sm" onClick={() => { setNote(""); setOpen({ c, approve: false }); }}>Reject</Button></div>
            : <p className="mt-2 flex items-center gap-2 text-xs text-mute"><Word of={c.status} />{c.decided_by_name && `by ${c.decided_by_name}`}{c.decision_note && `: ${c.decision_note}`}</p>}
        </li>))}</ul>
      <ActionDialog open={!!open} onClose={() => setOpen(null)} title={open?.approve ? "Approve this request?" : "Reject this request?"} label={open?.approve ? "Approve" : "Reject"} danger={!open?.approve} done={open?.approve ? "Attendance updated." : "Request rejected."} action={() => api(`/corrections/${open!.c.id}/decide`, { body: { approve: open!.approve, note } })}>
        <p>{open?.approve ? <>{open.c.student} will be marked {open.c.requested_status}. Only approve if you know they were there. The change is kept in the audit log.</> : "The student will see your reason."}</p>
        <Textarea label={open?.approve ? "Note (optional)" : "Reason"} required={!open?.approve} minLength={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </ActionDialog>
    </>
  );
}
export function Week({ entries, today, show }: { entries: Entry[]; today?: number; show: (e: Entry) => React.ReactNode }) {
  const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => d < 6 || entries.some((e) => e.day_of_week === d));
  return (
    <div className="overflow-x-auto"><div className="grid min-w-[860px] gap-px bg-line/40" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>{days.map((d) => (
      <div key={d} className="min-h-40 bg-panel p-3"><h3 className={`mb-3 text-sm font-medium ${d === today ? "text-blue-lift" : "text-mute"}`}>{DAYS[d]}{d === today && " (today)"}</h3><div className="space-y-2">{entries.filter((e) => e.day_of_week === d).map((e) => <div key={e.id}>{show(e)}</div>)}</div></div>))}</div></div>
  );
}
