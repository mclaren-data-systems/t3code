import { PROVIDER_DISPLAY_NAMES } from "@t3tools/contracts/model";
import { ProviderDriverKind, type ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { UsageProviderKind } from "@t3tools/contracts/usage";
import { formatInstanceLabel } from "@t3tools/shared/usageFormat";
import type { InstanceTotals } from "@t3tools/shared/usageMerge";

import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { providerColors } from "./providerColors";

export const PROVIDER_ORDER: readonly UsageProviderKind[] = [
  "codex",
  "claude",
  "grok",
  "cursor",
  "opencode",
  "antigravity",
  "pi",
  "githubCopilot",
  "muse",
];

export function usageProviderKind(driver: string): UsageProviderKind | null {
  if (driver === "claudeAgent") return "claude";
  return PROVIDER_ORDER.find((kind) => kind === driver) ?? null;
}

export const PROVIDER_LABEL: Record<UsageProviderKind, string> = {
  claude: "Claude Code",
  codex: "Codex",
  grok: PROVIDER_DISPLAY_NAMES[ProviderDriverKind.make("grok")] ?? "Grok",
  cursor: PROVIDER_DISPLAY_NAMES[ProviderDriverKind.make("cursor")] ?? "Grok Build",
  opencode: "OpenCode",
  antigravity: "Antigravity",
  pi: "Pi",
  githubCopilot: "GitHub Copilot",
  muse: "Muse Code",
};

export function useProviderColors(): Record<UsageProviderKind, string> {
  return providerColors(useAppearancePreferences().themeAppearance);
}

export function useUsageMixColors() {
  const { themeAppearance: scheme } = useAppearancePreferences();
  const dark = scheme === "dark";
  return {
    input: dark ? "#939393" : "#848484",
    cacheRead: dark ? "#646464" : "#c0c0c0",
    cacheWrite: dark ? "#b5b5b5" : "#6d6d6d",
    output: dark ? "#e6e6e6" : "#3c3c43",
    other: dark ? "#7a7a7a" : "#a3a3a3",
    standard: dark ? "#646464" : "#b8b8b8",
    fast: dark ? "#a3a3a3" : "#797979",
    ultrafast: dark ? "#e6e6e6" : "#3c3c43",
  };
}

/**
 * Shades for the second and later instances of one provider, so a second
 * Claude account is visibly its own band. The first instance keeps the brand
 * color from {@link useProviderColors}. Codex and Grok flip with the theme
 * like their brand neutrals do.
 */
function useProviderShades(): Record<UsageProviderKind, readonly string[]> {
  const { themeAppearance: scheme } = useAppearancePreferences();
  return {
    claude: ["#a03e2b", "#f0b49a"],
    codex: scheme === "dark" ? ["#8f8f96", "#4f4f57"] : ["#8f8f96", "#c7c7cf"],
    grok: scheme === "dark" ? ["#71717a", "#3f3f46"] : ["#7a7a85", "#a8a8b3"],
    cursor: ["#5f5f5f", "#b8b8b8"],
    opencode: ["#3a6f8c", "#9cc6dc"],
    antigravity: ["#5f4fa6", "#bcb2e6"],
    pi: ["#2f7362", "#9ad3c4"],
    githubCopilot: ["#8a3d88", "#deaadc"],
    muse: ["#0548b3", "#8ab8ff"],
  };
}

/** One drawable series: a configured provider instance with activity. */
export interface UsageSeries {
  /** Key into the per-period `byInstance` maps. */
  readonly instanceId: ProviderInstanceId;
  readonly provider: UsageProviderKind;
  readonly label: string;
  readonly color: string;
  readonly totals: InstanceTotals;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/u;

/**
 * The series the report draws: one per provider instance that spent anything,
 * so two Claude accounts read as two bands rather than one merged one.
 */
export function useUsageSeries(instances: readonly InstanceTotals[]): readonly UsageSeries[] {
  const colors = useProviderColors();
  const shades = useProviderShades();

  return instances
    .filter((instance) => instance.totalTokens > 0 || instance.costUsd > 0)
    .map((instance) => {
      const ramp = shades[instance.provider];
      const accent = instance.accentColor?.trim();
      return {
        instanceId: instance.instanceId,
        provider: instance.provider,
        label: formatInstanceLabel({
          instanceId: instance.instanceId,
          displayName: instance.displayName,
          isDefaultInstance: instance.isDefaultInstance,
          brandLabel: PROVIDER_LABEL[instance.provider],
        }),
        // A user who picked an accent color for an instance already told us
        // how they recognise it; the ramp is only for instances without one.
        color:
          accent && HEX_COLOR.test(accent)
            ? accent
            : instance.shadeIndex === 0 || ramp.length === 0
              ? colors[instance.provider]
              : (ramp[(instance.shadeIndex - 1) % ramp.length] ?? colors[instance.provider]),
        totals: instance,
      };
    });
}
