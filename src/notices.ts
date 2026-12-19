import { z } from "zod";
const copy = z.string().trim().min(1).max(360);
export const lead = z.union([z.literal(15), z.literal(30), z.literal(60)]);
export const eventAlert = z.object({
  eventId: z.string().min(1).max(500),
  message: copy.optional(),
  minutes: lead.optional(),
  reminder: copy.optional(),
});
export type EventAlert = z.infer<typeof eventAlert>;
export const announcement = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(80),
  message: copy,
  priority: z.enum(["General", "Important", "Urgent"]),
  kind: z.enum(["Announcement", "Daily briefing"]),
  eventId: z.string().min(1).max(500).optional(),
  due: z.string().datetime().optional(),
});
export type Announcement = z.infer<typeof announcement>;
export type Notice = Omit<Announcement, "kind" | "due"> & {
  kind: Announcement["kind"] | "Reminder" | "Event update";
  due: string;
  published: string | null;
  minutes?: 15 | 30 | 60;
  accepted?: number;
  failed?: number;
  pending?: number;
};
export interface Feed {
  notices: Notice[];
  scheduled?: Notice[];
  devices?: number;
  publicKey: string;
}
