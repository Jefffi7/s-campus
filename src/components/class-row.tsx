"use client";
import { fmtTime } from "@/lib/client";
import type { ClassToday } from "./attendance-flow";
import { Badge, Button, Word } from "./ui";

/** One of the student's classes today, with whatever they can do about it right now. */
export function ClassRow({ c, onMark }: { c: ClassToday; onMark: (c: ClassToday) => void }) {
  const open = c.session_status === "open";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <div className="tnum w-14 shrink-0 text-sm"><p className="font-medium">{c.start_time}</p><p className="text-mute">{c.end_time}</p></div>
      <i className={`relative z-10 -ml-1 size-3.5 shrink-0 rounded-full border-[3px] border-panel ring-2 ${open ? "bg-gold ring-gold" : c.attendance_status ? "bg-ok ring-ok" : "bg-[#d3c3aa] ring-[#d3c3aa]"}`} aria-hidden />
      <div className="min-w-36 flex-1"><p className="font-medium">{c.subject}</p><p className="text-sm text-mute">{c.room}, {c.teacher}</p></div>
      {c.attendance_status ? <span className="flex items-center gap-2 pl-[100px] sm:pl-0"><Word of={c.attendance_status} />{c.marked_at && <span className="text-xs text-mute">{fmtTime(c.marked_at)}</span>}</span>
        : open && c.request_status === "pending" ? <Badge tone="yellow">Waiting for teacher</Badge>
        : open ? <div className="pl-[100px] sm:pl-0 sm:text-right"><Button variant="primary" onClick={() => onMark(c)}>Mark attendance</Button><p className="mt-1 text-xs text-mute">Open until {fmtTime(c.closes_at!)}</p></div>
        : c.session_status === "closed" ? <Badge>Closed</Badge>
        : <div className="pl-[100px] sm:pl-0 sm:text-right"><Badge>Not open yet</Badge><p className="mt-1 text-xs text-mute">Your teacher opens it</p></div>}
    </li>
  );
}
