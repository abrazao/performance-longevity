"use client";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";

/** Só renderiza com dados reais (mínimo de 2 pontos). */
export function LineSeries({ data, unit, label }: { data: { x: string; y: number }[]; unit: string; label: string }) {
  if (data.length < 2) return <p className="text-sm text-muted">Registre ao menos duas medições para ver o gráfico.</p>;
  return (
    <figure aria-label={label} className="h-56 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="x" tick={{ fill: "var(--muted)", fontSize: 12 }} />
          <YAxis tick={{ fill: "var(--muted)", fontSize: 12 }} domain={["auto", "auto"]} unit={unit} />
          <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }} />
          <Line type="monotone" dataKey="y" name={label} stroke="var(--primary)" strokeWidth={2.5} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}
