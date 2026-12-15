"use client";
import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { fmtDate } from "@/lib/client";

/** A greeting that fits the time of day at the college. */
export function hello(name: string, time: string) {
  const h = Number(time.slice(0, 2));
  return `Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}, ${name.split(" ")[0]}`;
}
const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const spell = (n: number) => NUMBERS[n] ?? String(n);
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export type Note = { figure: ReactNode; text: ReactNode; href: string; action: string };
const PAPER = ["bg-[#fdf0d2] lg:-rotate-[0.6deg]", "bg-[#f9ded1] lg:rotate-[0.5deg]", "bg-[#e2ebd6] lg:-rotate-[0.4deg]", "bg-[#dfe8ee] lg:rotate-[0.6deg]"];
/** Paper notes pinned under the greeting: the few things worth a look today. */
export const Notes = ({ items }: { items: Note[] }) => (
  <ul className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{items.map((n, i) => (
    <li key={i} className="flex"><Link href={n.href} className={clsx("group relative flex w-full flex-col rounded-[4px] px-5 pt-7 pb-4 shadow-card transition-transform hover:rotate-0", PAPER[i % 4])}>
      <i className="absolute top-2.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-gold shadow-[0_2px_2px_rgb(74_52_30/0.35)]" aria-hidden />
      <span className="font-serif text-[34px] leading-none font-semibold">{n.figure}</span>
      <span className="mt-2 mb-3 text-[15px] leading-snug text-soft">{n.text}</span>
      <span className="mt-auto flex items-center gap-1.5 text-sm font-semibold text-gold-text">{n.action}<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
    </Link></li>))}</ul>
);

const MARK: Record<string, [string, string, string]> = { present: ["P", "Present", "border-present/60 text-present"], late: ["L", "Late", "border-late/70 text-[#8a5f00]"], absent: ["A", "Absent", "border-absent/60 text-absent"] };
/** The last few weeks as stamps in a paper register, oldest first. */
export function Register({ records }: { records: { id: string; date: string; start_time: string; subject: string; attendance_status: string }[] }) {
  const days = new Map<string, typeof records>();
  for (const r of [...records].sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time))) days.set(r.date, [...(days.get(r.date) ?? []), r]);
  return (
    <>
      <ol className="divide-y divide-[#e6dccb]">{[...days].slice(-6).map(([date, list]) => (
        <li key={date} className="flex items-center gap-3 py-2"><span className="w-24 shrink-0 text-sm text-mute">{fmtDate(date, { weekday: "short", day: "numeric", month: "short" })}</span>
          <span className="flex flex-wrap gap-2">{list.map((r, i) => { const [letter, word, tone] = MARK[r.attendance_status]; return <span key={r.id} title={`${r.subject}, ${r.start_time}: ${word}`} className={clsx("grid size-8 place-items-center rounded-full border-2 font-serif text-sm font-bold", i % 2 ? "rotate-6" : "-rotate-6", tone)}><span aria-hidden>{letter}</span><span className="sr-only">{r.subject}: {word}</span></span>; })}</span></li>))}</ol>
      <p className="mt-3 flex flex-wrap gap-x-4 text-[13px] text-mute"><span>P present</span><span>L late</span><span>A absent</span></p>
    </>
  );
}
