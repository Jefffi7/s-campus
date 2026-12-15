export type Slot<T> = { room: T; x: number; y: number; w: number; h: number };
export const STAIRS = 0.09;
/** Places a floor's rooms either side of a corridor, in a 1 by 1 space. New rooms appear without any drawing work. */
export function layoutFloor<T extends { name: string; capacity: number }>(rooms: T[]): { slots: Slot<T>[]; corridor: { y: number; h: number } } {
  const sorted = [...rooms].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const single = sorted.length <= 2;
  const corridor = single ? { y: 0.78, h: 0.22 } : { y: 0.43, h: 0.14 };
  const split = single ? sorted.length : Math.ceil(sorted.length / 2);
  const row = (list: T[], y: number, h: number) => {
    const weight = (r: T) => Math.sqrt(r.capacity);
    const total = list.reduce((n, r) => n + weight(r), 0);
    let x = STAIRS;
    return list.map((room) => {
      const w = ((1 - STAIRS) * weight(room)) / total;
      const slot = { room, x, y, w, h };
      x += w;
      return slot;
    });
  };
  return { corridor, slots: [...row(sorted.slice(0, split), 0, corridor.y), ...row(sorted.slice(split), corridor.y + corridor.h, 1 - corridor.y - corridor.h)] };
}
