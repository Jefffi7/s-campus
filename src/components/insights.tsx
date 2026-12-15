"use client";
import { ArrowLeftRight, CircleAlert, Info, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Empty } from "./ui";
export type Insight = { id: string; level: "critical" | "warning" | "opportunity" | "info"; area: string; title: string; detail: string; room_id?: string; href?: string };
export const LEVEL = { critical: ["Out of service", CircleAlert, "#d8434f"], opportunity: ["Can be solved now", ArrowLeftRight, "#6b46c1"], warning: ["Needs attention", TriangleAlert, "#c9610f"], info: ["Good to know", Info, "#1f57a8"] } as const;
export function InsightList({ items }: { items: Insight[] }) {
  if (!items.length) return <Empty title="Nothing to report">S.Campus found no shortages, idle stock or open issues.</Empty>;
  return (
    <ul className="divide-y divide-line/50">{items.map((i) => {
      const [label, Icon, color] = LEVEL[i.level];
      return (
        <li key={i.id} className="flex gap-3.5 px-5 py-3.5 text-sm"><Icon className="mt-0.5 size-4 shrink-0" style={{ color }} aria-label={label} /><div className="min-w-0 flex-1"><p className="font-medium">{i.title}</p><p className="mt-0.5 text-mute">{i.detail}</p></div>
          <span className="flex shrink-0 flex-col items-end gap-1 text-[13px]">{i.href && <Link href={i.href} className="text-blue-lift hover:underline">Resolve</Link>}{i.room_id && <Link href={`/campus/room/${i.room_id}`} className="text-blue-lift hover:underline">See room</Link>}</span></li>);
    })}</ul>
  );
}
