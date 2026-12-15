"use client";
import clsx from "clsx";
import { motion } from "framer-motion";
import { Camera, Check, KeyRound, Loader2, MapPin, QrCode, ScanFace, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { api, fmtTime, type Entry, type Me } from "@/lib/client";
import { openCamera, QrScanner } from "./qr";
import { Button, DemoTag, Input, Textarea, useAction, Word } from "./ui";

export type ClassToday = Entry & { session_id: string | null; session_status: "open" | "closed" | null; late_after: string | null; closes_at: string | null; code: string | null; attendance_status: string | null; verification_status: string | null; marked_at: string | null; request_status: string | null };
type Result = { passed: boolean; reason: string; simulated?: boolean; record?: { code: string; attendance_status: string; marked_at: string; subject: string; room: string; building: string; teacher: string } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Outcome({ r }: { r: Result }) {
  return <p role="status" className={clsx("flex items-start gap-2 rounded-ctl px-3 py-2.5 text-sm", r.passed ? "bg-ok/10 text-good" : "bg-short/10 text-bad")}>{r.passed ? <Check className="mt-0.5 size-4 shrink-0" /> : <X className="mt-0.5 size-4 shrink-0" />}{r.reason}</p>;
}
const position = () => new Promise<GeolocationPosition>((ok, no) => {
  if (!navigator.geolocation) return no(new Error("This browser cannot share a location."));
  navigator.geolocation.getCurrentPosition(ok, (e) => no(new Error(e.code === 1 ? "Location access was blocked. Allow it in your browser's site settings, then try again." : e.code === 3 ? "Finding your location took too long. Move near a window and try again." : "Your device could not find its location.")), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
});

function LocationStep({ session, demo, onPass }: { session: string; demo: boolean; onPass: () => void }) {
  const [busy, setBusy] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const check = async (simulate?: "inside" | "outside") => {
    setBusy(simulate ?? "live"); setRes(null);
    try {
      const c = simulate ? null : (await position()).coords;
      const r = await api<Result>("/attendance/location", { body: { session_id: session, ...(c ? { latitude: c.latitude, longitude: c.longitude, accuracy: c.accuracy } : { simulate }) } });
      setRes(r);
      if (r.passed) { await wait(900); onPass(); }
    } catch (e) { setRes({ passed: false, reason: (e as Error).message }); }
    setBusy("");
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-soft">{demo ? "Choose where the pretend student is standing. Your real location is not read." : "S.Campus compares your position with the campus boundary. GPS is approximate, so this is one check among several."}</p>
      {demo ? <div className="flex flex-wrap gap-2"><Button variant="primary" icon={MapPin} busy={busy === "inside"} disabled={!!busy} onClick={() => check("inside")}>Simulate on campus</Button><Button busy={busy === "outside"} disabled={!!busy} onClick={() => check("outside")}>Simulate off campus</Button></div>
        : <Button variant="primary" icon={MapPin} busy={!!busy} onClick={() => check()}>Check my location</Button>}
      {res && <Outcome r={res} />}
    </div>
  );
}

function CodeStep({ session, initial, onPass }: { session: string; initial: string; onPass: () => void }) {
  const [code, setCode] = useState(initial);
  const [scan, setScan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const send = async (value: string) => {
    setBusy(true); setRes(null);
    try { const r = await api<Result>("/attendance/code", { body: { session_id: session, code: value } }); setRes(r); if (r.passed) { await wait(700); onPass(); } }
    catch (e) { setRes({ passed: false, reason: (e as Error).message }); }
    setBusy(false);
  };
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void send(code); }}>
      <p className="text-sm text-soft">Your teacher&apos;s screen shows a code that changes every 30 seconds. Scan it or type it in.</p>
      {scan && <QrScanner onText={(t) => { setScan(false); let c = t; try { c = new URL(t).searchParams.get("code") ?? t; } catch {} setCode(c); void send(c); }} />}
      <Input label="Room code" required minLength={6} maxLength={6} autoComplete="off" autoCapitalize="characters" className="font-mono text-lg tracking-[0.3em] uppercase" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
      <div className="flex gap-2"><Button type="submit" variant="primary" busy={busy}>Check code</Button><Button icon={QrCode} onClick={() => setScan(!scan)}>{scan ? "Stop scanning" : "Scan QR"}</Button></div>
      {res && <Outcome r={res} />}
    </form>
  );
}

const CHECKS = ["Camera ready", "Face detected", "Liveness check", "Identity match"];
function FaceStep({ session, me, onDone, onManual }: { session: string; me: Me; onDone: (r: Result) => void; onManual: () => void }) {
  const demo = me.settings.demo_mode, consented = me.student?.consent_status === "given";
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null);
  const [cam, setCam] = useState<"off" | "starting" | "on" | "skipped">("off");
  const [camError, setCamError] = useState("");
  const [stage, setStage] = useState(0);
  const [running, setRunning] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const consent = useAction();
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => stop, []);

  if (!demo)
    return (
      <div className="space-y-4">
        <p className="text-sm text-soft">No face verification provider is connected to this college yet, so S.Campus cannot confirm your identity automatically. Your teacher can verify you instead. Your location result is sent with the request.</p>
        <Button variant="primary" onClick={onManual}>Ask for manual verification</Button>
      </div>
    );
  if (!consented)
    return (
      <div className="space-y-4">
        <p className="text-sm text-soft">Face verification is optional and needs your consent. In demo mode no face is analysed and no picture leaves this device. S.Campus stores only a random token.</p>
        <p className="text-sm text-soft">You can withdraw at any time from your profile, or ask your teacher to verify you by hand.</p>
        {consent.error && <Outcome r={{ passed: false, reason: consent.error }} />}
        <div className="flex flex-wrap gap-2"><Button variant="primary" busy={consent.busy} onClick={() => consent.run(() => api("/consent", { body: { given: true } }))}>I consent</Button><Button onClick={onManual}>Use manual verification</Button></div>
      </div>
    );
  const start = async () => {
    setCam("starting"); setCamError("");
    try {
      const s = await openCamera("user");
      stream.current = s;
      if (!video.current) return stop();
      video.current.srcObject = s;
      await video.current.play().catch(() => {});
      setCam("on"); setStage(1);
    } catch (e) { setCam("off"); setCamError((e as Error).message); }
  };
  const run = async (simulate: "match" | "fail") => {
    setRunning(true); setRes(null); setStage(1);
    try {
      await wait(700); setStage(2); await wait(900); setStage(3); await wait(700);
      const r = await api<Result>("/attendance/identity", { body: { session_id: session, simulate } });
      if (r.passed) { setStage(4); stop(); await wait(600); onDone(r); } else setRes(r);
    } catch (e) { setRes({ passed: false, reason: (e as Error).message }); }
    setRunning(false);
  };
  const ready = cam === "on" || cam === "skipped", failed = !!res && !res.passed;
  return (
    <div className="space-y-4">
      <div className="relative mx-auto aspect-[4/3] max-w-sm overflow-hidden rounded-card border border-line bg-base">
        <video ref={video} muted playsInline className={clsx("h-full w-full -scale-x-100 object-cover", cam !== "on" && "opacity-0")} />
        <div className={clsx("absolute inset-x-[27%] inset-y-[10%] rounded-[50%] border-2 transition-colors", failed ? "border-short" : stage === 4 ? "border-ok" : "border-blue-lift/80")} />
        {running && <i className="absolute inset-x-[27%] h-0.5 bg-blue-lift" style={{ animation: "scan 1.8s ease-in-out infinite" }} />}
        {cam !== "on" && <div className="absolute inset-0 grid place-items-center text-mute"><ScanFace className="size-12" strokeWidth={1.2} /></div>}
        <span className="absolute top-2 left-2"><DemoTag>Simulated check</DemoTag></span>
      </div>
      {!ready && <div className="space-y-3"><p className="text-sm text-soft">Line your face up with the oval. The preview stays on this device and is not recorded or sent.</p><div className="flex flex-wrap gap-2"><Button variant="primary" icon={Camera} busy={cam === "starting"} onClick={start}>Open camera</Button><Button onClick={() => { setCam("skipped"); setStage(0); }}>Continue without a camera</Button></div>{camError && <Outcome r={{ passed: false, reason: camError }} />}</div>}
      {ready && (
        <>
          <ul className="grid grid-cols-2 gap-2 text-sm">{CHECKS.map((c, i) => {
            const skipped = i === 0 && cam === "skipped", done = !skipped && stage > i, now = running && stage === i;
            return <li key={c} className={clsx("flex items-center gap-2 rounded-ctl border px-3 py-2", failed && i === 3 ? "border-short/40 text-bad" : done ? "border-ok/30 text-ink" : "border-line text-mute")}>{failed && i === 3 ? <X className="size-4 text-short" /> : done ? <Check className="size-4 text-ok" /> : now ? <Loader2 className="size-4 animate-spin" /> : <i className="mx-[5px] size-1.5 rounded-full bg-current" />}{failed && i === 3 ? "Verification failed" : skipped ? "Camera skipped" : c}</li>;
          })}</ul>
          {res && <Outcome r={res} />}
          <div className="flex flex-wrap gap-2"><Button variant="primary" icon={ShieldCheck} busy={running} onClick={() => run("match")}>Simulate a match</Button><Button disabled={running} onClick={() => run("fail")}>Simulate a mismatch</Button></div>
        </>
      )}
      <button type="button" onClick={onManual} className="text-sm text-blue-lift hover:underline">Having trouble? Ask your teacher to verify you</button>
    </div>
  );
}

