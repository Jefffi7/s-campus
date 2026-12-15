"use client";
import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Inbox, Loader2, X, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useSWRConfig } from "swr";
import { STATUS, type Status } from "@/lib/client";

const VARIANT = {
  primary: "bg-navy text-white hover:bg-[#31445f]",
  secondary: "bg-panel text-ink ring-1 ring-inset ring-line hover:bg-raised",
  ghost: "text-soft hover:bg-raised hover:text-ink",
  danger: "bg-bad text-white hover:bg-[#931c2f]",
};
type Look = { variant?: keyof typeof VARIANT; size?: "sm" | "md" | "lg"; icon?: LucideIcon };
const look = ({ variant = "secondary", size = "md" }: Look) =>
  clsx("inline-flex items-center justify-center gap-2 rounded-ctl font-medium whitespace-nowrap transition-colors disabled:opacity-50", VARIANT[variant],
    size === "sm" ? "h-8 px-3 text-[13px]" : size === "lg" ? "h-12 px-6 text-base" : "h-10 px-4 text-sm");
export function Button({ variant, size, icon: Icon, busy, className, children, ...p }: ComponentProps<"button"> & Look & { busy?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || busy} className={clsx(look({ variant, size }), className)}>{busy ? <Loader2 className="size-4 animate-spin" /> : Icon && <Icon className="size-4 shrink-0" />}{children}</button>;
}
export function LinkButton({ variant, size, icon: Icon, className, children, ...p }: ComponentProps<typeof Link> & Look) {
  return <Link {...p} className={clsx(look({ variant, size }), className)}>{Icon && <Icon className="size-4 shrink-0" />}{children}</Link>;
}

