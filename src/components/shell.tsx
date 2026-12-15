"use client";
import clsx from "clsx";
import { motion } from "framer-motion";
import { ArrowLeftRight, BarChart3, Boxes, Building2, CalendarDays, ClipboardList, DoorOpen, FlaskConical, Gauge, History, Landmark, LogOut, Map, MapPinned, Menu, PanelLeft, PanelLeftClose, ScanFace, ScrollText, Settings, Sparkles, Truck, Users, Wrench, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSWRConfig } from "swr";
import { api, useMe, type Me } from "@/lib/client";
import { Logo } from "./logo";
import { ErrorState, PageSkeleton } from "./ui";

type Item = [href: string, label: string, icon: LucideIcon];
const NAV: Record<Me["user"]["role"], [string, Item[]][]> = {
  student: [["", [["/student", "Home", Gauge], ["/student/attendance", "Attendance", ScanFace], ["/campus", "Digital twin", Map], ["/student/history", "History", History], ["/overview", "Campus overview", Landmark], ["/resources", "Resources", Boxes], ["/report", "Report an issue", Wrench]]]],
  teacher: [
    ["", [["/teacher", "Dashboard", Gauge], ["/overview", "Campus overview", Landmark], ["/campus", "Digital twin", Map]]],
    ["Teaching", [["/teacher/classes", "Classes", CalendarDays], ["/teacher/attendance", "Attendance", ScanFace]]],
    ["Rooms", [["/teacher/resources", "Classroom resources", Boxes], ["/teacher/requests", "Resource requests", ClipboardList], ["/teacher/maintenance", "Maintenance", Wrench]]],
  ],
  admin: [
    ["", [["/admin", "Dashboard", Gauge], ["/overview", "Campus overview", Landmark], ["/campus", "Digital twin", Map], ["/admin/intelligence", "Campus intelligence", Sparkles], ["/admin/analytics", "Analytics", BarChart3]]],
    ["Resources", [["/admin/exchange", "Resource exchange", ArrowLeftRight], ["/admin/transfers", "Transfer approvals", Truck], ["/admin/inventory", "Inventory", Boxes], ["/admin/maintenance", "Maintenance", Wrench]]],
    ["Campus", [["/admin/campus", "Campus layout", MapPinned], ["/admin/buildings", "Buildings", Building2], ["/admin/classrooms", "Classrooms", DoorOpen], ["/admin/timetable", "Timetable", CalendarDays]]],
    ["System", [["/admin/users", "Users", Users], ["/admin/audit", "Audit log", ScrollText], ["/admin/settings", "Settings", Settings]]],
  ],
};

/** Refetches whatever is on screen when the server says a table changed. Falls back to polling if the stream drops. */
function useLive(on: boolean) {
  const { mutate } = useSWRConfig();
  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => mutate(() => true), 200); };
    const es = new EventSource("/api/events");
    es.onmessage = refresh;
    const poll = setInterval(() => es.readyState !== EventSource.OPEN && refresh(), 20_000);
    return () => { es.close(); clearInterval(poll); clearTimeout(timer); };
  }, [on, mutate]);
}

