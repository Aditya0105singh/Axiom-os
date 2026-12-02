"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompactINR, formatINR } from "@/lib/format";

type Point = { day: string; revenue: number; orders: number; failed: number };

const tick = { fontSize: 11, fill: "var(--muted-foreground)" };
const dayLabel = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string }[]; label?: string }) {
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="rounded-xl bg-hero px-3 py-2.5 text-[11px] text-hero-foreground shadow-[0_12px_28px_-10px_rgba(0,0,0,0.5)]">
      <p className="mb-1 text-hero-muted">{dayLabel(label)}</p>
      {payload.map((p) => (
        <p key={p.name} className="font-medium tabular">
          {p.name === "revenue" ? `Revenue ${formatINR(p.value)}` : `${p.name === "orders" ? "Orders" : "Failed / cancelled"} ${p.value}`}
        </p>
      ))}
    </div>
  );
}

export function RevenueChart({ data }: { data: Point[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis dataKey="day" tickFormatter={dayLabel} tick={tick} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tickFormatter={formatCompactINR} tick={tick} axisLine={false} tickLine={false} width={56} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--foreground)", strokeOpacity: 0.25, strokeDasharray: "3 3" }} />
          <Area
            type="monotone"
            dataKey="revenue"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="url(#rev)"
            animationDuration={700}
            activeDot={{ r: 5, fill: "var(--brand-ink)", stroke: "var(--background)", strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FailureBars({ data }: { data: { label: string; count: number; retryable: boolean }[] }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" tick={tick} axisLine={false} tickLine={false} width={120} />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="rounded-xl bg-hero px-3 py-2.5 text-[11px] text-hero-foreground shadow-lg">
                  <p className="font-medium">{payload[0].payload.label}</p>
                  <p className="text-hero-muted">
                    {payload[0].payload.count} failed · {payload[0].payload.retryable ? "retryable" : "not retryable"}
                  </p>
                </div>
              ) : null
            }
          />
          <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={14} fill="var(--chart-1)" animationDuration={500} shape={(props: unknown) => {
            const p = props as { x: number; y: number; width: number; height: number; payload: { retryable: boolean } };
            return <rect x={p.x} y={p.y} width={p.width} height={p.height} rx={4} fill={p.payload.retryable ? "var(--chart-1)" : "var(--muted-foreground)"} opacity={p.payload.retryable ? 1 : 0.45} />;
          }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
