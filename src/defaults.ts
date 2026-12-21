import type { Stream, EmergencySection } from "./types.js";

export const leadershipStream: Stream = {
  id: "leadership",
  name: "Leadership/Ownership",
  color: "#DC143C",
  icon: "briefcase",
  active: true,
  sortOrder: 8,
};

export const defaultStreams: Stream[] = [
  {
    id: "team",
    name: "Team and Basketball Operations",
    color: "#A855F7",
    icon: "basketball",
    active: true,
    sortOrder: 0,
  },
  {
    id: "travel",
    name: "Travel and Transportation",
    color: "#0EA5E9",
    icon: "airplane",
    active: true,
    sortOrder: 1,
  },
  {
    id: "staff",
    name: "Staff Operations",
    color: "#10B981",
    icon: "users",
    active: true,
    sortOrder: 2,
  },
  {
    id: "partners",
    name: "Corporate Partnerships and VIP",
    color: "#F97316",
    icon: "handshake",
    active: true,
    sortOrder: 3,
  },
  {
    id: "community",
    name: "Community Impact",
    color: "#F5B800",
    icon: "heart",
    active: true,
    sortOrder: 4,
  },
  {
    id: "media",
    name: "Media, Content, and Communications",
    color: "#4F6EF7",
    icon: "camera",
    active: true,
    sortOrder: 5,
  },
  {
    id: "entertainment",
    name: "Entertainment and Game Presentation",
    color: "#EC4899",
    icon: "microphone",
    active: true,
    sortOrder: 6,
  },
  {
    id: "security",
    name: "Security, Medical, and Facilities",
    color: "#647D96",
    icon: "shield",
    active: true,
    sortOrder: 7,
  },
  leadershipStream,
];

// Refresh the original palette on existing calendars without replacing custom colors.
const originalStreamColors: Record<string, string> = {
  team: "#7A4E9D",
  travel: "#247BA0",
  staff: "#4B6B58",
  partners: "#A64B2A",
  community: "#C07A12",
  media: "#3E5AA9",
  entertainment: "#9B335F",
  security: "#55606A",
};

export function refreshDefaultStreamColors(streams: Stream[]): Stream[] {
  return streams.map((stream) => {
    const updated = defaultStreams.find(({ id }) => id === stream.id);
    return updated &&
      stream.color.toUpperCase() === originalStreamColors[stream.id]
      ? { ...stream, color: updated.color }
      : stream;
  });
}

export const defaultEmergencySections: EmergencySection[] = [
  {
    id: "section-0",
    title: "Immediate emergency guidance",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Trip-wide",
    status: "Pending NBA",
    order: 0,
  },
  {
    id: "section-1",
    title: "NBA emergency protocol",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Trip-wide",
    status: "Pending NBA",
    order: 1,
  },
  {
    id: "section-2",
    title: "SS&E trip command and escalation contacts",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Trip-wide",
    status: "Pending NBA",
    order: 2,
  },
  {
    id: "section-3",
    title: "Security contacts",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Paris",
    status: "Pending NBA",
    order: 3,
  },
  {
    id: "section-4",
    title: "Medical support and approved facilities",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Paris",
    status: "Pending NBA",
    order: 4,
  },
  {
    id: "section-5",
    title: "Hotel emergency information",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Paris",
    status: "Pending NBA",
    order: 5,
  },
  {
    id: "section-6",
    title: "Venue and arena emergency information",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Paris",
    status: "Pending NBA",
    order: 6,
  },
  {
    id: "section-7",
    title: "Transportation emergency instructions",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Manchester",
    status: "Pending NBA",
    order: 7,
  },
  {
    id: "section-8",
    title: "Lost passport or credential procedure",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Manchester",
    status: "Pending NBA",
    order: 8,
  },
  {
    id: "section-9",
    title: "Incident reporting procedure",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Trip-wide",
    status: "Pending NBA",
    order: 9,
  },
  {
    id: "section-10",
    title: "Evacuation, shelter, and severe-weather guidance",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Trip-wide",
    status: "Pending NBA",
    order: 10,
  },
  {
    id: "section-11",
    title: "Embassy or consular information",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "San Antonio",
    status: "Pending NBA",
    order: 11,
  },
  {
    id: "section-12",
    title: "Official documents and links",
    guidance: "Approved information has not been added. Awaiting review.",
    location: "Trip-wide",
    status: "Pending NBA",
    order: 12,
  },
];
