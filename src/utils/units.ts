const UNIT_SCALES: Record<string, number> = {
  f: 1e-15,
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  m: 1e-3,
  "": 1,
  k: 1e3,
  meg: 1e6,
  g: 1e9,
};

export function parseValue(s: string): number | null {
  const trimmed = s.trim();
  if (trimmed === "") return null;
  const match = trimmed.match(/^([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s*([a-zA-Z]*)$/);
  if (!match) return null;
  const num = parseFloat(match[1]);
  if (isNaN(num)) return null;
  const unit = match[2].toLowerCase();
  const scale = UNIT_SCALES[unit];
  if (scale !== undefined) return num * scale;
  if (unit === "meg" || unit === "M") return num * 1e6;
  return num;
}

export function formatSiValue(v: number, baseUnit: string): string {
  if (v === 0) return `0${baseUnit}`;
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${v / 1e9}G${baseUnit}`;
  if (abs >= 1e6) return `${v / 1e6}M${baseUnit}`;
  if (abs >= 1e3) return `${v / 1e3}k${baseUnit}`;
  if (abs >= 1) return `${v}${baseUnit}`;
  if (abs >= 1e-3) return `${v / 1e-3}m${baseUnit}`;
  if (abs >= 1e-6) return `${v / 1e-6}u${baseUnit}`;
  if (abs >= 1e-9) return `${v / 1e-9}n${baseUnit}`;
  if (abs >= 1e-12) return `${v / 1e-12}p${baseUnit}`;
  return `${v / 1e-15}f${baseUnit}`;
}
