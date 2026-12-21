import {
  CaretLeft,
  CaretRight,
  Export,
  X,
  CalendarBlank,
  CalendarDots,
  CalendarCheck,
  Gear,
  List,
  MagnifyingGlass,
  Plus,
  ShieldWarning,
  SlidersHorizontal,
  UsersThree,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState, useRef } from "react";
import { defaultStreams } from "./defaults";
import { addDays, format, parseISO } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { loadCalendar, saveCalendar, logout } from "./api";
import { type CalendarState, type Snapshot } from "./shared";
import AdminAccess from "./components/AdminAccess";
import HomeScreenGuide from "./components/HomeScreenGuide";
import { readPreferences, savePreferences } from "./preferences";
import {
  MonthView,
  UpcomingView,
  TodayView,
  WeekView,
} from "./components/CalendarViews";
import EventSheet from "./components/EventSheet";
import StreamSettings from "./components/StreamSettings";
import EmergencyPage from "./components/EmergencyPage";

import { DESKTOP_VIEW_ORDER } from "./navigation";
import type { CalendarEvent, CalendarView } from "./types";

import { Notifications, useNotices } from "./components/Notifications";
import type { EventAlert } from "./notices";
import { useBackground } from "./backgrounds";
import { LaunchIntro } from "./components/LaunchIntro";
import {
  CITY_TIME_ZONES,
  eventLocalDate,
  type SecondaryCity,
} from "./utils/time";
import { deleteStreamSafely } from "./utils/streams";
import {
  TRIP_START,
  TRIP_END,
  DEFAULT_WEEK_START,
  defaultAgendaDate,
  tripDate,
  upcomingDates,
  UPCOMING_DAYS,
  tripWeekDates,
} from "./utils/trip";

function parisTime(date: string, minutes: number) {
  const midnight = fromZonedTime(date + "T00:00", "Europe/Paris");
  return new Date(midnight.getTime() + minutes * 60000).toISOString();
}

const blankEvent = (date: string, start = 540, end = 600): CalendarEvent => ({
  id: crypto.randomUUID(),
  title: "",
  startAt: parisTime(date, start),
  endAt: parisTime(date, end),
  timeZone: "Europe/Paris",
  city: "Paris",
  allDay: false,
  streamIds: ["staff"],
  location: "",
  meetingPoint: "",
  owner: "",
  audience: "All staff",
  status: "Confirmed",
});

