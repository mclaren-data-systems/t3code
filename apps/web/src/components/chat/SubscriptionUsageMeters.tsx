import type { ServerProviderUsageLimits } from "@t3tools/contracts/providerUsageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { T, useGT, useMessages } from "gt-react";
import { useState } from "react";

import {
  formatRemainingPercent,
  remainingPercent,
  usableSubscriptionUsage,
  usageBarColor,
} from "./SubscriptionUsage.logic";

/** The model picker's footer. Absent for API-key sessions and providers that report no plan limits. */
export function SubscriptionUsageSection(props: { limits: ServerProviderUsageLimits | undefined }) {
  // Read once per mount: enough to age a snapshot out, and never a repainting timer.
  const [nowMs] = useState(() => Date.now());
  const usage = usableSubscriptionUsage(props.limits, nowMs);
  if (!usage) return null;
  return (
    <div className="border-t border-border/70 px-3 py-2.5">
      <div className="mb-2 font-medium text-muted-foreground text-xs">
        <T>Subscription</T>
      </div>
      <SubscriptionUsageMeters usage={usage} nowMs={nowMs} />
    </div>
  );
}

function SubscriptionUsageMeters(props: { usage: ServerProviderUsageLimits; nowMs: number }) {
  const { usage, nowMs } = props;
  const gt = useGT();
  const m = useMessages();

  return (
    <div className="flex flex-col gap-2">
      {usage.windows.map((window) => {
        const remaining = remainingPercent(window);
        const countdown = formatResetsIn(window, nowMs, m);
        return (
          <div key={window.id} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-2xs leading-4">
              <span className="truncate text-secondary-label">{window.label}</span>
              <span className="shrink-0 font-medium tabular-nums text-secondary-label">
                {formatRemainingPercent(window, m)}
              </span>
            </div>
            <div
              className="h-1 w-full overflow-hidden rounded-full bg-muted/60"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(remaining)}
              aria-label={gt`${{ label: window.label }} allowance remaining`}
            >
              <div
                className="h-full rounded-full transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none"
                style={{
                  width: `${Math.max(0, Math.min(100, window.usedPercent))}%`,
                  backgroundColor: usageBarColor(window),
                }}
              />
            </div>
            {countdown ? (
              <div className="text-3xs leading-3 text-muted-foreground/70">{countdown}</div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
