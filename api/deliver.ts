import { productionDatabase } from "../server/database.js";
import { queue, worker } from "../server/notifications.js";
export default {
  fetch: queue.handleCallback<{ due: number } | { probe: string }>(
    async (message) => {
      if ("probe" in message) {
        await productionDatabase().query(
          "UPDATE queue_checks SET completed=now() WHERE id=$1",
          [message.probe],
        );
        return;
      }
      const { due } = message;
      if (!Number.isFinite(due) || !process.env.APP_ORIGIN)
        throw new Error("Invalid delivery configuration");
      await worker(productionDatabase(), process.env.APP_ORIGIN.trim(), due);
    },
  ),
};
