"use client";
import { Wrench } from "lucide-react";
import Link from "next/link";
import { fmtDate, plural } from "@/lib/client";
import { Empty, Word } from "./ui";
export type Report = { id: string; code: string; classroom_id: string; resource_id: string; room: string; building: string; floor: number; resource: string; quantity: number; description: string; status: string; confirmed: boolean; image_id: string | null; assigned_to: string | null; outcome: string | null; resolution_note: string | null; reported_by: string; reported_by_name: string; created_at: string };
export const OUTCOME: Record<string, string> = { repaired: "Repaired", retired: "Retired from use", dismissed: "No fault found" };
export function ReportList({ reports, empty }: { reports: Report[]; empty: string }) {
  if (!reports.length) return <Empty icon={Wrench} title={empty} />;
  return (
    <ul className="divide-y divide-line/50">{reports.map((r) => (
      <li key={r.id} className="px-5 py-3.5 text-sm">
        <div className="flex items-start justify-between gap-3"><p className="font-medium">{plural(r.quantity, r.resource.toLowerCase())} in <Link href={`/campus/room/${r.classroom_id}`} className="text-blue-lift hover:underline">{r.room}</Link></p><Word of={r.status} /></div>
        <p className="mt-1 text-soft">{r.description}</p>
        <p className="mt-1 text-xs text-mute">{r.code}, {fmtDate(r.created_at)} by {r.reported_by_name}{r.assigned_to && `, assigned to ${r.assigned_to}`}{r.outcome && `, ${OUTCOME[r.outcome].toLowerCase()}`}{r.resolution_note && `: ${r.resolution_note}`}{r.image_id && <>, <a className="text-blue-lift hover:underline" href={`/api/images/${r.image_id}`} target="_blank" rel="noreferrer">view photo</a></>}</p>
      </li>))}</ul>
  );
}
