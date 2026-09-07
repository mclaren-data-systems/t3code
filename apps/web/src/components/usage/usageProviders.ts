import type { ProviderInstanceId, UsageProviderKind } from "@t3tools/contracts";
import { formatInstanceLabel } from "@t3tools/shared/usageFormat";
import type { InstanceTotals } from "@t3tools/shared/usageMerge";

import {
  defaultInstanceIdForDriver,
  PROVIDER_DISPLAY_NAMES,
  ProviderDriverKind,
  USAGE_PROVIDER_DRIVERS,
} from "@t3tools/contracts";

import { normalizeProviderAccentColor } from "../../providerInstances";

import type { UsageMetric } from "./usageShortcuts";

type UsageProviderPresentation = {
  readonly label: string;
  readonly color: string;
  /**
   * Shades for the second and later instances of this provider. A second
   * Claude account draws in the first shade, so the two lines stay apart
   * without either of them losing the provider's identity. Cycled if a user
   * somehow configures more instances than there are shades.
   */
  readonly shades: readonly string[];
  readonly driverKind: ProviderDriverKind;
};

export const PROVIDER_PRESENTATION = {
  codex: {
    label: "Codex",
    color: "var(--contrast-foreground)",
    // Codex is neutral by design, so its extra shades stay neutral: mixing a
    // hue in would read as a different product rather than a second account.
    shades: [
      "var(--muted-foreground)",
      "color-mix(in oklab, var(--foreground) 45%, var(--background))",
    ],
    driverKind: ProviderDriverKind.make("codex"),
  },
  claude: {
    label: "Claude Code",
    color: "#d97757",
    shades: ["#a03e2b", "#f0b49a"],
    driverKind: ProviderDriverKind.make("claudeAgent"),
  },
  grok: {
    label: PROVIDER_DISPLAY_NAMES[ProviderDriverKind.make("grok")] ?? "Grok",
    color: "color-mix(in oklab, var(--contrast-foreground) 72%, var(--background))",
    shades: [
      "color-mix(in oklab, var(--contrast-foreground) 48%, var(--background))",
      "color-mix(in oklab, var(--contrast-foreground) 30%, var(--background))",
    ],
    driverKind: ProviderDriverKind.make("grok"),
  },
  cursor: {
    label: PROVIDER_DISPLAY_NAMES[ProviderDriverKind.make("cursor")] ?? "Grok Build",
    color: "#8b8b8b",
    shades: ["#5f5f5f", "#b8b8b8"],
    driverKind: ProviderDriverKind.make("cursor"),
  },
  opencode: {
    label: "OpenCode",
    color: "#5b9bbd",
    shades: ["#3a6f8c", "#9cc6dc"],
    driverKind: ProviderDriverKind.make("opencode"),
  },
  antigravity: {
    label: "Antigravity",
    color: "#8c7bd1",
    shades: ["#5f4fa6", "#bcb2e6"],
    driverKind: ProviderDriverKind.make("antigravity"),
  },
  pi: {
    label: "Pi",
    color: "#4d9f8a",
    shades: ["#2f7362", "#9ad3c4"],
    driverKind: ProviderDriverKind.make("pi"),
  },
  muse: {
    label: "Muse Code",
    color: "#0866ff",
    shades: ["#0548b3", "#8ab8ff"],
    driverKind: ProviderDriverKind.make("muse"),
  },
} satisfies Record<UsageProviderKind, UsageProviderPresentation>;

export const PROVIDER_ORDER = Object.keys(PROVIDER_PRESENTATION) as UsageProviderKind[];

/** True when a series has something worth drawing, whichever metric is shown. */
function hasUsageActivity(totals: {
  readonly costUsd: number;
  readonly totalTokens: number;
}): boolean {
  return totals.totalTokens > 0 || totals.costUsd > 0;
}

