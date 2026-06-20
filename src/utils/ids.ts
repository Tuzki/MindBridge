let counter = 0;

export function nextId(): string {
  counter++;
  return `id_${Date.now()}_${counter}_${Math.random().toString(36).slice(2, 8)}`;
}

const COMPONENT_COUNTERS: Record<string, number> = {};

export function nextComponentName(type: string, prefix: string): string {
  if (!COMPONENT_COUNTERS[type]) {
    COMPONENT_COUNTERS[type] = 0;
  }
  COMPONENT_COUNTERS[type]++;
  return `${prefix}${COMPONENT_COUNTERS[type]}`;
}

export function resetCounters(): void {
  counter = 0;
  Object.keys(COMPONENT_COUNTERS).forEach((k) => delete COMPONENT_COUNTERS[k]);
}