export default function App() {
  const background = useBackground();
  const [preferences] = useState(readPreferences);
  const [showHomeScreenGuide, setShowHomeScreenGuide] = useState(false);
  const [density, setDensity] = useState(preferences.density);
  const sequence = useRef(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showAccess, setShowAccess] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [now, setNow] = useState(() => new Date());
  const notifications = useNotices(snapshot?.csrfToken);
  const events = snapshot?.data.events || [];
  const streams = snapshot?.data.streams || [];
  const emergencySections = snapshot?.data.emergencySections || [];
  const role = snapshot?.role || "Viewer";
  const refresh = async () => {
    const request = ++sequence.current;
    try {
      const next = await loadCalendar();
      if (request !== sequence.current) return;
      setSnapshot((current) =>
        !current || next.revision >= current.revision ? next : current,
      );
      setLoadError("");
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Unable to load the calendar.",
      );
    }
  };
  const persist = async (data: CalendarState, alert?: EventAlert) => {
    if (!snapshot || role !== "Admin")
      throw new Error("Admin sign-in is required to make changes.");
    ++sequence.current;
    setStatusMessage("");
    setSaving(true);
    setSaveError("");
    try {
      const next = await saveCalendar(
        data,
        snapshot.revision,
        snapshot.csrfToken || "",
        alert,
      );
      setSnapshot(next);
      void notifications.refresh();
      setStatusMessage("Saved to the shared calendar.");
    } catch (e) {
      setSaveError(
        e instanceof Error ? e.message : "Changes could not be saved.",
      );
      throw e;
    } finally {
      setSaving(false);
    }
  };
  const apply = (change: Partial<CalendarState>, alert?: EventAlert) =>
    persist({ ...snapshot!.data, ...change }, alert);
  const [view, setView] = useState<CalendarView>(preferences.view);
  const [selectedDate, setSelectedDate] = useState(() =>
    preferences.view === "today" || preferences.view === "upcoming"
      ? defaultAgendaDate()
      : preferences.selectedDate,
  );
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(
    null,
  );
  const [sheetMode, setSheetMode] = useState<"view" | "edit">("view");

  const [search, setSearch] = useState(preferences.search);
  const [activeStreams, setActiveStreams] = useState<string[]>(
    preferences.activeStreams,
  );
  const [showFilters, setShowFilters] = useState(false);
  const filterPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showFilters) filterPanel.current?.scrollIntoView({ block: "nearest" });
  }, [showFilters]);
  const [showSettings, setShowSettings] = useState(false);
  const [showManchester, setShowManchester] = useState(
    preferences.showManchester,
  );
  const [showCentral, setShowCentral] = useState(preferences.showCentral);
  useEffect(() => {
    if (view !== "emergency")
      savePreferences({
        view,
        selectedDate,
        activeStreams,
        search,
        showCentral,
        showManchester,
        density,
      });
  }, [
    view,
    selectedDate,
    activeStreams,
    search,
    showCentral,
    showManchester,
    density,
  ]);

  useEffect(() => {
    void refresh();
    const updateClock = () => setNow(new Date());
    const timer = setInterval(updateClock, 60000);
    document.addEventListener("visibilitychange", updateClock);
    window.addEventListener("pageshow", updateClock);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", updateClock);
      window.removeEventListener("pageshow", updateClock);
    };
  }, []);
  useEffect(() => {
    if (
      selectedEvent ||
      showSettings ||
      showAccess ||
      saving ||
      (view === "emergency" && role === "Admin")
    )
      return;
    const timer = setInterval(() => void refresh(), 30000);
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [selectedEvent, showSettings, showAccess, saving, view, role]);
  useEffect(() => {
    if (!statusMessage) return;
    const timer = setTimeout(() => setStatusMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [statusMessage]);
  useEffect(() => {
    document.title =
      view === "emergency"
        ? "Emergency | Les Spurs 2027"
        : "Les Spurs 2027 | Operations Calendar";
  }, [view]);

  const filteredEvents = useMemo(
    () =>
      events.filter((event) => {
        const query = search.trim().toLowerCase();
        const matchesQuery =
          !query ||
          [
            event.title,
            event.location,
            event.owner,
            event.description,
            event.transportationNotes,
          ].some((value) => value?.toLowerCase().includes(query));
        const matchesStream =
          activeStreams.filter((id) =>
            streams.some((stream) => stream.id === id),
          ).length === 0 ||
          event.streamIds.some((id) => activeStreams.includes(id));
        const date = eventLocalDate(event);
        return (
          date >= TRIP_START &&
          date <= TRIP_END &&
          matchesQuery &&
          matchesStream
        );
      }),
    [events, streams, search, activeStreams],
  );

  const visibleStreams = streams
    .filter((stream) => stream.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const selectedStreamIds = activeStreams.filter((id) =>
    streams.some((stream) => stream.id === id),
  );
  const activeFilterCount = selectedStreamIds.length + (search.trim() ? 1 : 0);
  const clearFilters = () => {
    setActiveStreams([]);
    setSearch("");
  };
  const upcomingStart = defaultAgendaDate(now);
  useEffect(() => {
    if (view === "upcoming") setSelectedDate(upcomingStart);
  }, [view, upcomingStart]);

  const changeView = (next: CalendarView) => {
    if (next === "emergency") window.scrollTo(0, 0);
    if (next === "week") setSelectedDate(DEFAULT_WEEK_START);
    if (next === "today" || next === "upcoming")
      setSelectedDate(defaultAgendaDate());
    setView(next);
  };
  const rangeDates =
    view === "week"
      ? tripWeekDates(selectedDate)
      : view === "upcoming"
        ? upcomingDates(selectedDate)
        : [selectedDate];
  const rangeStart = rangeDates[0];
  const rangeEnd = rangeDates[rangeDates.length - 1];
  const rangeLabel =
    view === "month"
      ? "January 2027"
      : view === "today"
        ? format(parseISO(selectedDate), "EEEE, MMM d")
        : `${format(parseISO(rangeStart), "MMM d")}–${format(parseISO(rangeEnd), rangeStart.slice(0, 7) === rangeEnd.slice(0, 7) ? "d" : "MMM d")}`;
  const navigationUnit =
    view === "today"
      ? "day"
      : view === "upcoming"
        ? `${UPCOMING_DAYS} days`
        : view === "month"
          ? "month"
          : "week";
  const navigate = (direction: number) => {
    const days = view === "today" ? 1 : view === "upcoming" ? UPCOMING_DAYS : 7;
    setSelectedDate(
      tripDate(
        format(
          addDays(
            parseISO(view === "week" ? rangeStart : selectedDate),
            direction * days,
          ),
          "yyyy-MM-dd",
        ),
      ),
    );
  };
  const resultCount = filteredEvents.filter(
    (event) =>
      view === "month" ||
      (eventLocalDate(event) >= rangeStart &&
        eventLocalDate(event) <= rangeEnd),
  ).length;

  const openEvent = (event: CalendarEvent) => {
    setSelectedEvent(event);
    setSheetMode("view");
  };
  const saveEvent = async (event: CalendarEvent, alert?: EventAlert) => {
    await apply(
      {
        events: events.some((e) => e.id === event.id)
          ? events.map((e) => (e.id === event.id ? event : e))
          : [...events, event],
      },
      alert,
    );
    setSelectedEvent(event);
    setSheetMode("view");
  };
  const deleteEvent = async (id: string) => {
    await apply({ events: events.filter((e) => e.id !== id) });
    setSelectedEvent(null);
  };
  const addEvent = (date = selectedDate, start?: number, end?: number) => {
    const event = blankEvent(date, start, end);
    event.streamIds = streams.some((s) => s.id === "staff")
      ? ["staff"]
      : streams
          .filter((s) => s.active)
          .slice(0, 1)
          .map((s) => s.id);
    setSelectedEvent(event);
    setSheetMode("edit");
  };
  const dayClick = (date: string) => {
    setSelectedDate(tripDate(date));
    setView("today");
  };
  const deleteStream = async (id: string, replacementId?: string) => {
    try {
      const next = deleteStreamSafely(streams, events, id, replacementId);
      await apply({ streams: next.streams, events: next.events });
      setActiveStreams((current) => current.filter((item) => item !== id));
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Unable to delete stream",
      );
      throw error;
    }
  };

  const secondaryCities: SecondaryCity[] = [];
  if (showManchester) secondaryCities.push("Manchester");
  if (showCentral) secondaryCities.push("San Antonio");
  const viewProps = {
    now: now.toISOString(),
    events: filteredEvents,
    streams,
    selectedDate,
    secondaryCities,
    density,
    onEventClick: openEvent,
    onDayClick: dayClick,
  };

  return (
    <div
      className="app-shell"
      data-background={background}
      style={
        {
          "--trip-photo":
            background === "court"
              ? "none"
              : `url("/backgrounds/${background}.jpg")`,
        } as React.CSSProperties
      }
    >
      {!loadError && <LaunchIntro key={background} />}
      <a className="skip-link" href="#calendar-content">
        Skip to calendar
      </a>
      <header className="brand-header">
        <div className="brand-lockup">
          <img src="/brand/les-spurs-white.png" alt="Les Spurs 2027" />
          <div>
            <span>Paris, France</span>
            <strong>2027 Global Games Calendar</strong>
          </div>
        </div>
        <div className="trip-clocks">
          {Object.entries(CITY_TIME_ZONES).map(([city, zone]) => (
            <span key={city}>
              {city} <b>{formatInTimeZone(now, zone, "EEE h:mm a")}</b>
            </span>
          ))}
          <span className="access-mode">
            {role === "Admin" ? "Admin editing enabled" : "Read-only"}
          </span>
        </div>
        <div className="header-actions">
          <Notifications
            api={notifications}
            csrf={snapshot?.csrfToken}
            events={events}
            openEvent={openEvent}
            ready={!!snapshot}
          />
          <button
            className="header-icon home-screen-button"
            aria-label="Save to Home Screen"
            onClick={() => setShowHomeScreenGuide(true)}
          >
            <Export size={22} />
            <span>Save to Home Screen</span>
          </button>
          {role === "Admin" ? (
            <button
              className="secondary-button"
              onClick={async () => {
                try {
                  await logout(snapshot?.csrfToken);
                  setSelectedEvent(null);
                  setShowSettings(false);
                  await refresh();
                } catch (e) {
                  setSaveError(
                    e instanceof Error ? e.message : "Unable to sign out",
                  );
                }
              }}
            >
              Sign out
            </button>
          ) : (
            <button
              className="secondary-button"
              onClick={() => setShowAccess(true)}
            >
              Admin sign-in
            </button>
          )}
          {role === "Admin" && (
            <button
              className="header-icon"
              onClick={() => setShowSettings(true)}
              aria-label="Manage streams"
            >
              <Gear size={22} />
            </button>
          )}
        </div>
      </header>

      {(loadError || saveError) && (
        <div className="service-message" role="alert">
          <p>{saveError || loadError}</p>
          <button
            onClick={() => {
              if (
                !window.confirm(
                  "Reload the latest shared calendar? Unsaved changes in open editors will be discarded.",
                )
              )
                return;
              setSelectedEvent(null);
              setShowSettings(false);
              setSaveError("");
              void refresh();
            }}
          >
            Reload shared calendar
          </button>
        </div>
      )}
      {!snapshot && !loadError && (
        <p className="service-message" role="status">
          Loading shared calendar…
        </p>
      )}
      {statusMessage && (
        <p className="service-message" role="status">
          {statusMessage}
        </p>
      )}
      <main className="calendar-shell">
        <aside className="desktop-sidebar">
          <div className="sidebar-section">
            <h2>Views</h2>
            {DESKTOP_VIEW_ORDER.filter((item) => item !== "emergency").map(
              (item) => (
                <button
                  key={item}
                  aria-current={view === item ? "page" : undefined}
                  className={view === item ? "is-active" : ""}
                  onClick={() => changeView(item)}
                >
                  {item === "today" ? (
                    <List />
                  ) : item === "upcoming" ? (
                    <CalendarCheck />
                  ) : item === "week" ? (
                    <CalendarDots />
                  ) : (
                    <CalendarBlank />
                  )}
                  {item === "today"
                    ? "Agenda"
                    : item[0].toUpperCase() + item.slice(1)}
                </button>
              ),
            )}
          </div>
          <div className="sidebar-section">
            <h2>Categories</h2>
            <button
              className={activeStreams.length === 0 ? "is-active" : ""}
              onClick={() => setActiveStreams([])}
            >
              All categories
            </button>
            {visibleStreams.map((stream) => (
              <button
                key={stream.id}
                onClick={() =>
                  setActiveStreams((current) =>
                    current.includes(stream.id)
                      ? current.filter((id) => id !== stream.id)
                      : [...current, stream.id],
                  )
                }
                aria-pressed={activeStreams.includes(stream.id)}
                className={activeStreams.includes(stream.id) ? "is-active" : ""}
              >
                <span
                  className="sidebar-swatch"
                  style={{ backgroundColor: stream.color }}
                />
                {stream.name}
              </button>
            ))}
          </div>
          <button
            className={`desktop-emergency-link ${view === "emergency" ? "is-active" : ""}`}
            onClick={() => changeView("emergency")}
          >
            <ShieldWarning size={21} />
            Emergency
          </button>
        </aside>

        <section className="calendar-main" id="calendar-content" tabIndex={-1}>
          {view !== "emergency" && (
            <>
              <div className="schedule-controls">
                <div className="calendar-toolbar">
                  <div className="range-navigation">
                    <button
                      className="toolbar-arrow"
                      aria-label={`Previous ${navigationUnit}`}
                      disabled={view === "month" || rangeStart <= TRIP_START}
                      onClick={() => navigate(-1)}
                    >
                      <CaretLeft size={20} />
                    </button>
                    <h1>{rangeLabel}</h1>
                    <button
                      className="toolbar-arrow"
                      aria-label={`Next ${navigationUnit}`}
                      disabled={view === "month" || rangeEnd >= TRIP_END}
                      onClick={() => navigate(1)}
                    >
                      <CaretRight size={20} />
                    </button>
                  </div>
                  <div className="toolbar-options">
                    <label className="date-picker">
                      <span className="sr-only">Date</span>
                      <input
                        type="date"
                        min={TRIP_START}
                        max={TRIP_END}
                        value={selectedDate}
                        onChange={(e) =>
                          e.target.value &&
                          setSelectedDate(tripDate(e.target.value))
                        }
                      />
                    </label>
                    <label className="view-picker">
                      <span className="sr-only">View</span>
                      <select
                        aria-label="Calendar view"
                        value={view}
                        onChange={(e) =>
                          changeView(e.target.value as CalendarView)
                        }
                      >
                        <option value="today">Agenda</option>
                        <option value="upcoming">Upcoming</option>
                        <option value="week">Week</option>
                        <option value="month">Month</option>
                      </select>
                    </label>
                    {view === "week" && (
                      <label className="density-picker">
                        <span className="sr-only">Spacing</span>
                        <select
                          aria-label="Calendar spacing"
                          value={density}
                          onChange={(e) =>
                            setDensity(e.target.value as typeof density)
                          }
                        >
                          <option value="comfortable">Comfortable</option>
                          <option value="compact">Compact</option>
                        </select>
                      </label>
                    )}
                  </div>
                </div>
                <div className="mobile-toolbar">
                  <button
                    className="filter-button"
                    aria-expanded={showFilters}
                    onClick={() => setShowFilters(!showFilters)}
                  >
                    <SlidersHorizontal size={19} />
                    Filters
                    {activeFilterCount > 0 && <span>{activeFilterCount}</span>}
                  </button>
                </div>

                <div className="search-row">
                  <label className="search-box">
                    <MagnifyingGlass size={19} />
                    <input
                      type="search"
                      placeholder="Search events"
                      aria-label="Search events, owners, locations"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <div
                    className="time-options"
                    role="group"
                    aria-label="Additional event times"
                  >
                    <label className="central-toggle">
                      <input
                        type="checkbox"
                        checked={showManchester}
                        onChange={(e) => setShowManchester(e.target.checked)}
                      />
                      Also show Manchester
                    </label>
                    <label className="central-toggle">
                      <input
                        type="checkbox"
                        checked={showCentral}
                        onChange={(e) => setShowCentral(e.target.checked)}
                      />
                      Also show <span className="ct-short">CT</span>
                      <span className="ct-long">Central Time</span>
                    </label>
                  </div>
                </div>
              </div>
              {showFilters && (
                <div className="mobile-filters" ref={filterPanel}>
                  <div className="filter-heading">
                    <strong>Filter categories</strong>
                    <button
                      onClick={() => {
                        setActiveStreams([]);
                        setSearch("");
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                  {visibleStreams.map((stream) => (
                    <button
                      key={stream.id}
                      aria-pressed={activeStreams.includes(stream.id)}
                      className={
                        activeStreams.includes(stream.id) ? "is-active" : ""
                      }
                      onClick={() =>
                        setActiveStreams((current) =>
                          current.includes(stream.id)
                            ? current.filter((id) => id !== stream.id)
                            : [...current, stream.id],
                        )
                      }
                    >
                      <span style={{ backgroundColor: stream.color }} />
                      {stream.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="calendar-summary">
                <p role="status">
                  <strong>
                    {resultCount} {resultCount === 1 ? "event" : "events"}
                  </strong>
                  {activeFilterCount > 0 ? " matching filters" : ""}{" "}
                  <span>· Times local to each event</span>
                </p>
                {activeFilterCount > 0 && (
                  <button className="text-button" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              </div>
              {activeFilterCount > 0 && (
                <div className="active-filters" aria-label="Active filters">
                  {search.trim() && (
                    <button
                      onClick={() => setSearch("")}
                      aria-label={`Remove search filter ${search}`}
                    >
                      Search: {search}
                      <X size={16} />
                    </button>
                  )}
                  {streams
                    .filter((stream) => selectedStreamIds.includes(stream.id))
                    .map((stream) => (
                      <button
                        key={stream.id}
                        onClick={() =>
                          setActiveStreams((current) =>
                            current.filter((id) => id !== stream.id),
                          )
                        }
                        aria-label={`Remove ${stream.name} filter`}
                      >
                        <span
                          className="filter-dot"
                          style={{ backgroundColor: stream.color }}
                        />
                        {stream.name}
                        <X size={16} />
                      </button>
                    ))}
                </div>
              )}
            </>
          )}

          {view === "today" && <TodayView {...viewProps} />}
          {view === "upcoming" && (
            <UpcomingView {...viewProps} dates={rangeDates} />
          )}
          {view === "week" && (
            <WeekView
              {...viewProps}
              allEvents={events}
              onCreate={role === "Admin" && !saving ? addEvent : undefined}
            />
          )}
          {view === "month" && <MonthView {...viewProps} />}
          {view === "emergency" && (
            <EmergencyPage
              sections={emergencySections}
              role={role}
              onChange={(sections) => apply({ emergencySections: sections })}
              onReset={() => Promise.resolve()}
              onReturn={() => changeView("today")}
            />
          )}
        </section>
      </main>

      <nav className="bottom-nav" aria-label="Primary navigation">
        <button
          className={view === "today" ? "is-active" : ""}
          onClick={() => changeView("today")}
        >
          <List />
          <span>Agenda</span>
        </button>
        <button
          className={
            ["upcoming", "week", "month"].includes(view) ? "is-active" : ""
          }
          onClick={() => changeView("week")}
        >
          <CalendarBlank />
          <span>Calendar</span>
        </button>
        <button
          onClick={() => {
            setShowFilters((current) => !current);
          }}
        >
          <UsersThree />
          <span>Filters</span>
        </button>
        {role === "Admin" ? (
          <button onClick={() => setShowSettings(true)}>
            <Gear />
            <span>Manage</span>
          </button>
        ) : (
          <button
            aria-label="Save to Home Screen"
            onClick={() => setShowHomeScreenGuide(true)}
          >
            <Export />
            <span>Save app</span>
          </button>
        )}
        <button
          className={
            view === "emergency" ? "is-active is-emergency" : "is-emergency"
          }
          onClick={() => changeView("emergency")}
        >
          <ShieldWarning />
          <span>Emergency</span>
        </button>
      </nav>

      {role !== "Viewer" && view !== "emergency" && (
        <button
          className="fab"
          disabled={!snapshot || saving}
          onClick={() => addEvent()}
          aria-label="Add event"
        >
          <Plus size={26} weight="bold" />
        </button>
      )}

      {showHomeScreenGuide && (
        <HomeScreenGuide onClose={() => setShowHomeScreenGuide(false)} />
      )}
      {showAccess && (
        <AdminAccess
          onClose={() => setShowAccess(false)}
          onSignedIn={refresh}
        />
      )}
      <EventSheet
        event={selectedEvent}
        feed={notifications.feed}
        streams={streams}
        role={role}
        secondaryCities={secondaryCities}
        mode={sheetMode}
        onClose={() => setSelectedEvent(null)}
        onEdit={() => setSheetMode("edit")}
        onSave={saveEvent}
        onDelete={deleteEvent}
        saving={saving}
      />
      {showSettings && (
        <StreamSettings
          onNotifications={() => {
            setShowSettings(false);
            notifications.setOpen(true);
            void notifications.refresh();
          }}
          streams={streams}
          events={events}
          onChange={(next) => apply({ streams: next })}
          onDelete={deleteStream}
          onReset={async () => {
            await apply({ streams: defaultStreams });
            setActiveStreams([]);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