/** Providers with real activity, independent of the metric currently displayed. */
export function providersWithUsage(
  totals: readonly {
    readonly provider: UsageProviderKind;
    readonly costUsd: number;
    readonly totalTokens: number;
  }[],
): readonly UsageProviderKind[] {
  const active = new Set(totals.filter(hasUsageActivity).map((entry) => entry.provider));
  return PROVIDER_ORDER.filter((provider) => active.has(provider));
}

export function rankProvidersByMetric(
  providers: readonly UsageProviderKind[],
  totals: readonly {
    readonly provider: UsageProviderKind;
    readonly costUsd: number;
    readonly totalTokens: number;
  }[],
  metric: UsageMetric,
): readonly UsageProviderKind[] {
  const field = metric === "cost" ? "costUsd" : "totalTokens";
  const value = (provider: UsageProviderKind) =>
    totals.find((entry) => entry.provider === provider)?.[field] ?? 0;
  return providers.toSorted((left, right) => value(right) - value(left));
}

/**
 * One drawable series on the report: a configured provider instance, or — when
 * nothing has been reported yet — a provider kind standing in for the instance
 * that will fill it.
 */
export interface UsageSeries {
  /** Key into the per-period `byInstance` maps. */
  readonly instanceId: ProviderInstanceId;
  readonly provider: UsageProviderKind;
  readonly label: string;
  readonly color: string;
  /** Null while the page has no totals to attribute to this series. */
  readonly totals: InstanceTotals | null;
}

function seriesColor(instance: InstanceTotals): string {
  const { color, shades } = PROVIDER_PRESENTATION[instance.provider];
  // A user who picked an accent color for an instance already told us how they
  // recognise it; the ramp is only for instances that never got one.
  const configured = normalizeProviderAccentColor(instance.accentColor ?? undefined);
  if (configured) return configured;
  if (instance.shadeIndex === 0 || shades.length === 0) return color;
  return shades[(instance.shadeIndex - 1) % shades.length] ?? color;
}

/**
 * The series the report draws, richest first.
 *
 * Only instances with real activity get a row, so a configured-but-idle second
 * account does not add an empty line to every chart and table.
 */
export function buildUsageSeries(instances: readonly InstanceTotals[]): readonly UsageSeries[] {
  const active = instances.filter(hasUsageActivity);
  return active.map((instance) => ({
    instanceId: instance.instanceId,
    provider: instance.provider,
    label: formatInstanceLabel({
      instanceId: instance.instanceId,
      displayName: instance.displayName,
      isDefaultInstance: instance.isDefaultInstance,
      brandLabel: PROVIDER_PRESENTATION[instance.provider].label,
    }),
    color: seriesColor(instance),
    totals: instance,
  }));
}

/**
 * Holds a row and a line for each provider still refreshing that has no series
 * yet, under its default instance, so nothing shifts when its usage lands.
 */
export function holdLoadingSeries(
  series: readonly UsageSeries[],
  loadingProviders: ReadonlySet<UsageProviderKind>,
): readonly UsageSeries[] {
  const present = new Set(series.map((entry) => entry.provider));
  const held = PROVIDER_ORDER.filter(
    (provider) => loadingProviders.has(provider) && !present.has(provider),
  ).map((provider): UsageSeries => ({
    instanceId: defaultInstanceIdForDriver(USAGE_PROVIDER_DRIVERS[provider]),
    provider,
    label: PROVIDER_PRESENTATION[provider].label,
    color: PROVIDER_PRESENTATION[provider].color,
    totals: null,
  }));
  return held.length === 0 ? series : [...series, ...held];
}

/** Summary rows by the chosen metric, richest first; series still loading keep their place last. */
export function rankSeriesByMetric(
  series: readonly UsageSeries[],
  metric: UsageMetric,
): readonly UsageSeries[] {
  const field = metric === "cost" ? "costUsd" : "totalTokens";
  return series.toSorted(
    (left, right) => (right.totals?.[field] ?? 0) - (left.totals?.[field] ?? 0),
  );
}
