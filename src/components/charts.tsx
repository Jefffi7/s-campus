"use client";
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "#e6dccb", tick: { fill: "#686662", fontSize: 12 }, tickLine: false } as const;
const tip = { contentStyle: { background: "#ffffff", border: "1px solid #e6dccb", borderRadius: 10, fontSize: 13 }, labelStyle: { color: "#22324a", fontWeight: 600 }, itemStyle: { color: "#474e5c" } };
export const ATT = { present: "#1f57a8", late: "#c98500", absent: "#c8324f" };

export const ChartLegend = ({ items }: { items: [string, string][] }) => <div className="flex flex-wrap gap-4 text-xs text-soft">{items.map(([l, c]) => <span key={l} className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: c }} />{l}</span>)}</div>;
export const ATT_LEGEND: [string, string][] = [["Present", ATT.present], ["Late", ATT.late], ["Absent", ATT.absent]];

export function AttendanceBars({ data, height = 240 }: { data: { name: string; present: number; late: number; absent: number }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: -18, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} stroke="#efe8da" /><XAxis dataKey="name" {...axis} /><YAxis {...axis} axisLine={false} allowDecimals={false} />
        <Tooltip {...tip} cursor={{ fill: "#22324a0a" }} />
        <Bar dataKey="present" name="Present" stackId="a" fill={ATT.present} stroke="#ffffff" strokeWidth={2} maxBarSize={36} isAnimationActive={false} />
        <Bar dataKey="late" name="Late" stackId="a" fill={ATT.late} stroke="#ffffff" strokeWidth={2} maxBarSize={36} isAnimationActive={false} />
        <Bar dataKey="absent" name="Absent" stackId="a" fill={ATT.absent} stroke="#ffffff" strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
export function RateLine({ data, threshold, height = 240 }: { data: { name: string; value: number | null }[]; threshold?: number; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: -14, right: 16, top: 10 }}>
        <CartesianGrid vertical={false} stroke="#efe8da" /><XAxis dataKey="name" {...axis} /><YAxis {...axis} axisLine={false} domain={[50, 100]} unit="%" />
        <Tooltip {...tip} formatter={(v) => [`${v}%`, "Attendance"]} cursor={{ stroke: "#8a93a8" }} />
        {threshold != null && <ReferenceLine y={threshold} stroke="#686662" strokeDasharray="4 4" label={{ value: `Minimum ${threshold}%`, fill: "#686662", fontSize: 11, position: "insideBottomLeft" }} />}
        <Line dataKey="value" stroke="#1f57a8" strokeWidth={2} dot={{ r: 4, fill: "#1f57a8", stroke: "#ffffff", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
/** One measure, one hue: names down the side, values at the end of each bar. */
export function RankBars({ data, unit = "", max, height }: { data: { name: string; value: number }[]; unit?: string; max?: number; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height ?? data.length * 34 + 10}>
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 48 }}>
        <XAxis type="number" hide domain={[0, max ?? "dataMax"]} /><YAxis type="category" dataKey="name" {...axis} axisLine={false} width={150} tick={{ fill: "#474e5c", fontSize: 12 }} />
        <Tooltip {...tip} formatter={(v) => [`${v}${unit}`, ""]} separator="" cursor={{ fill: "#22324a0a" }} />
        <Bar dataKey="value" fill="#1f57a8" radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false}><LabelList dataKey="value" position="right" formatter={(v) => `${v}${unit}`} fill="#22324a" fontSize={12} /></Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
