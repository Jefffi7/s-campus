import { findNeeds, planNeeds, shortageOf, surplusOf, usable, type Line, type Place, type Plan } from "../lib/exchange.ts";
import { AppError, audit, type Actor, type Q } from "./db.ts";

export type RoomStatus = "ok" | "shortage" | "surplus" | "maintenance" | "unavailable";

export async function loadTwin(q: Q) {
  const buildings = await q("select * from buildings order by name");
  const rooms = await q(`select r.*, b.name as building, b.code as building_code, b.pos_x as x, b.pos_z as z
    from classrooms r join buildings b on b.id = r.building_id order by b.name, r.floor, r.name`);
  const lines = await q(`select i.id, i.code, i.classroom_id, i.resource_id, r.name, r.category, r.model, i.quantity, i.required_quantity as required, i.working_quantity as working,
      i.damaged_quantity as damaged, i.maintenance_quantity as maintenance, i.unavailable_quantity as unavailable, i.reserved_quantity as reserved, i.updated_at,
      coalesce((select sum(quantity) from resource_transfers t where t.status = 'pending' and t.destination_classroom = i.classroom_id and t.resource_id = i.resource_id), 0)::int as incoming
    from classroom_inventory i join resources r on r.id = i.resource_id order by r.category, r.name`);
  const issues = await q("select * from open_issues");
  const all = lines.map((l) => {
    const issue = issues.find((i) => i.classroom_id === l.classroom_id && i.resource_id === l.resource_id);
    return { ...l, usable: usable(l), surplus: surplusOf(l), shortage: shortageOf(l), open_reports: (issue?.reports ?? 0) as number };
  });
  const outRooms = rooms.map((r) => {
    const inventory = all.filter((l) => l.classroom_id === r.id);
    const sum = (f: (l: any) => number) => inventory.reduce((n, l) => n + f(l), 0);
    const shortage = sum((l) => l.shortage), surplus = sum((l) => l.surplus), outOfService = sum((l) => l.damaged + l.maintenance);
    const reports = issues.filter((i) => i.classroom_id === r.id).reduce((n, i) => n + i.reports, 0);
    const flags = { shortage: shortage > 0, surplus: surplus > 0, maintenance: reports > 0 || outOfService > 0 };
    const status: RoomStatus = !r.available ? "unavailable" : flags.maintenance ? "maintenance" : flags.shortage ? "shortage" : flags.surplus ? "surplus" : "ok";
    return { ...r, inventory, shortage, surplus, reports, out_of_service: outOfService, flags, status };
  });
  return { buildings, rooms: outRooms };
}
export type Twin = Awaited<ReturnType<typeof loadTwin>>;

export function engineInput(twin: Twin) {
  const places: Place[] = twin.rooms.map((r: any) => ({ id: r.id, name: r.name, kind: r.kind, floor: r.floor, available: r.available, building_id: r.building_id, building: r.building, x: r.x, z: r.z }));
  const lines: Line[] = twin.rooms.flatMap((r) => r.inventory as Line[]);
  return { places, lines };
}
export function describePlans(twin: Twin, plans: Plan[]) {
  const room = (id: string) => {
    const r: any = twin.rooms.find((x: any) => x.id === id);
    return { id, name: r.name as string, building: r.building as string, floor: r.floor as number };
  };
  const names = new Map<string, string>(twin.rooms.flatMap((r) => r.inventory.map((l: any) => [l.resource_id, l.name] as [string, string])));
  return plans.map((p) => ({
    classroom: room(p.classroom_id), resource_id: p.resource_id, resource: names.get(p.resource_id) ?? "Item",
    quantity: p.quantity, covered: p.covered, remaining: p.remaining, priority: Math.round(p.priority * 100),
    moves: p.moves.map((m) => ({ ...m, source: room(m.source_id) })),
  }));
}
export async function recommendations(q: Q) {
  const twin = await loadTwin(q);
  const { places, lines } = engineInput(twin);
  return describePlans(twin, planNeeds(findNeeds(lines, places), lines, places));
}
/** Finds sources for one specific ask, whatever the room's recorded shortage is. */
export async function planFor(q: Q, classroomId: string, resourceId: string, quantity: number) {
  const twin = await loadTwin(q);
  const { places, lines } = engineInput(twin);
  if (!places.some((p) => p.id === classroomId)) throw new AppError(404, "Classroom not found.");
  const [resource] = await q("select name from resources where id = $1", [resourceId]);
  if (!resource) throw new AppError(404, "Resource not found.");
  const [plan] = describePlans(twin, planNeeds([{ classroom_id: classroomId, resource_id: resourceId, quantity, priority: 1 }], lines, places));
  return { ...plan, resource: resource.name as string };
}

const lockLine = async (q: Q, room: string, resource: string) =>
  (await q("select * from classroom_inventory where classroom_id = $1 and resource_id = $2 for update", [room, resource]))[0];
