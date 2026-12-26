export function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clearLegacyCompanionOverrides(): void {
  try {
    window.localStorage.removeItem("verba_companion_v1");
    window.localStorage.removeItem("verba_custom_uploads_v1");
    if (typeof window !== "undefined" && "indexedDB" in window) {
      window.indexedDB.deleteDatabase("buddy_english_media_v1");
    }
  } catch {
    // Ignore storage cleanup errors.
  }
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLastSevenDayKeys(): Array<{ key: string; shortLabel: string }> {
  const days: Array<{ key: string; shortLabel: string }> = [];
  const weekdayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    days.push({
      key: `${y}-${m}-${d}`,
      shortLabel: weekdayFormatter.format(dt).slice(0, 3),
    });
  }
  return days;
}