export function Card({ title, action, children, className, pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={clsx("min-w-0 rounded-card border border-line/70 bg-panel shadow-card", className)}>
      {(title || action) && <header className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-5 pt-3"><h2 className="font-serif text-[19px] font-semibold">{title}</h2>{action}</header>}
      <div className={clsx(pad && (title ? "p-5 pt-2" : "p-5"))}>{children}</div>
    </section>
  );
}
/** Every page opens with the same photo. `greeting` gives the dashboards a taller version. */
export function PageHeader({ title, sub, children, greeting }: { title: string; sub?: ReactNode; children?: ReactNode; greeting?: boolean }) {
  useEffect(() => { document.title = `${title} | S.Campus`; }, [title]);
  return (
    <header className={clsx("relative mb-6 overflow-hidden rounded-[22px] bg-[#f1e3cf] md:flex md:items-center", greeting ? "md:min-h-[256px]" : "md:min-h-[176px]")}>
      <div className={clsx("photo-curve relative w-full md:absolute md:inset-y-0 md:right-0 md:h-full md:w-[56%]", greeting ? "h-44" : "h-32")}>
        <Image src="/images/students.jpg" alt="Four students sharing a laptop in front of the college" fill priority sizes="(min-width: 768px) 60vw, 100vw" className="object-cover object-[50%_38%]" />
      </div>
      <div className="relative px-5 pt-4 pb-5 md:w-[47%] md:py-6 md:pl-8">
        <h1 className={clsx("leading-[1.12] font-semibold", greeting ? "text-[34px] lg:text-[44px]" : "text-[28px] lg:text-[36px]")}>{title}</h1>
        {sub && <div className={clsx("mt-2 text-soft", greeting ? "max-w-md text-[16px] leading-relaxed" : "max-w-md text-sm")}>{sub}</div>}
        {children && <div className="mt-4 flex flex-wrap gap-2">{children}</div>}
      </div>
    </header>
  );
}
export function Stat({ label, value, note, href, tone, icon: Icon }: { icon?: LucideIcon; label: string; value: ReactNode; note?: ReactNode; href?: string; tone?: string }) {
  const body = (
    <>
      <p className="flex min-h-8 items-start justify-between gap-2 text-[13px] text-mute"><span className="pt-1">{label}</span>{Icon && <span className="grid size-8 shrink-0 place-items-center rounded-ctl bg-gold-lift/20 text-gold-text"><Icon className="size-4" /></span>}</p>
      <p className="mt-1.5 flex items-center gap-2 font-serif text-[32px] leading-none font-medium">{tone && <i className="size-2.5 rounded-full" style={{ background: tone }} />}{value}</p>
      {note && <p className="mt-2 text-xs text-mute">{note}</p>}
    </>
  );
  const cls = "block rounded-card border border-line/70 bg-panel p-4 shadow-card";
  return href ? <Link href={href} className={cls + " lift"}>{body}</Link> : <div className={cls}>{body}</div>;
}

const TONE = { blue: "bg-blue/15 text-blue-lift", green: "bg-ok/15 text-good", red: "bg-short/15 text-bad", yellow: "bg-extra/15 text-[#7a5800]", orange: "bg-fix/15 text-warn", grey: "bg-off/20 text-soft", violet: "bg-violet/20 text-sim" };
export type Tone = keyof typeof TONE;
export const Badge = ({ tone = "grey", children }: { tone?: Tone; children: ReactNode }) => <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", TONE[tone])}>{children}</span>;
const ROOM_TONE: Record<Status, Tone> = { ok: "green", shortage: "red", surplus: "yellow", maintenance: "orange", unavailable: "grey" };
export const RoomBadge = ({ status }: { status: Status }) => <Badge tone={ROOM_TONE[status]}><i className="size-1.5 rounded-full" style={{ background: STATUS[status].color }} />{STATUS[status].label}</Badge>;
const WORD: Record<string, [string, Tone]> = {
  present: ["Present", "blue"], late: ["Late", "yellow"], absent: ["Absent", "red"], unmarked: ["Not marked", "grey"],
  verified: ["Verified", "green"], simulated: ["Simulated", "violet"], manual: ["Checked by teacher", "blue"], not_marked: ["No check", "grey"],
  pending: ["Pending", "yellow"], approved: ["Approved", "green"], rejected: ["Rejected", "red"], completed: ["Completed", "green"], fulfilled: ["Fulfilled", "green"], partially_fulfilled: ["Partly fulfilled", "orange"],
  reported: ["Reported", "red"], under_review: ["Under review", "yellow"], assigned: ["Assigned", "violet"], in_progress: ["In progress", "orange"], resolved: ["Resolved", "green"],
  open: ["Open", "green"], closed: ["Closed", "grey"], low: ["Low", "grey"], normal: ["Normal", "blue"], high: ["High", "red"],
};
export const Word = ({ of }: { of: string }) => <Badge tone={WORD[of]?.[1]}>{WORD[of]?.[0] ?? of}</Badge>;
export const DemoTag = ({ children = "Simulated" }: { children?: ReactNode }) => <Badge tone="violet">{children}</Badge>;
export const Meter = ({ value, color = "var(--color-blue)", mark }: { value: number; color?: string; mark?: number }) => (
  <div className="relative h-2 rounded-full bg-raised"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, value)}%`, background: color }} />{mark != null && <i className="absolute -top-1 h-4 w-0.5 bg-ink/70" style={{ left: `${mark}%` }} />}</div>
);

export const inputCls = "h-10 w-full rounded-ctl bg-panel px-3 text-sm text-ink ring-1 ring-inset ring-line placeholder:text-mute/80 focus:ring-2 focus:ring-blue focus:outline-none disabled:opacity-60";
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="min-w-0"><label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-soft">{label}</label>{children(id)}{hint && <p className="mt-1.5 text-xs text-mute">{hint}</p>}</div>;
}
export const Input = ({ label, hint, className, ...p }: ComponentProps<"input"> & { label: string; hint?: ReactNode }) => <Field label={label} hint={hint}>{(id) => <input id={id} {...p} className={clsx(inputCls, className)} />}</Field>;
export const NumberInput = ({ value, onValue, ...p }: Omit<ComponentProps<"input">, "value"> & { label: string; hint?: ReactNode; value: number; onValue: (n: number) => void }) =>
  <Input {...p} type="number" inputMode="decimal" value={Number.isNaN(value) ? "" : value} onChange={(e) => onValue(e.target.valueAsNumber)} />;
export const Textarea = ({ label, hint, ...p }: ComponentProps<"textarea"> & { label: string; hint?: ReactNode }) => <Field label={label} hint={hint}>{(id) => <textarea id={id} rows={3} {...p} className={clsx(inputCls, "h-auto py-2.5")} />}</Field>;
export const Select = ({ label, hint, options, placeholder, ...p }: ComponentProps<"select"> & { label: string; hint?: ReactNode; placeholder?: string; options: [string | number, string][] }) =>
  <Field label={label} hint={hint}>{(id) => <select id={id} {...p} className={inputCls}>{placeholder && <option value="">{placeholder}</option>}{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>;
export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="text-sm"><span className="font-medium">{label}</span>{hint && <span className="mt-0.5 block text-[13px] text-mute">{hint}</span>}</label>
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className={clsx("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-blue" : "bg-line")}>
        <span className={clsx("absolute top-1 left-1 size-4 rounded-full bg-white transition-transform", checked && "translate-x-5")} />
      </button>
    </div>
  );
}
export function Tabs<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, ReactNode][]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full gap-1 overflow-x-auto rounded-ctl bg-base p-1 ring-1 ring-line ring-inset">
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={clsx("h-8 shrink-0 rounded-[7px] px-3 text-[13px] font-medium whitespace-nowrap transition-colors", v === value ? "bg-panel text-ink shadow-sm ring-1 ring-line" : "text-mute hover:text-ink")}>{l}</button>)}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div className={clsx("skeleton rounded-card", className)} aria-hidden />;
export const PageSkeleton = () => <div role="status" aria-label="Loading"><Skeleton className="mb-6 h-9 w-64" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="mt-4 h-80" /></div>;
export const Empty = ({ icon: Icon = Inbox, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center px-6 py-12 text-center"><Icon className="size-7 text-mute" strokeWidth={1.5} /><p className="mt-3 font-medium">{title}</p>{children && <div className="mt-1 max-w-sm text-sm text-mute">{children}</div>}</div>
);
export const ErrorState = ({ error, retry }: { error: Error; retry?: () => void }) => (
  <div role="alert" className="flex flex-col items-center rounded-card border border-short/30 bg-short/5 px-6 py-10 text-center"><AlertTriangle className="size-7 text-short" strokeWidth={1.5} /><p className="mt-3 font-medium">This could not be loaded</p><p className="mt-1 text-sm text-soft">{error.message}</p>{retry && <Button className="mt-4" size="sm" onClick={retry}>Try again</Button>}</div>
);
/** Loading, error and ready states for one request. */
export function Load<T>({ of, children, skeleton }: { of: { data?: T; error?: Error; mutate: () => unknown }; children: (d: T) => ReactNode; skeleton?: ReactNode }) {
  if (of.data !== undefined) return <>{children(of.data)}</>;
  if (of.error) return <ErrorState error={of.error} retry={() => of.mutate()} />;
  return <>{skeleton ?? <PageSkeleton />}</>;
}

export type Col<T> = { head: string; cell: (r: T) => ReactNode; right?: boolean; hide?: boolean };
export function Table<T extends { id: string | number }>({ rows, cols, empty, page = 15 }: { rows: T[]; cols: Col<T>[]; empty: ReactNode; page?: number }) {
  const [shown, setShown] = useState(page);
  if (!rows.length) return <>{empty}</>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line/70 bg-base/70 text-left text-xs text-mute">{cols.map((c) => <th key={c.head} className={clsx("px-3 py-2.5 font-medium first:pl-5 last:pr-5 sm:px-5 whitespace-nowrap", c.right && "text-right", c.hide && "hidden md:table-cell")}>{c.head}</th>)}</tr></thead>
          <tbody>{rows.slice(0, shown).map((r) => <tr key={r.id} className="border-b border-line/40 last:border-0 hover:bg-raised/40">{cols.map((c) => <td key={c.head} className={clsx("px-3 py-3 align-middle first:pl-5 last:pr-5 sm:px-5", c.right && "tnum text-right", c.hide && "hidden md:table-cell")}>{c.cell(r)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {rows.length > shown && <div className="border-t border-line/60 p-3 text-center"><Button size="sm" variant="ghost" onClick={() => setShown(shown + page * 2)}>Show more ({rows.length - shown} left)</Button></div>}
    </>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (open && d && !d.open) d.showModal(); }, [open]);
  if (!open) return null;
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onMouseDown={(e) => e.target === ref.current && onClose()} className={clsx("max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-card border border-line bg-panel p-0 text-left whitespace-normal shadow-2xl", wide ? "max-w-2xl" : "max-w-md")}>
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4"><h2 className="text-lg font-semibold">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="-mr-2 rounded-lg p-2 text-mute hover:bg-raised hover:text-ink"><X className="size-4" /></button></div>
        {children}
      </div>
    </dialog>
  );
}
/** A dialog around an action that can fail: shows progress and keeps the error next to the button. */
export function ActionDialog({ open, onClose, title, children, action, label, danger, done, disabled, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; action: () => Promise<unknown>; label: string; danger?: boolean; done?: string; disabled?: boolean; wide?: boolean;
}) {
  const { run, busy, error, clear } = useAction();
  const close = () => { clear(); onClose(); };
  return (
    <Modal open={open} onClose={close} title={title} wide={wide}>
      <form onSubmit={async (e) => { e.preventDefault(); if (await run(action, done)) close(); }}>
        <div className="space-y-4 text-sm text-soft">{children}</div>
        {error && <p role="alert" className="mt-4 rounded-ctl bg-short/10 px-3 py-2 text-sm text-bad">{error}</p>}
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={close}>Cancel</Button><Button type="submit" variant={danger ? "danger" : "primary"} busy={busy} disabled={disabled}>{label}</Button></div>
      </form>
    </Modal>
  );
}
export function useAction() {
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return {
    busy, error, clear: () => setError(null),
    async run(fn: () => Promise<unknown>, done?: string) {
      setBusy(true); setError(null);
      try { await fn(); if (done) toast(done); mutate(() => true); return true; }
      catch (e) { setError((e as Error).message); return false; }
      finally { setBusy(false); }
    },
  };
}

type Note = { id: number; text: string; bad?: boolean };
let push: (n: Note) => void = () => {};
export const toast = (text: string, bad = false) => push({ id: Date.now() + Math.random(), text, bad });
export function Toaster() {
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => { push = (n) => { setNotes((a) => [...a.slice(-2), n]); setTimeout(() => setNotes((a) => a.filter((x) => x.id !== n.id)), n.bad ? 7000 : 4000); }; }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col items-center gap-2 sm:bottom-6">
      <AnimatePresence>{notes.map((n) => (
        <motion.div key={n.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} className="flex max-w-md items-center gap-2.5 rounded-ctl border border-line bg-raised px-4 py-3 text-sm shadow-xl">
          {n.bad ? <AlertTriangle className="size-4 shrink-0 text-short" /> : <CheckCircle2 className="size-4 shrink-0 text-ok" />}{n.text}
        </motion.div>))}</AnimatePresence>
    </div>
  );
}
