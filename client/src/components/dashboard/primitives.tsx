import type { ReactNode } from "react";
import {
  AlertTriangle,
  Info,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "cn";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-[10px] font-bold tracking-wider text-blue-600 uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 md:text-[28px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-xs leading-6 text-slate-500">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function DemoTag() {
  return <Badge variant="warning">Demo data</Badge>;
}

const STAT_TONES: Record<string, string> = {
  blue: "bg-blue-50 text-blue-600",
  mint: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  violet: "bg-violet-50 text-violet-600",
};

export function StatCard({
  label,
  value,
  hint,
  tone = "blue",
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "blue" | "mint" | "amber" | "violet";
  icon: LucideIcon;
}) {
  return (
    <div className="grid gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
          {label}
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-lg [&_svg]:size-4",
            STAT_TONES[tone]
          )}
        >
          <Icon />
        </span>
      </div>
      <div className="text-2xl leading-none font-bold tracking-tight text-slate-900">
        {value}
      </div>
      {hint && <div className="text-[10px] leading-4 text-slate-500">{hint}</div>}
    </div>
  );
}

export type BadgeTone = "success" | "warning" | "danger" | "info" | "neutral" | "violet";

export function statusTone(status: string): BadgeTone {
  const normalized = status.toLowerCase();
  if (["delivered", "active", "approved", "ready", "success", "verified"].includes(normalized)) {
    return "success";
  }
  if (["sent", "info", "new"].includes(normalized)) return "info";
  if (["pending", "awaiting", "review", "scheduled"].includes(normalized)) return "warning";
  if (["failed", "rejected", "inactive", "error", "denied", "blocked"].includes(normalized)) {
    return "danger";
  }
  if (["admin", "super_admin"].includes(normalized)) return "violet";
  return "neutral";
}

const BADGE_VARIANTS: Record<BadgeTone, "default" | "success" | "warning" | "danger" | "info" | "violet"> = {
  neutral: "default",
  success: "success",
  warning: "warning",
  danger: "danger",
  info: "info",
  violet: "violet",
};

export function StatusBadge({
  status,
  label,
  tone,
}: {
  status?: string;
  label?: string;
  tone?: BadgeTone;
}) {
  const resolvedTone = tone ?? statusTone(status ?? label ?? "");
  const text = label ?? status ?? "";
  return (
    <Badge variant={BADGE_VARIANTS[resolvedTone]}>
      {text.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())}
    </Badge>
  );
}

export function EmptyState({
  icon: Icon = Info,
  title,
  message,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-10 text-center text-[11px] text-slate-500">
      <span
        aria-hidden="true"
        className="inline-flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500 [&_svg]:size-5"
      >
        <Icon />
      </span>
      <strong className="text-xs font-semibold text-slate-700">{title}</strong>
      <span>{message}</span>
      {action}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message = "The preview could not be loaded. Please try again.",
  action,
}: {
  title?: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <div
      className="grid justify-items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500"
      role="alert"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 [&_svg]:size-5"
      >
        <AlertTriangle />
      </span>
      <strong className="text-base font-semibold text-slate-900">{title}</strong>
      <span>{message}</span>
      {action}
    </div>
  );
}

export function LoadingState({ label = "Loading preview…" }: { label?: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="grid gap-3 p-5" role="status">
      {[100, 70, 85, 55].map((widthItem) => (
        <span
          key={widthItem}
          className="block h-3.5 animate-pulse rounded-md bg-slate-100"
          style={{ width: `${widthItem}%` }}
        />
      ))}
    </div>
  );
}

export function ProgressBar({
  value,
  tone = "blue",
  label,
}: {
  value: number;
  tone?: "blue" | "mint" | "amber";
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, value));
  const indicator =
    tone === "mint" ? "bg-emerald-500" : tone === "amber" ? "bg-amber-500" : "bg-blue-600";
  return (
    <div>
      {label && (
        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
          <span>{label}</span>
          <span>{safe}%</span>
        </div>
      )}
      <Progress
        aria-label={label}
        className={label ? undefined : undefined}
        indicatorClassName={indicator}
        value={safe}
      />
    </div>
  );
}

export function MiniBarChart({
  data,
  ariaLabel = "Sample activity chart",
  showSecondSeries = true,
}: {
  data: { label: string; sent: number; delivered?: number }[];
  ariaLabel?: string;
  showSecondSeries?: boolean;
}) {
  const max = Math.max(1, ...data.map((point) => Math.max(point.sent, point.delivered ?? 0)));
  return (
    <div>
      <div className="flex h-44 items-end gap-2" role="img" aria-label={ariaLabel}>
        {data.map((point) => (
          <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" key={point.label}>
            <div className="flex w-full flex-1 items-end justify-center gap-[3px]">
              <span
                className="block w-full max-w-[24px] rounded-t-md bg-blue-500"
                style={{ height: `${Math.round((point.sent / max) * 100)}%` }}
                title={`${point.label}: ${point.sent}`}
              />
              {showSecondSeries && point.delivered !== undefined && (
                <span
                  className="block w-full max-w-[24px] rounded-t-md bg-emerald-400"
                  style={{ height: `${Math.round((point.delivered / max) * 100)}%` }}
                  title={`${point.label}: ${point.delivered}`}
                />
              )}
            </div>
            <span className="text-[10px] text-slate-500">{point.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-3.5 text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="size-2 rounded-sm bg-blue-500" />
          Submitted
        </span>
        {showSecondSeries && (
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="size-2 rounded-sm bg-emerald-400" />
            Delivered
          </span>
        )}
        <span>Sample values</span>
      </div>
    </div>
  );
}

export function DemoNoticeInline({ children }: { children: ReactNode }) {
  return (
    <div
      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
      role="status"
    >
      {children}
    </div>
  );
}

export function FormFieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-[11px] text-red-700">{message}</p>;
}

export function InlineLoader({ label = "Loading" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[11px] text-slate-500">
      <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
      {label}
    </span>
  );
}