function ManualStep({ session, onDone, onBack }: { session: string; onDone: () => void; onBack: () => void }) {
  const [reason, setReason] = useState("");
  const { run, busy, error } = useAction();
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api("/attendance/manual", { body: { session_id: session, reason } }), "Request sent to your teacher.")) onDone(); }}>
      <p className="text-sm text-soft">Your teacher will see this now and can mark you present after checking in person.</p>
      <Textarea label="Why do you need manual verification?" required minLength={5} maxLength={400} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: my camera is broken" />
      {error && <Outcome r={{ passed: false, reason: error }} />}
      <div className="flex gap-2"><Button type="submit" variant="primary" busy={busy}>Send request</Button><Button variant="ghost" onClick={onBack}>Back</Button></div>
    </form>
  );
}

export function AttendanceFlow({ cls, me, code, onClose }: { cls: ClassToday; me: Me; code: string; onClose: () => void }) {
  const { mutate } = useSWRConfig();
  const demo = me.settings.demo_mode;
  // Fixed when the flow opens, so a settings change elsewhere cannot shift the steps halfway through.
  const [steps] = useState(() => [{ key: "location", label: "Location", icon: MapPin }, ...(me.settings.require_session_code ? [{ key: "code", label: "Room code", icon: KeyRound }] : []), { key: "face", label: "Identity", icon: ScanFace }]);
  const [at, setAt] = useState(0);
  const [manual, setManual] = useState(false);
  const [done, setDone] = useState<Result["record"] | null>(null);
  const [asked, setAsked] = useState(false);
  const session = cls.session_id!;

  if (done)
    return (
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.1 }} className="mx-auto grid size-16 place-items-center rounded-full bg-ok text-base"><Check className="size-8 text-[#07301d]" strokeWidth={3} /></motion.span>
        <h2 className="mt-4 text-xl font-semibold">Attendance successful</h2>
        <dl className="mx-auto mt-5 max-w-sm space-y-2.5 text-left text-sm">
          {[["Student", me.user.name], ["Subject", done.subject], ["Room", `${done.room}, ${done.building}`], ["Location", demo ? <DemoTag key="l">Simulated</DemoTag> : "Verified"], ["Identity", demo ? <DemoTag key="i">Simulated</DemoTag> : "Verified"], ["Time", fmtTime(done.marked_at)], ["Status", <Word key="s" of={done.attendance_status} />], ["Record ID", <span key="r" className="font-mono">{done.code}</span>]].map(([k, v]) => <div key={k as string} className="flex justify-between gap-4 border-b border-line/50 pb-2.5"><dt className="text-mute">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
        </dl>
        <Button variant="primary" className="mt-6" onClick={onClose}>Done</Button>
      </motion.div>
    );
  if (asked) return <div className="py-6 text-center"><h2 className="text-lg font-semibold">Waiting for your teacher</h2><p className="mx-auto mt-2 max-w-xs text-sm text-mute">Your request was sent. Your attendance will show here as soon as it is approved.</p><Button className="mt-5" onClick={onClose}>Close</Button></div>;
  const step = steps[at];
  const next = () => setAt((a) => a + 1);
  return (
    <div>
      <ol className="mb-6 flex items-center">{steps.map((s, i) => (
        <li key={s.key} aria-current={i === at ? "step" : undefined} className={clsx("flex items-center", i > 0 && "flex-1")}>
          {i > 0 && <i className={clsx("mx-3 h-px flex-1", i <= at ? "bg-ok" : "bg-line")} />}
          <span className={clsx("flex items-center gap-2 text-sm", i === at ? "font-medium text-ink" : "text-mute")}><span className={clsx("grid size-8 place-items-center rounded-full", i < at ? "bg-ok/20 text-ok" : i === at ? "bg-blue text-white" : "bg-raised")}>{i < at ? <Check className="size-4" /> : <s.icon className="size-4" />}</span>{s.label}</span>
        </li>))}</ol>
      {manual ? <ManualStep session={session} onBack={() => setManual(false)} onDone={() => setAsked(true)} />
        : step.key === "location" ? <LocationStep session={session} demo={demo} onPass={next} />
        : step.key === "code" ? <CodeStep session={session} initial={code} onPass={next} />
        : <FaceStep session={session} me={me} onManual={() => setManual(true)} onDone={(r) => { setDone(r.record!); void mutate(() => true); }} />}
      {!manual && step.key === "location" && <button type="button" onClick={() => setManual(true)} className="mt-4 text-sm text-blue-lift hover:underline">Cannot share your location? Ask your teacher to verify you</button>}
    </div>
  );
}
