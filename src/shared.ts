import { z } from "zod";
const text = z.string().trim().min(1).max(500);
const eventDetail = z.string().trim().max(500);
const optionalText = z.string().max(20000).optional();
const instant = z
  .string()
  .refine(
    (v) => Number.isFinite(Date.parse(v)),
    "Choose a valid date and time",
  );
const zone = z.string().refine((v) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: v });
    return true;
  } catch {
    return false;
  }
}, "Choose a valid time zone");
export const eventSchema = z
  .object({
    id: text,
    title: z.string().trim().min(1, "Enter an event title").max(500),
    startAt: instant,
    endAt: instant,
    timeZone: zone,
    city: text,
    allDay: z.boolean(),
    streamIds: z
      .array(text)
      .min(1, "Choose at least one stream")
      .max(30)
      .refine((v) => new Set(v).size === v.length, "Streams must be unique"),
    location: eventDetail,
    meetingPoint: eventDetail,
    owner: eventDetail,
    audience: eventDetail,
    status: z.enum(["Confirmed", "Tentative", "Changed", "Canceled"]),
    description: optionalText,
    transportationNotes: optionalText,
    gamePresentationNotes: optionalText,
    changeNote: optionalText,
    updatedAt: instant.optional(),
    recurring: z.boolean().optional(),
    flight: z
      .object({
        origin: text,
        originTimeZone: zone,
        destination: text,
        destinationTimeZone: zone,
        arrivalAt: instant,
        flightNumber: z.string().max(100).optional(),
      })
      .optional(),
  })
  .refine((e) => Date.parse(e.endAt) > Date.parse(e.startAt), {
    message: "End must be after start",
    path: ["endAt"],
  });
export const streamSchema = z.object({
  id: text,
  name: text,
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  icon: text,
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
});
export const emergencySchema = z
  .object({
    id: text,
    title: text,
    guidance: z.string().trim().min(1).max(20000),
    location: z.enum(["Trip-wide", "Paris", "Manchester", "San Antonio"]),
    status: z.enum(["Pending NBA", "Draft", "Confirmed"]),
    order: z.number().int().min(0).max(1000),
    contactLabel: optionalText,
    phone: z.string().max(100).optional(),
    documentLabel: optionalText,
    url: z
      .string()
      .max(2000)
      .refine((v) => {
        if (!v) return true;
        try {
          return new URL(v).protocol === "https:";
        } catch {
          return false;
        }
      }, "Use an https URL")
      .optional(),
    sourceOwner: optionalText,
    updatedAt: instant.optional(),
    sampleOnly: z.boolean().optional(),
    primary: z.boolean().optional(),
  })
  .refine(
    (s) =>
      s.status !== "Confirmed" ||
      (!s.sampleOnly && Boolean(s.sourceOwner?.trim())),
    {
      message:
        "Confirmed emergency information requires an official source / owner",
      path: ["sourceOwner"],
    },
  );
export const calendarSchema = z
  .object({
    events: z.array(eventSchema).max(5000),
    streams: z.array(streamSchema).min(1).max(100),
    emergencySections: z.array(emergencySchema).max(200),
  })
  .superRefine((state, ctx) => {
    for (const key of ["events", "streams", "emergencySections"] as const)
      if (new Set(state[key].map((v) => v.id)).size !== state[key].length)
        ctx.addIssue({
          code: "custom",
          message: `Duplicate ${key} IDs`,
          path: [key],
        });
    const ids = new Set(state.streams.map((s) => s.id));
    state.events.forEach((e, i) => {
      if (e.streamIds.some((id) => !ids.has(id)))
        ctx.addIssue({
          code: "custom",
          message: "Event refers to a missing stream",
          path: ["events", i, "streamIds"],
        });
    });
  });
export type CalendarState = z.infer<typeof calendarSchema>;
export interface Snapshot {
  revision: number;
  data: CalendarState;
  updatedAt: string;
  role: "Admin" | "Viewer";
  csrfToken?: string;
}
export const emptyCalendar: CalendarState = {
  events: [],
  streams: [],
  emergencySections: [],
};
