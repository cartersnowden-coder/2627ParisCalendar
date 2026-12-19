import { refreshDefaultStreamColors } from "./defaults";
import type { CalendarState, Snapshot } from "./shared";
export async function request<T>(
  action: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api/calendar?action=${action}`, {
    credentials: "same-origin",
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body = await response.json().catch(() => ({
    error: "The calendar service returned an unreadable response.",
  }));
  if (!response.ok)
    throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}
function refreshSnapshotColors(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    data: {
      ...snapshot.data,
      streams: refreshDefaultStreamColors(snapshot.data.streams),
    },
  };
}
export const loadCalendar = () =>
  request<Snapshot>("state").then(refreshSnapshotColors);
export const saveCalendar = (
  data: CalendarState,
  revision: number,
  csrfToken: string,
  alert?: import("./notices").EventAlert,
) =>
  request<Snapshot>("state", {
    method: "PUT",
    headers: { "X-CSRF-Token": csrfToken },
    body: JSON.stringify({ data, revision, alert }),
  }).then(refreshSnapshotColors);
export const login = (username: string, password: string) =>
  request<{ role: "Admin"; csrfToken: string }>("login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
export const logout = (csrfToken?: string) =>
  request("logout", {
    method: "POST",
    headers: { "X-CSRF-Token": csrfToken || "" },
    body: "{}",
  });
