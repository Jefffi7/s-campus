import type { Q } from "./db.ts";
import { describePlans, engineInput, loadTwin } from "./resources.ts";
import { findNeeds, planNeeds } from "../lib/exchange.ts";

export type Insight = { id: string; level: "critical" | "warning" | "opportunity" | "info"; area: "resources" | "maintenance" | "attendance"; title: string; detail: string; room_id?: string; href?: string };
const s = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const item = (n: number, name: string) => `${n} ${name.toLowerCase()}${n === 1 ? "" : name.endsWith("ch") ? "es" : "s"}`;

/** Rule-based. Every line is computed from current rows, so an empty campus gives an empty list. */
export async function insights(q: Q, role: string): Promise<Insight[]> {
  const twin = await loadTwin(q);
  const { places, lines } = engineInput(twin);
  const plans = describePlans(twin, planNeeds(findNeeds(lines, places), lines, places));
  const out: Insight[] = [];
  const admin = role === "admin";
  const short = twin.rooms.filter((r: any) => r.available && r.shortage > 0);
  if (short.length)
    out.push({ id: "short", level: "warning", area: "resources", title: `${s(short.length, "room")} ${short.length === 1 ? "is" : "are"} short of something`, detail: short.map((r: any) => r.name).join(", ") });

  const solved = plans.filter((p) => p.remaining === 0 && p.moves.length);
  const avoid = plans.reduce((n, p) => n + p.covered, 0);
  if (solved.length)
    out.push({ id: "solve", level: "opportunity", area: "resources", title: `Transfers could fix ${solved.length} of ${s(plans.length, "shortage")} without buying anything`, detail: `${s(avoid, "item")} already on campus would cover them.`, href: admin ? "/admin/exchange" : undefined });
  for (const p of plans) {
    if (p.moves.length)
      out.push({ id: `plan-${p.classroom.id}-${p.resource_id}`, level: "opportunity", area: "resources", room_id: p.classroom.id, title: `${p.classroom.name} needs ${item(p.quantity, p.resource)}`,
        detail: `${p.moves.map((m) => `${m.source.name} can give ${m.quantity}`).join(", ")}.${p.remaining ? ` That still leaves ${p.remaining} to buy or repair.` : ""}`, href: admin ? "/admin/exchange" : undefined });
    else
      out.push({ id: `buy-${p.classroom.id}-${p.resource_id}`, level: "warning", area: "resources", room_id: p.classroom.id, title: `${p.classroom.name} needs ${item(p.quantity, p.resource)} and no room has any spare`, detail: "This one needs a repair or a purchase." });
  }
  const used = new Set(plans.flatMap((p) => p.moves.map((m) => m.source_id + m.resource_id)));
  for (const r of twin.rooms as any[])
    for (const l of r.inventory)
      if (l.surplus >= 2 && !used.has(r.id + l.resource_id))
        out.push({ id: `idle-${l.id}`, level: "info", area: "resources", room_id: r.id, title: `${r.name} has ${item(l.surplus, l.name)} it does not need`, detail: "Nobody is short of these right now, so they are free to lend or store." });

  const reports = await q(`select m.id, m.code, m.status, m.confirmed, m.quantity, m.classroom_id, c.name as room, r.name as item, extract(day from now() - m.created_at)::int as days
    from maintenance_reports m join classrooms c on c.id = m.classroom_id join resources r on r.id = m.resource_id where m.status <> 'resolved' order by m.created_at`);
  for (const m of reports)
    out.push({ id: `mnt-${m.id}`, level: m.confirmed ? "critical" : "warning", area: "maintenance", room_id: m.classroom_id,
      title: m.confirmed ? `${item(m.quantity, m.item)} out of service in ${m.room}` : `Damage reported in ${m.room}: ${m.item.toLowerCase()}`,
      detail: `${m.code}, ${m.days ? `open for ${s(m.days, "day")}` : "reported today"}. ${m.confirmed ? "Not counted as working stock." : "Waiting for an administrator to confirm it."}`, href: admin ? "/admin/maintenance" : undefined });

  const low = await q(`select g.name as class_group, t.subject, count(*)::int as total, round(100.0 * count(*) filter (where r.attendance_status <> 'absent') / count(*))::int as pct
    from attendance_records r join attendance_sessions a on a.id = r.session_id and a.status = 'closed' and a.session_date > current_date - 28 join timetables t on t.id = a.timetable_id join class_groups g on g.id = t.class_group_id
    group by 1, 2 having count(*) >= 20 and 100.0 * count(*) filter (where r.attendance_status <> 'absent') / count(*) < (select threshold_pct + 5 from settings) order by pct`);
  for (const l of low)
    out.push({ id: `att-${l.class_group}-${l.subject}`, level: "warning", area: "attendance", title: `${l.class_group} attendance in ${l.subject} is ${l.pct}%`, detail: "Measured over the last four weeks." });
  const rank = { critical: 0, opportunity: 1, warning: 2, info: 3 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
