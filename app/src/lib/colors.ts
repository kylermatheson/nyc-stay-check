// Sequential scale: warmer and darker = more reported calls (PRD P0-5 legend direction).
export const TIER_COLORS = ["#fdd9b5", "#fdae6b", "#e6550d", "#a63603"];
export const tierColor = (tier: number) => TIER_COLORS[tier - 1] ?? "#999";