const roomName = async (q: Q, id: string) => (await q("select name from classrooms where id = $1", [id]))[0]?.name as string;

type Stock = { code: string; source: string; destination: string; resource: string; quantity: number; reserved: boolean; raiseRequirement: boolean };
async function moveStock(q: Q, actor: Actor, t: Stock) {
  await q("insert into classroom_inventory (classroom_id, resource_id) values ($1,$2) on conflict do nothing", [t.destination, t.resource]);
  // Lock both rows in a stable order so that two approvals cannot deadlock.
  const first = t.source < t.destination;
  const a = await lockLine(q, first ? t.source : t.destination, t.resource);
  const b = await lockLine(q, first ? t.destination : t.source, t.resource);
  const [src, dst] = first ? [a, b] : [b, a];
  const from = await roomName(q, t.source), to = await roomName(q, t.destination);
  const held = t.reserved ? t.quantity : 0;
  if (!src || src.working_quantity - (src.reserved_quantity - held) - t.quantity < src.required_quantity)
    throw new AppError(409, `${from} no longer has ${t.quantity} to spare. Refresh the recommendations.`, "STALE");
  await q("update classroom_inventory set working_quantity = working_quantity - $2::int, reserved_quantity = reserved_quantity - $3::int, updated_at = now() where id = $1", [src.id, t.quantity, held]);
  await q(`update classroom_inventory set working_quantity = working_quantity + $2::int, updated_at = now(),
    required_quantity = case when $3::boolean then greatest(required_quantity, working_quantity + $2::int) else required_quantity end where id = $1`, [dst.id, t.quantity, t.raiseRequirement]);
  await audit(q, actor.id, "inventory.transfer_out", "inventory", src.id, { transfer: t.code, to, from_quantity: src.working_quantity, to_quantity: src.working_quantity - t.quantity });
  await audit(q, actor.id, "inventory.transfer_in", "inventory", dst.id, { transfer: t.code, from, from_quantity: dst.working_quantity, to_quantity: dst.working_quantity + t.quantity });
}

export type TransferInput = { source_id: string; destination_id: string; resource_id: string; quantity: number };
export async function createTransfer(q: Q, actor: Actor, t: TransferInput, opts: { reserve?: boolean; requestId?: string; requestedBy?: string } = {}) {
  if (t.source_id === t.destination_id) throw new AppError(400, "Choose two different rooms.");
  const status = opts.reserve ? "pending" : "completed";
  const [row] = await q(`insert into resource_transfers (request_id, source_classroom, destination_classroom, resource_id, quantity, requested_by, approved_by, status, decided_at)
    values ($1,$2,$3,$4,$5,$6,$7,$8::text::transfer_status, case when $8::text = 'completed' then now() end) returning id, code`,
    [opts.requestId ?? null, t.source_id, t.destination_id, t.resource_id, t.quantity, opts.requestedBy ?? actor.id, opts.reserve ? null : actor.id, status]);
  if (opts.reserve) {
    const src = await lockLine(q, t.source_id, t.resource_id);
    if (!src || src.working_quantity - src.reserved_quantity - t.quantity < src.required_quantity)
      throw new AppError(409, `${await roomName(q, t.source_id)} does not have ${t.quantity} to spare.`, "STALE");
    await q("update classroom_inventory set reserved_quantity = reserved_quantity + $2::int, updated_at = now() where id = $1", [src.id, t.quantity]);
    // The destination needs a row so the twin can show what is on its way.
    await q("insert into classroom_inventory (classroom_id, resource_id) values ($1,$2) on conflict do nothing", [t.destination_id, t.resource_id]);
    await audit(q, actor.id, "inventory.reserved", "inventory", src.id, { transfer: row.code, quantity: t.quantity });
  } else {
    await moveStock(q, actor, { code: row.code, source: t.source_id, destination: t.destination_id, resource: t.resource_id, quantity: t.quantity, reserved: false, raiseRequirement: !!opts.requestId });
    await audit(q, actor.id, "transfer.completed", "transfer", row.id, { code: row.code, quantity: t.quantity });
  }
  return row as { id: string; code: string };
}

export async function decideTransfer(q: Q, actor: Actor, id: string, approve: boolean) {
  const [t] = await q("select * from resource_transfers where id = $1 for update", [id]);
  if (!t) throw new AppError(404, "Transfer not found.");
  if (t.status !== "pending") throw new AppError(409, "This transfer has already been decided.");
  if (approve) await moveStock(q, actor, { code: t.code, source: t.source_classroom, destination: t.destination_classroom, resource: t.resource_id, quantity: t.quantity, reserved: true, raiseRequirement: false });
  else await q("update classroom_inventory set reserved_quantity = reserved_quantity - $3::int, updated_at = now() where classroom_id = $1 and resource_id = $2", [t.source_classroom, t.resource_id, t.quantity]);
  await q("update resource_transfers set status = $2, approved_by = $3, decided_at = now() where id = $1", [id, approve ? "completed" : "rejected", actor.id]);
  await audit(q, actor.id, approve ? "transfer.completed" : "transfer.rejected", "transfer", id, { code: t.code, quantity: t.quantity });
  return { ok: true };
}

