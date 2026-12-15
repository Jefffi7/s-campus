// The resource exchange engine. Pure functions: the same input always gives the same plan.
export type Line = {
  classroom_id: string; resource_id: string;
  required: number; working: number; reserved: number;
  /** Units already on the way here in pending transfers. */
  incoming: number;
};
export type Place = { id: string; name: string; kind: string; floor: number; available: boolean; building_id: string; building: string; x: number; z: number };
export type Move = {
  source_id: string; destination_id: string; resource_id: string; quantity: number;
  distance_m: number; score: number; reasons: string[];
};
export type Need = { classroom_id: string; resource_id: string; quantity: number; priority: number };
export type Plan = Need & { moves: Move[]; covered: number; remaining: number };

/** Damaged, under-maintenance, unavailable and reserved units are never usable. */
export const usable = (l: { working: number; reserved: number }) => Math.max(0, l.working - l.reserved);
export const surplusOf = (l: Line) => Math.max(0, usable(l) - l.required);
export const shortageOf = (l: Line) => Math.max(0, l.required - usable(l) - l.incoming);

const METRES_PER_UNIT = 4;
const METRES_PER_FLOOR = 25;
/** Walking estimate from building positions in the campus layout. */
export function distance(a: Place, b: Place) {
  if (a.building_id === b.building_id) return 10 + Math.abs(a.floor - b.floor) * METRES_PER_FLOOR;
  return Math.round(Math.hypot(a.x - b.x, a.z - b.z) * METRES_PER_UNIT + (a.floor - 1 + b.floor - 1) * METRES_PER_FLOOR);
}

const KIND_WEIGHT: Record<string, number> = { laboratory: 1.2, computer_lab: 1.2, classroom: 1, seminar_hall: 0.9, library: 0.9, facility: 0.7 };

export function rankSources(need: Need, places: Map<string, Place>, surplus: Map<string, number>, total = need.quantity): Move[] {
  const dest = places.get(need.classroom_id);
  if (!dest) return [];
  return [...surplus]
    .filter(([id, n]) => n > 0 && id !== need.classroom_id && places.has(id))
    .map(([id, n]) => {
      const src = places.get(id)!;
      const d = distance(src, dest);
      const quantity = Math.min(n, need.quantity);
      const coverage = quantity / need.quantity;
      const proximity = 1 / (1 + d / 80);
      const idle = src.available ? 0 : 1;
      const score = Math.round(100 * (0.6 * coverage + 0.32 * proximity + 0.08 * idle));
      const reasons = [
        quantity === total ? "Covers the whole shortage" : coverage === 1 ? `Covers the remaining ${quantity} of ${total}` : `Covers ${quantity} of ${total}`,
        src.building_id === dest.building_id ? (src.floor === dest.floor ? "Same floor" : "Same building") : `About ${d} m away`,
        `${src.name} keeps everything it needs`,
      ];
      if (idle) reasons.push("Source room is not in use");
      return { source_id: id, destination_id: need.classroom_id, resource_id: need.resource_id, quantity, distance_m: d, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.distance_m - b.distance_m || a.source_id.localeCompare(b.source_id));
}

/** Fills each need in priority order from a shared pool, so no surplus unit is promised twice. */
export function planNeeds(needs: Need[], lines: Line[], places: Place[]): Plan[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const pool = new Map<string, Map<string, number>>();
  for (const l of lines) {
    const extra = surplusOf(l);
    if (!extra) continue;
    if (!pool.has(l.resource_id)) pool.set(l.resource_id, new Map());
    pool.get(l.resource_id)!.set(l.classroom_id, extra);
  }
  return [...needs]
    .sort((a, b) => b.priority - a.priority || b.quantity - a.quantity || a.classroom_id.localeCompare(b.classroom_id))
    .map((need) => {
      const surplus = pool.get(need.resource_id) ?? new Map<string, number>();
      const moves: Move[] = [];
      let remaining = need.quantity;
      while (remaining > 0) {
        const [best] = rankSources({ ...need, quantity: remaining }, byId, surplus, need.quantity);
        if (!best) break;
        moves.push(best);
        surplus.set(best.source_id, surplus.get(best.source_id)! - best.quantity);
        remaining -= best.quantity;
      }
      return { ...need, moves, covered: need.quantity - remaining, remaining };
    });
}

export function findNeeds(lines: Line[], places: Place[]): Need[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  return lines.flatMap((l) => {
    const place = byId.get(l.classroom_id);
    const quantity = shortageOf(l);
    if (!place?.available || !quantity) return [];
    return [{ classroom_id: l.classroom_id, resource_id: l.resource_id, quantity, priority: (quantity / l.required) * (KIND_WEIGHT[place.kind] ?? 1) }];
  });
}
