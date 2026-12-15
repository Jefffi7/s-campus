"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Week } from "@/components/teaching";
import { ActionDialog, Button, Card, Input, inputCls, Load, PageHeader, Select, NumberInput } from "@/components/ui";
import { api, DAYS, useApi, useMe, useTwin, type Entry } from "@/lib/client";
type Form = { id?: string; classroom_id: string; teacher_id: string; class_group_id: string; subject: string; day_of_week: number; start_time: string; end_time: string };
export default function Page() {
  const me = useMe(), data = useApi<Entry[]>("/timetable"), teachers = useApi<any[]>("/teachers"), groups = useApi<any[]>("/class-groups"), twin = useTwin();
  const [g, setG] = useState("");
  const [f, set] = useState<Form | null>(null);
  const [gone, setGone] = useState<Form | null>(null);
  const [ng, setNg] = useState<{ name: string; department: string; semester: number } | null>(null);
  const group = g || groups.data?.[0]?.id || "";
  return (
    <>
      <PageHeader title="Timetable" sub="Attendance only opens for classes listed here. Double bookings are refused."><Button onClick={() => setNg({ name: "", department: "", semester: 1 })}>New class group</Button><Button variant="primary" icon={Plus} onClick={() => set({ classroom_id: "", teacher_id: "", class_group_id: group, subject: "", day_of_week: 1, start_time: "09:00", end_time: "10:00" })}>Add class</Button></PageHeader>
      <Load of={data}>{(t) => (
        <Card pad={false}><div className="p-4 sm:w-72"><select aria-label="Class group" className={inputCls} value={group} onChange={(e) => setG(e.target.value)}>{groups.data?.map((x) => <option key={x.id} value={x.id}>{x.name}, {x.department}</option>)}</select></div>
          <Week entries={t.filter((e) => e.class_group_id === group)} today={me.data?.now.scheduleDow} show={(e) => <button type="button" onClick={() => set({ id: e.id, classroom_id: e.classroom_id, teacher_id: e.teacher_id, class_group_id: e.class_group_id, subject: e.subject, day_of_week: e.day_of_week, start_time: e.start_time, end_time: e.end_time })} className="w-full rounded-ctl border-l-2 border-blue bg-raised p-2.5 text-left text-xs hover:bg-line/70"><span className="tnum block text-mute">{e.start_time} to {e.end_time}</span><span className="mt-0.5 block text-[13px] font-medium">{e.subject}</span><span className="block text-mute">{e.teacher}</span><span className="block text-mute">{e.room}</span></button>} /></Card>)}</Load>
      <ActionDialog open={!!f} onClose={() => set(null)} title={f?.id ? "Edit class" : "Add class"} label="Save" done="Timetable saved." action={() => { const { id, ...body } = f!; return api(id ? `/timetable/${id}` : "/timetable", { method: id ? "PATCH" : "POST", body }); }}>
        {f && <><Input label="Subject" required minLength={2} maxLength={80} value={f.subject} onChange={(e) => set({ ...f, subject: e.target.value })} />
          <div className="grid grid-cols-2 gap-3"><Select label="Class group" required placeholder="Choose" value={f.class_group_id} onChange={(e) => set({ ...f, class_group_id: e.target.value })} options={(groups.data ?? []).map((x) => [x.id, x.name])} /><Select label="Teacher" required placeholder="Choose" value={f.teacher_id} onChange={(e) => set({ ...f, teacher_id: e.target.value })} options={(teachers.data ?? []).map((x) => [x.id, x.name])} /><Select label="Room" required placeholder="Choose" value={f.classroom_id} onChange={(e) => set({ ...f, classroom_id: e.target.value })} options={(twin.data?.rooms ?? []).filter((r) => r.available || r.id === f.classroom_id).map((r) => [r.id, r.name])} /><Select label="Day" value={f.day_of_week} onChange={(e) => set({ ...f, day_of_week: +e.target.value })} options={DAYS.slice(1).map((d, i) => [i + 1, d])} /><Input label="Starts" type="time" required value={f.start_time} onChange={(e) => set({ ...f, start_time: e.target.value })} /><Input label="Ends" type="time" required value={f.end_time} onChange={(e) => set({ ...f, end_time: e.target.value })} /></div>
          {f.id && <button type="button" className="text-bad hover:underline" onClick={() => { setGone(f); set(null); }}>Remove this class</button>}</>}
      </ActionDialog>
      <ActionDialog open={!!gone} onClose={() => setGone(null)} title="Remove this class?" label="Remove" danger done="Class removed." action={() => api(`/timetable/${gone!.id}`, { method: "DELETE" })}><p>{gone?.subject} on {DAYS[gone?.day_of_week ?? 1]}. A class that already has attendance records cannot be removed.</p></ActionDialog>
      <ActionDialog open={!!ng} onClose={() => setNg(null)} title="New class group" label="Create" done="Class group created." action={() => api("/class-groups", { body: ng })}>{ng && <><Input label="Name" required minLength={2} maxLength={20} placeholder="For example CSE-5B" value={ng.name} onChange={(e) => setNg({ ...ng, name: e.target.value })} /><Input label="Department" required minLength={2} maxLength={60} value={ng.department} onChange={(e) => setNg({ ...ng, department: e.target.value })} /><NumberInput label="Semester" required min={1} max={12} value={ng.semester} onValue={(semester) => setNg({ ...ng, semester })} /></>}</ActionDialog>
    </>
  );
}
