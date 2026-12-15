"use client";
import useSWR from "swr";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; raw?: Blob } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api" + path, {
      method: opts.method ?? (opts.body !== undefined || opts.raw ? "POST" : "GET"),
      headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? "Something went wrong. Try again.", res.status, data?.code);
  return data as T;
}
export const useApi = <T = any>(path: string | null) =>
  useSWR<T, ApiError>(path, (p: string) => api<T>(p), { keepPreviousData: true, shouldRetryOnError: (e: ApiError) => e.status === 0 || e.status >= 500, errorRetryCount: 3 });

export type Status = "ok" | "shortage" | "surplus" | "maintenance" | "unavailable";
export type Line = {
  id: string; code: string; classroom_id: string; resource_id: string; name: string; category: string; model: string;
  quantity: number; required: number; working: number; damaged: number; maintenance: number; unavailable: number; reserved: number; incoming: number;
  usable: number; surplus: number; shortage: number; open_reports: number; updated_at: string;
};
export type Room = {
  id: string; building_id: string; building: string; building_code: string; name: string; kind: string; floor: number; capacity: number; department: string;
  available: boolean; unavailable_reason: string | null; inventory: Line[]; shortage: number; surplus: number; reports: number; out_of_service: number;
  flags: { shortage: boolean; surplus: boolean; maintenance: boolean }; status: Status;
};
export type Building = { id: string; name: string; code: string; description: string; number_of_floors: number; pos_x: number; pos_z: number; width: number; depth: number };
export type Twin = { buildings: Building[]; rooms: Room[] };
export type Entry = { id: string; subject: string; day_of_week: number; classroom_id: string; teacher_id: string; class_group_id: string; start_time: string; end_time: string; room: string; building: string; floor: number; class_group: string; teacher: string };
export type Me = {
  user: { id: string; name: string; email: string; role: "student" | "teacher" | "admin"; department: string; is_demo: boolean };
  student: { id: string; student_number: string; consent_status: string; consent_at: string | null; class_group: string; semester: number } | null;
  settings: { college_name: string; latitude: number; longitude: number; radius_m: number; max_accuracy_m: number; timezone: string; open_early_min: number; late_after_min: number; window_min: number; threshold_pct: number; require_session_code: boolean; demo_mode: boolean };
  now: { date: string; time: string; dow: number; scheduleDow: number; substituted: boolean };
};
export const useMe = () => useApi<Me>("/me");
export const useTwin = () => useApi<Twin>("/twin");

export const STATUS: Record<Status, { label: string; color: string; hint: string }> = {
  ok: { label: "Fully equipped", color: "#2e9e68", hint: "Has everything it needs" },
  shortage: { label: "Shortage", color: "#d8434f", hint: "Missing required items" },
  surplus: { label: "Surplus", color: "#dba11c", hint: "Has more than it needs" },
  maintenance: { label: "Maintenance", color: "#df7425", hint: "Open issue or items out of service" },
  unavailable: { label: "Unavailable", color: "#8a93a8", hint: "Closed right now" },
};
export const KIND: Record<string, string> = { classroom: "Classroom", laboratory: "Laboratory", computer_lab: "Computer lab", library: "Library", seminar_hall: "Seminar hall", facility: "Shared facility" };
export const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const pct = (r?: { total: number; present: number; late: number } | null) => (r?.total ? Math.round((1000 * (r.present + r.late)) / r.total) / 10 : null);
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
export const fmtDate = (d: string, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
  new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString(undefined, o);
export const fmtTime = (d: string | Date) => new Date(d).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
export const plural = (n: number, one: string, many = /(s|x|ch|sh)$/.test(one) ? one + "es" : one + "s") => `${n} ${n === 1 ? one : many}`;
export const words = (s: string) => { const t = s.replace(/[_.]/g, " "); return t[0].toUpperCase() + t.slice(1); };
