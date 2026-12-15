"use client";
import { useState } from "react";
import { Card, Empty, Load, PageHeader, Select, Table } from "@/components/ui";
import { useApi, words } from "@/lib/client";
const show = (v: unknown): string => Array.isArray(v) ? v.map(show).join(" to ") : v && typeof v === "object" ? Object.entries(v).map(([k, x]) => `${words(k).toLowerCase()} ${show(x)}`).join(", ") : String(v);
export default function Page() {
  const [area, setArea] = useState("");
  const data = useApi<any[]>(`/audit?area=${area}`);
  return (
    <>
      <PageHeader title="Audit log" sub="The latest 200 changes. Entries cannot be edited or deleted through S.Campus."><div className="w-52"><Select label="Area" value={area} onChange={(e) => setArea(e.target.value)} options={[["", "Everything"], ...["attendance", "inventory", "transfer", "request", "maintenance", "user", "timetable", "settings", "consent"].map((a): [string, string] => [a, words(a)])]} /></div></PageHeader>
      <Load of={data}>{(rows) => <Card pad={false}><Table key={area} page={40} rows={rows} empty={<Empty title="No changes recorded here" />} cols={[
        { head: "When", cell: (r) => <span className="tnum whitespace-nowrap text-mute">{new Date(r.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span> }, { head: "Who", cell: (r) => r.user_name ?? "System" }, { head: "Action", cell: (r) => <span className="font-medium">{words(r.action)}</span> },
        { head: "Details", hide: true, cell: (r) => <span className="text-soft">{Object.entries(r.details).filter(([, v]) => v !== null && v !== "" && v !== undefined).map(([k, v]) => `${words(k)}: ${show(v)}`).join("; ")}</span> }]} /></Card>}</Load>
    </>
  );
}
