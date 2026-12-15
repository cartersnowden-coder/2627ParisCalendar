import type { CalendarState, Snapshot } from "./shared";
async function request<T>(action: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/calendar?action=${action}`, {
    credentials: "same-origin",
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body = await response
    .json()
    .catch(() => ({
      error: "The calendar service returned an unreadable response.",
    }));
  if (!response.ok)
    throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}
export const loadCalendar = () => request<Snapshot>("state");
export const saveCalendar = (
  data: CalendarState,
  revision: number,
  csrfToken: string,
) =>
  request<Snapshot>("state", {
    method: "PUT",
    headers: { "X-CSRF-Token": csrfToken },
    body: JSON.stringify({ data, revision }),
  });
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
