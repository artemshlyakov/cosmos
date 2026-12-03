"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell,
} from "recharts";

const ACCENT = "var(--accent-bright)";
const ACCENT_DARK = "var(--accent)";
const AXIS = { fontSize: 12, fill: "var(--muted)" };
const nf = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

function shortDate(d: string) {
  const [, m, day] = d.split("-");
  return `${day}.${m}`;
}

function Tip({ active, payload, label, unit, labelFmt }: {
  active?: boolean; payload?: { value: number }[]; label?: string; unit: string; labelFmt?: (l: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[8px] border border-line bg-surface px-3 py-2 text-xs shadow-sm">
      <div className="text-muted">{labelFmt ? labelFmt(String(label)) : label}</div>
      <div className="font-semibold text-sm num">{nf.format(payload[0].value)} {unit}</div>
    </div>
  );
}

export function RevenueChart({ data }: { data: { date: string; revenue: number }[] }) {
  if (!data.some((d) => d.revenue > 0)) return <ChartEmpty text="За выбранный период нет завершённых заказов" />;
  return (
    <div className="h-56 w-full" role="img" aria-label="График выручки по дням">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={24} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => (v >= 1000 ? `${v / 1000}к` : String(v))} />
          <Tooltip content={<Tip unit="₽" labelFmt={shortDate} />} cursor={{ stroke: "var(--border-strong)" }} />
          <Area type="monotone" dataKey="revenue" stroke={ACCENT_DARK} strokeWidth={2} fill={ACCENT} fillOpacity={0.08} animationDuration={350} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function OrdersChart({ data }: { data: { date: string; orders: number }[] }) {
  if (!data.some((d) => d.orders > 0)) return <ChartEmpty text="Нет завершённых заказов за период" />;
  return (
    <div className="h-48 w-full" role="img" aria-label="Количество заказов по дням">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={24} />
          <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={32} />
          <Tooltip content={<Tip unit="шт." labelFmt={shortDate} />} cursor={{ fill: "var(--surface-2)" }} />
          <Bar dataKey="orders" fill={ACCENT} radius={[3, 3, 0, 0]} animationDuration={350} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Горизонтальный рейтинг: услуги по популярности, загрузка боксов */
export function RankChart({ data, unit, emptyText }: { data: { name: string; value: number }[]; unit: string; emptyText: string }) {
  if (data.length === 0 || !data.some((d) => d.value > 0)) return <ChartEmpty text={emptyText} />;
  const h = Math.max(120, data.length * 34 + 16);
  return (
    <div style={{ height: h }} className="w-full" role="img" aria-label="Рейтинг">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={118} tick={AXIS} tickLine={false} axisLine={false} interval={0}
            tickFormatter={(v: string) => (v.length > 17 ? v.slice(0, 16) + "…" : v)} />
          <Tooltip content={<Tip unit={unit} />} cursor={{ fill: "var(--surface-2)" }} />
          <Bar dataKey="value" radius={[0, 3, 3, 0]} barSize={16} animationDuration={350}>
            {data.map((_, i) => <Cell key={i} fill={i === 0 ? ACCENT_DARK : ACCENT} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartEmpty({ text }: { text: string }) {
  return <div className="h-40 grid place-items-center text-sm text-muted text-center px-4">{text}</div>;
}

/** Вертикальные столбцы по категориям (дни недели, часы суток) */
export function ColumnChart({ data, unit, emptyText, interval = 0 }: { data: { name: string; value: number }[]; unit: string; emptyText: string; interval?: number }) {
  if (!data.some((d) => d.value > 0)) return <ChartEmpty text={emptyText} />;
  const max = Math.max(...data.map((d) => d.value));
  return (
    <div className="h-48 w-full" role="img" aria-label="Распределение">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={interval} />
          <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={32} />
          <Tooltip content={<Tip unit={unit} />} cursor={{ fill: "var(--surface-2)" }} />
          <Bar dataKey="value" radius={[3, 3, 0, 0]} animationDuration={350}>
            {data.map((d, i) => <Cell key={i} fill={d.value === max ? ACCENT_DARK : ACCENT} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