export function Shell({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const path = usePathname();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [slim, setSlim] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const role = me.data?.user.role;
  const signedOut = me.error?.status === 401;
  const area = path.match(/^\/(student|teacher|admin)(\/|$)/)?.[1];
  const wrongArea = !!role && !!area && area !== role;
  useLive(!!role && !signedOut);
  useEffect(() => setSlim(localStorage.getItem("ciq-slim") === "1"), []);
  useEffect(() => setDrawer(false), [path]);
  useEffect(() => {
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(path + window.location.search)}`);
    else if (wrongArea) router.replace(`/${role}`);
  }, [signedOut, wrongArea, role, path, router]);

  if (me.error && !signedOut && !me.data) return <main className="mx-auto max-w-lg p-8"><ErrorState error={me.error} retry={() => me.mutate()} /></main>;
  if (!me.data || signedOut || wrongArea) return <main className="shell-bg min-h-dvh p-8"><PageSkeleton /></main>;
  const { user, settings } = me.data;
  const groups = NAV[user.role];
  const signOut = async () => { await api("/auth/logout", { method: "POST" }); await mutate(() => true, undefined, { revalidate: false }); router.replace("/login"); };
  const toggle = () => { localStorage.setItem("ciq-slim", slim ? "0" : "1"); setSlim(!slim); };
  const active = (href: string) => (href === `/${user.role}` ? path === href : path.startsWith(href));

  const nav = (compact: boolean) => (
    <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map(([title, items]) => (
        <div key={title}>
          {title && !compact && <p className="mb-1.5 px-3 text-xs text-mute">{title}</p>}
          <ul className="space-y-0.5">{items.map(([href, label, Icon]) => (
            <li key={href}><Link href={href} title={compact ? label : undefined} aria-current={active(href) ? "page" : undefined} className={clsx("flex h-9 items-center gap-3 rounded-ctl px-3 text-sm transition-colors", compact && "justify-center", active(href) ? "bg-gold-lift font-semibold text-[#22324a]" : "text-soft hover:bg-raised hover:text-ink")}>
              <Icon className={"size-[17px] shrink-0"} />{compact ? <span className="sr-only">{label}</span> : label}</Link></li>))}</ul>
        </div>))}
    </nav>
  );
  const account = (compact: boolean) => (
    <div className="flex items-center gap-1 border-t border-line/60 p-3">
      <Link href="/profile" title="Profile and privacy" className={clsx("flex min-w-0 flex-1 items-center gap-3 rounded-ctl p-2 hover:bg-raised", compact && "justify-center")}>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold-lift/20 text-[13px] font-semibold text-gold-lift" aria-hidden>{user.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>{compact ? <span className="sr-only">Profile and privacy</span> : <span className="min-w-0"><span className="block truncate text-sm font-medium">{user.name}</span><span className="block text-xs text-mute capitalize">{user.role}</span></span>}
      </Link>
      {!compact && <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out" className="rounded-ctl p-2.5 text-mute hover:bg-raised hover:text-ink"><LogOut className="size-4" /></button>}
    </div>
  );

  return (
    <div className="shell-bg flex min-h-dvh">
      <a href="#content" className="sr-only z-50 rounded-ctl bg-navy px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <aside className={clsx("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line/60 on-navy transition-[width] duration-200 lg:flex", slim ? "w-[68px]" : "w-64")}>
        <div className={clsx("flex h-20 items-center border-b border-line/60 px-4", slim ? "justify-center" : "justify-between")}>
          {!slim && <Link href={`/${user.role}`}><Logo /></Link>}
          <button type="button" onClick={toggle} aria-label={slim ? "Expand sidebar" : "Collapse sidebar"} className="rounded-lg p-2 text-mute hover:bg-raised hover:text-ink">{slim ? <PanelLeft className="size-4" /> : <PanelLeftClose className="size-4" />}</button>
        </div>
        {nav(slim)}{account(slim)}
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} transition={{ duration: 0.2 }} className="relative flex h-full w-72 flex-col border-r border-line on-navy">
            <div className="flex h-16 items-center justify-between px-5"><Logo /><button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="p-2 text-mute"><X className="size-5" /></button></div>{nav(false)}{account(false)}
          </motion.aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="on-navy flex h-16 items-center justify-between border-b border-line/60 px-4 lg:hidden">
          <Link href={`/${user.role}`}><Logo /></Link>
          <button type="button" aria-label="Open menu" onClick={() => setDrawer(true)} className="p-2 text-soft"><Menu className="size-5" /></button>
        </header>
        {settings.demo_mode && <p className="flex items-center justify-center gap-2 border-b border-line bg-raised px-4 py-2 text-[13px] text-sim"><FlaskConical className="size-3.5 shrink-0" /><span><b className="font-semibold">Demo mode.</b> Sample data. Location and face checks are simulated, not real verification.</span></p>}
        <main id="content" className={clsx("flex-1 px-4 pt-6 sm:px-6 lg:px-8", user.role === "student" ? "pb-28 lg:pb-10" : "pb-10")}>
          <motion.div key={path} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className="mx-auto max-w-[1400px]">{children}</motion.div>
        </main>
      </div>
      {user.role === "student" && (
        <nav aria-label="Quick access" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line on-navy pb-[env(safe-area-inset-bottom)] lg:hidden">
          {groups[0][1].slice(0, 4).map(([href, label, Icon]) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={clsx("flex flex-col items-center gap-1 py-2.5 text-[11px]", active(href) ? "text-blue-lift" : "text-mute")}><Icon className="size-5" />{label}</Link>)}
        </nav>
      )}
    </div>
  );
}
