export const COLOR_PALETTE = [
  { name: "White", value: "#FFFFFF" },
  { name: "Gray", value: "#9CA3AF" },
  { name: "Black", value: "#111827" },
  { name: "Red", value: "#EF4444" },
  { name: "Orange", value: "#F97316" },
  { name: "Yellow", value: "#EAB308" },
  { name: "Green", value: "#22C55E" },
  { name: "Teal", value: "#14B8A6" },
  { name: "Cyan", value: "#06B6D4" },
  { name: "Blue", value: "#3B82F6" },
  { name: "Purple", value: "#8B5CF6" },
  { name: "Pink", value: "#EC4899" },
] as const;

export type ColorEntry = (typeof COLOR_PALETTE)[number];
