import type { ReactNode } from "react";

export function DayColorBadge({ color }: { color: "green" | "yellow" | "red" | null | undefined }) {
  if (!color) return <span className="pill bg-surface-2 text-muted">Sem check-in hoje</span>;
  const map = {
    green: { label: "Dia verde", cls: "bg-primary text-on-primary" },
    yellow: { label: "Dia amarelo", cls: "bg-warn text-black" },
    red: { label: "Dia vermelho", cls: "bg-danger text-white" },
  } as const;
  return <span className={`pill ${map[color].cls}`}>{map[color].label}</span>;
}

export function Alert({ tone = "info", title, children }: { tone?: "info" | "warn" | "danger"; title?: string; children: ReactNode }) {
  const cls = tone === "danger" ? "border-danger bg-danger-bg" : tone === "warn" ? "border-warn" : "border-border bg-surface-2";
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`rounded-xl border-l-4 p-4 ${cls}`}>
      {title && <p className="mb-1 font-semibold">{title}</p>}
      <div className="text-sm leading-relaxed">{children}</div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="h1">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
