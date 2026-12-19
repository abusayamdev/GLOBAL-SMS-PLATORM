import * as React from "react";
import { cn } from "cn";

function Progress({
  value = 0,
  className,
  indicatorClassName,
  ...props
}: React.ComponentProps<"div"> & {
  value?: number;
  indicatorClassName?: string;
}) {
  const safe = Math.max(0, Math.min(100, value));
  return (
    <div
      data-slot="progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safe}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-slate-100", className)}
      {...props}
    >
      <div
        data-slot="progress-indicator"
        className={cn("h-full rounded-full bg-blue-600 transition-all", indicatorClassName)}
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}

export { Progress };
