import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import "~/index.css";
import "~/components/ChatView";
import { getMessengerUiState, updateMockSpace } from "~/components/messenger/messengerUiStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { globalRightPanelRef, useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { act, render } from "../../test/render";

vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

it("shares one global right panel across Mira Bot (/space) and session views", async () => {
  await page.viewport(1440, 900);
  const thread = threadWithHistory("thread-global-panel", 1);
  using _environment = installFakeEnvironment([thread]);
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const panelRef = globalRightPanelRef(ENVIRONMENT_ID);
  useRightPanelStore.getState().removeThread(panelRef);

  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  await using _app = await render(<AppRoot router={router} />, {
    router: false,
  });

  // Open a global file surface and a session-only Diff surface on the session page.
  await expect
    .poll(() => document.querySelector("[data-chat-column]"), { timeout: 10000 })
    .not.toBeNull();
  act(() => {
    const store = useRightPanelStore.getState();
    store.openFile(panelRef, "README.md");
    store.open(panelRef, "diff");
  });
  await expect.element(page.getByRole("button", { name: "README.md", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Diff", exact: true })).toBeVisible();

  // Navigate to Mira Bot (/space) — README.md stays open in the same global panel while Diff hides.
  await act(async () => {
    await router.navigate({ to: "/space", search: { mock: "1" } });
  });
  await expect
    .poll(() => document.querySelector('[data-preview-panel-mode="inline"]'))
    .not.toBeNull();
  await expect.element(page.getByRole("button", { name: "README.md", exact: true })).toBeVisible();
  await expect
    .element(page.getByRole("button", { name: "Diff", exact: true }))
    .not.toBeInTheDocument();

  // Close the global right panel from its toggle, then reopen it from Mira Bot's header button.
  await userEvent.click(page.getByRole("button", { name: "Toggle right panel" }));
  await expect.poll(() => document.querySelector('[data-preview-panel-mode="inline"]')).toBeNull();
  const botToggle = page.getByRole("button", { name: "展开 / 收起右侧面板" });
  await expect.element(botToggle).toBeVisible();
  await userEvent.click(botToggle);
  await expect.element(page.getByRole("button", { name: "README.md", exact: true })).toBeVisible();

  // Return to the session page — both README.md and Diff are visible in the same global panel.
  await act(async () => {
    await router.navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: ENVIRONMENT_ID, threadId: thread.id },
    });
  });
  await expect.element(page.getByRole("button", { name: "README.md", exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Diff", exact: true })).toBeVisible();
});

it("opens a file linked in a bot message in the global right panel", async () => {
  await page.viewport(1440, 900);
  const thread = threadWithHistory("thread-bot-link", 1);
  using _environment = installFakeEnvironment([thread]);
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  useRightPanelStore.getState().removeThread(globalRightPanelRef(ENVIRONMENT_ID));

  // The coordinator's answer names a file of the session its private chat is bound to.
  const originalSpace = getMessengerUiState().mockSpace;
  using _restoreSpace = {
    [Symbol.dispose]: () => updateMockSpace(() => originalSpace),
  };
  updateMockSpace((space) => ({
    ...space,
    bindings: [{ roomId: "dm-lead", assistantId: "lead", threadId: thread.id }],
    messages: [
      ...space.messages,
      {
        seq: 9999,
        roomId: "dm-lead",
        by: "lead",
        at: space.now - 1000,
        text: "页面改好了，看 [notes.md](/workspace/render/notes.md)。",
        kind: "answer",
      },
    ],
  }));

  const router = getRouter(
    createMemoryHistory({ initialEntries: ["/space?mock=1&channel=dm-lead"] }),
  );
  await router.load();
  await using _app = await render(<AppRoot router={router} />, { router: false });

  const link = page.getByRole("link", { name: /notes\.md/ });
  await expect.element(link).toBeVisible();
  await userEvent.click(link);
  await expect.element(page.getByRole("button", { name: "notes.md", exact: true })).toBeVisible();
});
