import { useNavigate } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";

import { MessengerPage, type MessengerSearch } from "../components/messenger/MessengerPage";

export const Route = createFileRoute("/_chat/space")({
  validateSearch: (raw: Record<string, unknown>): MessengerSearch => ({
    ...(typeof raw.channel === "string" && raw.channel ? { channel: raw.channel } : {}),
    ...(typeof raw.thread === "number" && Number.isFinite(raw.thread)
      ? { thread: raw.thread }
      : {}),
    ...(raw.tasks === "1" || raw.tasks === 1 ? { tasks: "1" } : {}),
    ...(raw.settings === "1" || raw.settings === 1 ? { settings: "1" } : {}),
    // The router reads a bare number as a number, so `mock=1` arrives as `1`.
    ...(raw.mock === "1" || raw.mock === 1 ? { mock: "1" } : {}),
  }),
  component: SpaceRoute,
});

function SpaceRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  return (
    <MessengerPage
      search={search}
      onSearch={(next) =>
        void navigate({ to: "/space", search: next, replace: true, resetScroll: false })
      }
    />
  );
}
