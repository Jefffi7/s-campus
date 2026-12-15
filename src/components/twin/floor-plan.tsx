"use client";
import { AlertTriangle, Ban, Check, Plus, Wrench } from "lucide-react";
import { layoutFloor, STAIRS } from "@/lib/floorplan";
import { STATUS, type Building, type Room, type Status } from "@/lib/client";

const ICON = { ok: Check, shortage: AlertTriangle, surplus: Plus, maintenance: Wrench, unavailable: Ban };
export function summary(r: Room) {
  if (!r.available) return r.unavailable_reason || "Unavailable";
  const parts = [r.shortage && `short ${r.shortage}`, r.surplus && `${r.surplus} spare`, (r.out_of_service || r.reports) && `${Math.max(r.out_of_service, r.reports)} to fix`].filter(Boolean);
  return parts.length ? parts.join(", ") : "All set";
}
export function FloorPlan({ building, rooms, only, onRoom }: { building: Building; rooms: Room[]; only?: Status | null; onRoom: (r: Room) => void }) {
  const W = 800, H = Math.round(Math.max(380, (W * building.depth) / building.width)), wall = 6;
  const { slots, corridor } = layoutFloor(rooms);
  return (
    <svg viewBox={`-6 -6 ${W + 12} ${H + 12}`} className="w-full" role="group" aria-label={`Floor plan of ${building.name}`}>
      <rect width={W} height={H} rx="10" fill="#ffffff" stroke="#22324a" strokeWidth={wall} />
      <rect x={wall / 2} y={corridor.y * H} width={W - wall} height={corridor.h * H} fill="#edf0f6" />
      <text x={W / 2 + 30} y={(corridor.y + corridor.h / 2) * H + 5} textAnchor="middle" className="fill-mute text-[15px]">Corridor</text>
      <g stroke="#22324a" strokeWidth="2">{Array.from({ length: 9 }, (_, i) => <line key={i} x1="10" x2={STAIRS * W - 8} y1={16 + i * 13} y2={16 + i * 13} />)}</g>
      <text x={(STAIRS * W) / 2} y="152" textAnchor="middle" className="fill-mute text-[13px]">Stairs</text>
      {slots.map(({ room: r, x, y, w, h }) => {
        const px = x * W, py = y * H, pw = w * W, ph = h * H, color = STATUS[r.status].color, dim = !!only && r.status !== only;
        const Icon = ICON[r.status], top = y < corridor.y, doorY = top ? py + ph : py, doorX = px + pw - 46, mid = py + ph / 2 + (top ? 8 : -24);
        const short = r.name.replace(/^Classroom /, "").replace("Laboratory", "Lab");
        return (
          <g key={r.id} role="button" tabIndex={0} aria-label={`${r.name}. ${STATUS[r.status].label}. ${summary(r)}`} onClick={() => onRoom(r)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRoom(r); } }}
            className="group transition-opacity focus-visible:outline-none" opacity={dim ? 0.25 : 1}>
            <rect x={px + 4} y={py + 4} width={pw - 8} height={ph - 8} rx="5" fill={color} className="opacity-15 transition-opacity group-hover:opacity-30 group-focus-visible:opacity-35" />
            <rect x={px + 4} y={py + 4} width={pw - 8} height={ph - 8} rx="5" fill="none" stroke={color} strokeWidth="2.5" className="group-focus-visible:stroke-white" />
            {Array.from({ length: Math.min(15, Math.round(r.capacity / 3)) }, (_, i) => {
              const cols = 5, gx = (pw - 50) / cols;
              return <rect key={i} x={px + 25 + (i % cols) * gx + gx / 2 - 6} y={(top ? py + 16 : py + ph - 58) + Math.floor(i / cols) * 15} width="12" height="7" rx="1.5" fill={color} opacity="0.4" />;
            })}
            <line x1={doorX} x2={doorX + 26} y1={doorY} y2={doorY} stroke="#edf0f6" strokeWidth="9" />
            <path d={`M${doorX} ${doorY} v${top ? -26 : 26} a26 26 0 0 ${top ? 1 : 0} 26 ${top ? 26 : -26}`} fill="none" stroke="#8a93a8" strokeWidth="1.5" />
            <Icon x={px + pw / 2 - 11} y={mid - 16} width="22" height="22" color={color} strokeWidth={2.2} />
            <text x={px + pw / 2} y={mid + 26} textAnchor="middle" className="fill-ink text-[19px] font-semibold">{short}</text>
            <text x={px + pw / 2} y={mid + 45} textAnchor="middle" className="fill-soft text-[13.5px]">{summary(r)}</text>
          </g>
        );
      })}
      {!slots.length && <text x={W / 2} y={H * 0.4} textAnchor="middle" className="fill-mute text-[18px]">No rooms on this floor yet</text>}
    </svg>
  );
}
export const Legend = ({ rooms, only, onOnly }: { rooms: Room[]; only: Status | null; onOnly: (s: Status | null) => void }) => (
  <div role="group" aria-label="Highlight rooms by status" className="flex flex-wrap gap-2">
    {(Object.keys(STATUS) as Status[]).map((s) => (
      <button key={s} type="button" aria-pressed={only === s} title={STATUS[s].hint} onClick={() => onOnly(only === s ? null : s)} className={`flex items-center gap-2 rounded-full border px-3 py-1 text-[13px] transition-colors ${only === s ? "border-ink/60 bg-raised" : "border-line bg-base/80 text-soft hover:text-ink"}`}>
        <i className="size-2.5 rounded-full" style={{ background: STATUS[s].color }} />{STATUS[s].label}<span className="tnum text-mute">{rooms.filter((r) => r.status === s).length}</span>
      </button>))}
  </div>
);
