const STORAGE_KEY = "tideside:v1";

export type PersistedState = {
  stationId?: string;
  units?: "english" | "metric";
  favorites?: string[];
};

export function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedState;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveState(state: PersistedState): void {
  const current = loadState();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ...state }));
}

export function toggleFavorite(id: string): string[] {
  const current = loadState();
  const favorites = new Set(current.favorites ?? []);
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  const next = [...favorites];
  saveState({ favorites: next });
  return next;
}