export async function decideRequest(q: Q, actor: Actor, id: string, approve: boolean, note: string) {
  const [r] = await q("select * from resource_requests where id = $1 for update", [id]);
  if (!r) throw new AppError(404, "Request not found.");
  if (r.status !== "pending") throw new AppError(409, "This request has already been decided.");
  let status = "rejected", moved = 0;
  if (approve) {
    const plan = await planFor(q, r.classroom_id, r.resource_id, r.quantity);
    if (!plan.moves.length) throw new AppError(409, "No room has any to spare right now. Reject the request or add stock first.");
    for (const m of plan.moves) await createTransfer(q, actor, m, { requestId: id, requestedBy: r.requested_by });
    moved = plan.covered;
    status = plan.remaining ? "partially_fulfilled" : "fulfilled";
  }
  await q("update resource_requests set status = $2, decided_by = $3, decision_note = $4, fulfilled_quantity = $5, decided_at = now() where id = $1", [id, status, actor.id, note || null, moved]);
  await audit(q, actor.id, approve ? "request.approved" : "request.rejected", "resource_request", id, { code: r.code, asked: r.quantity, moved, note });
  return { status, moved };
}

export type ReportPatch = { confirm?: boolean; status?: string; assigned_to?: string; outcome?: "repaired" | "retired" | "dismissed"; note?: string };
export async function updateReport(q: Q, actor: Actor, id: string, p: ReportPatch) {
  const [r] = await q("select * from maintenance_reports where id = $1 for update", [id]);
  if (!r) throw new AppError(404, "Report not found.");
  if (r.status === "resolved") throw new AppError(409, "This report is already resolved.");
  const line = await lockLine(q, r.classroom_id, r.resource_id);
  let { confirmed, status } = r;
  const n = r.quantity as number;
  const shift = { working: 0, damaged: 0, maintenance: 0 };
  // Units held out of service sit under "damaged" until work starts, then under "maintenance".
  const bucket = (s: string) => (s === "in_progress" ? "maintenance" : "damaged") as "maintenance" | "damaged";
  if (p.confirm && !confirmed) {
    shift.working -= n;
    shift[bucket(status)] += n;
    confirmed = true;
  }
  if (p.status && p.status !== status) {
    if (p.status === "resolved") {
      if (!p.outcome) throw new AppError(400, "Choose an outcome: repaired, retired or no fault found.");
      if (confirmed) {
        shift[bucket(status)] -= n;
        if (p.outcome !== "retired") shift.working += n;
      } else if (p.outcome === "retired") shift.working -= n;
      confirmed = false;
    } else if (confirmed) {
      shift[bucket(status)] -= n;
      shift[bucket(p.status)] += n;
    }
    status = p.status;
  }
  if (status === "assigned" && !(p.assigned_to ?? r.assigned_to)) throw new AppError(400, "Say who the work is assigned to.");
  if (shift.working || shift.damaged || shift.maintenance) {
    if (!line) throw new AppError(409, "This item is no longer in the room's inventory.");
    const next = { working: line.working_quantity + shift.working, damaged: line.damaged_quantity + shift.damaged, maintenance: line.maintenance_quantity + shift.maintenance };
    if (next.working < line.reserved_quantity) throw new AppError(409, "Those units are reserved for a transfer or no longer counted as working. Check the inventory first.");
    if (next.damaged < 0 || next.maintenance < 0) throw new AppError(409, "The inventory was changed by hand and no longer matches this report. Correct the room's inventory first.");
    await q("update classroom_inventory set working_quantity = $2, damaged_quantity = $3, maintenance_quantity = $4, updated_at = now() where id = $1", [line.id, next.working, next.damaged, next.maintenance]);
    await audit(q, actor.id, "inventory.condition_changed", "inventory", line.id, { report: r.code, from_quantity: line.working_quantity, to_quantity: next.working });
  }
  await q(`update maintenance_reports set status = $2, confirmed = $3, assigned_to = coalesce($4, assigned_to), outcome = $5, resolution_note = coalesce($6, resolution_note), updated_at = now() where id = $1`,
    [id, status, confirmed, p.assigned_to || null, status === "resolved" ? p.outcome : null, p.note || null]);
  await audit(q, actor.id, "maintenance.updated", "maintenance_report", id, { code: r.code, from: r.status, to: status, confirmed, outcome: p.outcome });
  return { ok: true };
}
