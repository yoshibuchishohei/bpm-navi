import type { AppState, LookupResult, ProviderStatus } from "../types";

export async function getStatus(): Promise<{ providers: ProviderStatus[] }> {
  return (await fetch("/api/status")).json();
}

export async function getState(): Promise<Partial<AppState> | null> {
  return (await fetch("/api/state")).json();
}

export async function putState(state: AppState): Promise<boolean> {
  const r = await fetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
  return r.ok;
}

export async function lookup(q: string, signal?: AbortSignal): Promise<{ results: LookupResult[]; warnings: string[] }> {
  const r = await fetch("/api/lookup?q=" + encodeURIComponent(q), { signal });
  return r.json();
}
