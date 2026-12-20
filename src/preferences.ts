import type { CalendarView } from "./types";
import { DEFAULT_WEEK_START, tripDate } from "./utils/trip";

export interface CalendarPreferences {
  view: CalendarView;
  selectedDate: string;
  activeStreams: string[];
  search: string;
  showCentral: boolean;
  showManchester: boolean;
  density: "comfortable" | "compact";
}
export const PREFERENCES_KEY = "les-spurs-calendar-preferences-v1";
export function readPreferences(): CalendarPreferences {
  const defaults: CalendarPreferences = {
    view: window.matchMedia("(max-width: 900px)").matches ? "today" : "week",
    selectedDate: DEFAULT_WEEK_START,
    activeStreams: [],
    search: "",
    showCentral: false,
    showManchester: false,
    density: "comfortable",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "null");
    if (!saved || typeof saved !== "object") return defaults;
    if (saved.view === "three-day") saved.view = "upcoming";
    return {
      view:
        saved.view === "month"
          ? "week"
          : ["today", "upcoming", "week"].includes(saved.view)
            ? saved.view
            : defaults.view,
      selectedDate:
        saved.view === "month"
          ? DEFAULT_WEEK_START
          : typeof saved.selectedDate === "string"
            ? tripDate(saved.selectedDate)
            : defaults.selectedDate,
      activeStreams: Array.isArray(saved.activeStreams)
        ? saved.activeStreams
            .filter((id: unknown) => typeof id === "string")
            .slice(0, 100)
        : [],
      search:
        typeof saved.search === "string" ? saved.search.slice(0, 500) : "",
      showCentral: saved.showCentral === true,
      showManchester: saved.showManchester === true,
      density: saved.density === "compact" ? "compact" : "comfortable",
    };
  } catch {
    return defaults;
  }
}
export function savePreferences(preferences: CalendarPreferences) {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    /* Browsing still works when storage is unavailable. */
  }
}
