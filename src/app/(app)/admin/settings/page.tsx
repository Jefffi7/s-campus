"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSWRConfig } from "swr";
import { ActionDialog, Button, Card, Input, LinkButton, Load, NumberInput, PageHeader, Toggle, useAction } from "@/components/ui";
import { api, useMe, type Me } from "@/lib/client";
function View({ me }: { me: Me }) {
  const s = me.settings;
  const [f, set] = useState({ timezone: s.timezone, open_early_min: s.open_early_min, late_after_min: s.late_after_min, window_min: s.window_min, threshold_pct: s.threshold_pct, max_accuracy_m: s.max_accuracy_m, require_session_code: s.require_session_code });
  const { run, busy, error } = useAction();
  const { mutate } = useSWRConfig(), router = useRouter();
  const [demo, setDemo] = useState(false), [reset, setReset] = useState(false), [word, setWord] = useState("");
  const num = (k: "open_early_min" | "late_after_min" | "window_min" | "threshold_pct" | "max_accuracy_m", label: string, hint: string, min: number, max: number) => <NumberInput label={label} hint={hint} required min={min} max={max} value={f[k]} onValue={(n) => set({ ...f, [k]: n })} />;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card title="Attendance rules"><form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void run(() => api("/settings", { method: "PATCH", body: f }), "Rules saved."); }}>
        <div className="grid gap-5 sm:grid-cols-2">{num("open_early_min", "Open early (minutes)", "How long before class a session can start", 0, 60)}{num("late_after_min", "Late after (minutes)", "Check-ins after this count as late", 0, 120)}{num("window_min", "Session length (minutes)", "Then it closes and the rest are absent", 5, 240)}{num("threshold_pct", "Minimum attendance (%)", "Students below this get a warning", 0, 100)}{num("max_accuracy_m", "GPS accuracy limit (metres)", "Vaguer readings are refused", 10, 5000)}<Input label="Time zone" required value={f.timezone} onChange={(e) => set({ ...f, timezone: e.target.value })} hint="For example Asia/Kolkata" /></div>
        <Toggle label="Require the room code" hint="Students must also enter or scan the changing code on the teacher's screen. This makes faked locations much less useful." checked={f.require_session_code} onChange={(v) => set({ ...f, require_session_code: v })} />
        {error && <p role="alert" className="rounded-ctl bg-short/10 px-3 py-2 text-sm text-bad">{error}</p>}
        <Button type="submit" variant="primary" busy={busy}>Save rules</Button></form></Card>
      <div className="space-y-4">
        <Card title="Campus boundary"><p className="text-sm text-mute">{s.latitude}, {s.longitude}. Radius {s.radius_m} m.</p><LinkButton href="/admin/campus" size="sm" className="mt-3">Edit on the map</LinkButton></Card>
        <Card title="Demo mode"><Toggle label={s.demo_mode ? "Demo mode is on" : "Demo mode is off"} hint={s.demo_mode ? "Location and face checks are simulated, and one-click demo accounts work." : "Real GPS is used. With no face provider connected, teachers confirm identity by hand."} checked={s.demo_mode} onChange={() => setDemo(true)} />
          {s.demo_mode && <div className="mt-5 border-t border-line/60 pt-4"><p className="text-sm font-medium">Reset sample data</p><p className="mt-1 mb-3 text-[13px] text-mute">Puts every record back to the starting point, for a fresh demonstration.</p><Button size="sm" variant="danger" onClick={() => { setWord(""); setReset(true); }}>Reset sample data</Button></div>}</Card>
      </div>
      <ActionDialog open={demo} onClose={() => setDemo(false)} title={s.demo_mode ? "Turn demo mode off?" : "Turn demo mode on?"} label={s.demo_mode ? "Turn off" : "Turn on"} done="Demo mode changed." action={() => api("/settings", { method: "PATCH", body: { demo_mode: !s.demo_mode } })}><p>{s.demo_mode ? "All demo accounts stop working and are signed out. Attendance will use real GPS, only during class hours. Sample records stay until you remove them." : "Anyone who can open this site will be able to sign in to the demo accounts, including the demo administrator. Real location checks stop. Do not do this on a college's live system."}</p></ActionDialog>
      <ActionDialog open={reset} onClose={() => setReset(false)} title="Reset sample data?" label="Delete everything and reset" danger disabled={word !== "RESET"} action={async () => { await api("/demo/reset", { body: { confirm: word } }); await mutate(() => true, undefined, { revalidate: false }); router.replace("/login"); }}><p>This deletes every record, including accounts, rooms and reports you added. It cannot be undone, and you will be signed out.</p><Input label="Type RESET to confirm" required autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} /></ActionDialog>
    </div>
  );
}
export default function Page() { const me = useMe(); return <><PageHeader title="Settings" /><Load of={me}>{(m) => <View me={m} />}</Load></>; }
