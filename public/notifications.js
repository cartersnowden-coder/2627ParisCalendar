self.addEventListener("push", (event) => {
  const n = event.data.json();
  event.waitUntil(
    self.registration.showNotification(
      n.priority && n.priority !== "General"
        ? n.priority + " · " + n.title
        : n.title,
      {
        body: n.message,
        icon: "/icons/icon-192.png",
        tag: n.id,
        data: { eventId: n.eventId, id: n.id },
      },
    ),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { id, eventId } = event.notification.data;
  const url = new URL("/", self.location.origin);
  url.searchParams.set("notice", id);
  if (eventId) url.searchParams.set("event", eventId);
  event.waitUntil(self.clients.openWindow(url.href));
});
