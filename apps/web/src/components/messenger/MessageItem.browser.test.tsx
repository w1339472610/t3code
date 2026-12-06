import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { makeThreadFixture } from "../../test-fixtures";
import {
  globalRightPanelRef,
  selectActiveRightPanelSurface,
  useRightPanelStore,
} from "../../rightPanelStore";
import { readThreadShell, useProjects, useQuietThreadShell } from "../../state/entities";
import type { Project, Thread } from "../../types";
import { MessageItem } from "./MessageItem";
import {
  ME,
  type MxActions,
  type MxAssistant,
  type MxMessage,
  type MxRoom,
  type MxSpace,
} from "./messengerModel";
import "./messenger.css";

vi.mock("../../state/entities", { spy: true });

const assistant: MxAssistant = {
  id: "lead",
  name: "主管",
  tagline: "总助理",
  canDispatch: true,
  ink: "#8b5cf6",
  shape: "orb",
};

const room: MxRoom = {
  id: "dm-lead",
  kind: "dm",
  title: "主管",
  assistantId: "lead",
  members: [ME, "lead"],
  lastAt: 1_000,
  unread: 0,
};

const message: MxMessage = {
  seq: 12,
  roomId: "dm-lead",
  by: "lead",
  at: 1_000,
  text: "你好，有什么可以帮你？",
  kind: "answer",
};

const space: MxSpace = {
  assistants: [assistant],
  rooms: [room],
  messages: [message],
  bindings: [{ roomId: "dm-lead", assistantId: "lead", threadId: "bot:dm-lead:lead" }],
  now: 1_000,
};

function makeActions(): MxActions {
  return {
    openRoom: vi.fn(),
    openThread: vi.fn(),
    closePanel: vi.fn(),
    openTasks: vi.fn(),
    replyTo: vi.fn(),
    toggleReaction: vi.fn(),
    answer: vi.fn(),
    archiveTask: vi.fn(),
    send: vi.fn(),
    openSession: vi.fn(),
    openThreadSession: vi.fn(),
    sendToSession: vi.fn(),
    recallMessage: vi.fn(),
    deleteMessage: vi.fn(),
  };
}

it("shows new topic button and Mira-aligned vertical more menu", async () => {
  const actions = makeActions();
  const onOpenThread = vi.fn();
  await using screen = await render(
    <MessageItem
      space={space}
      sessions={[{ threadId: "thread-1", title: "测试会话" }]}
      message={message}
      now={1_000}
      userName="你"
      actions={actions}
      onOpenThread={onOpenThread}
    />,
    { router: false },
  );

  await userEvent.hover(screen.getByText("你好，有什么可以帮你？"));
  const newTopicBtn = screen.getByRole("button", { name: "新建话题" });
  await userEvent.click(newTopicBtn);
  expect(onOpenThread).toHaveBeenCalledExactlyOnceWith(message.seq);

  await userEvent.hover(screen.getByText("你好，有什么可以帮你？"));
  await userEvent.click(screen.getByRole("button", { name: "更多" }));

  const copyItem = page.getByRole("menuitem", { name: "复制文字" });
  await expect.element(copyItem).toBeVisible();
  await expect.element(page.getByRole("menuitem", { name: "转发" })).toBeVisible();
  await expect.element(page.getByRole("menuitem", { name: "打开会话" })).toBeVisible();
  await expect.element(page.getByRole("menuitem", { name: "发给会话" })).toBeVisible();
  await expect.element(page.getByRole("menuitem", { name: "更多" })).toBeVisible();
  await expect.element(page.getByRole("menuitem", { name: "撤回" })).toBeVisible();
  await expect.element(page.getByRole("menuitem", { name: "彻底删除" })).toBeVisible();

  const rect = copyItem.element().getBoundingClientRect();
  expect(rect.width).toBeGreaterThan(100);

  await userEvent.click(page.getByRole("menuitem", { name: "打开会话" }));
  expect(actions.openThreadSession).toHaveBeenCalledExactlyOnceWith("bot:dm-lead:lead", "主管");

  await userEvent.hover(screen.getByText("你好，有什么可以帮你？"));
  await userEvent.click(screen.getByRole("button", { name: "更多" }));
  await userEvent.click(page.getByRole("menuitem", { name: "撤回" }));
  expect(actions.recallMessage).toHaveBeenCalledExactlyOnceWith("dm-lead", 12);

  await userEvent.hover(screen.getByText("你好，有什么可以帮你？"));
  await userEvent.click(screen.getByRole("button", { name: "更多" }));
  await userEvent.click(page.getByRole("menuitem", { name: "彻底删除" }));
  expect(actions.deleteMessage).toHaveBeenCalledExactlyOnceWith("dm-lead", 12);
});

const ENVIRONMENT_ID = EnvironmentId.make("env-bot");
const SESSION_THREAD_ID = ThreadId.make("session-1");

function project(): Project {
  return {
    id: ProjectId.make("project-1"),
    environmentId: ENVIRONMENT_ID,
    title: "站点",
    workspaceRoot: "/repo",
    repositoryIdentity: null,
    defaultModelSelection: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    scripts: [],
  };
}

/** An empty right panel for one test, emptied again when it ends. */
function emptyRightPanel(): Disposable {
  const empty = () => useRightPanelStore.setState({ byThreadKey: {} });
  empty();
  return { [Symbol.dispose]: empty };
}

/** The session a message is bound to, and the project its files are read from. */
function stubSession(session: Thread, project: Project): Disposable {
  vi.mocked(useQuietThreadShell).mockImplementation((ref) =>
    ref?.threadId === SESSION_THREAD_ID ? session : null,
  );
  vi.mocked(readThreadShell).mockImplementation((ref) =>
    ref.threadId === SESSION_THREAD_ID ? session : null,
  );
  vi.mocked(useProjects).mockReturnValue([project]);
  return {
    [Symbol.dispose]() {
      vi.mocked(useQuietThreadShell).mockReset();
      vi.mocked(readThreadShell).mockReset();
      vi.mocked(useProjects).mockReset();
    },
  };
}

it("opens a file linked in an assistant's message in the global right panel, under its session's project", async () => {
  using _panel = emptyRightPanel();
  using _session = stubSession(
    makeThreadFixture({
      environmentId: ENVIRONMENT_ID,
      id: SESSION_THREAD_ID,
      projectId: ProjectId.make("project-1"),
    }),
    project(),
  );
  const linked: MxMessage = {
    ...message,
    seq: 13,
    text: "改好了，看 [notes.md](/repo/docs/notes.md:3)。",
  };
  await using screen = await render(
    <MessageItem
      space={{
        assistants: [assistant],
        rooms: [room],
        messages: [linked],
        bindings: [{ roomId: "dm-lead", assistantId: "lead", threadId: SESSION_THREAD_ID }],
        now: 1_000,
      }}
      environmentId={ENVIRONMENT_ID}
      message={linked}
      now={1_000}
      userName="你"
      actions={makeActions()}
      onOpenThread={vi.fn()}
    />,
  );

  await userEvent.click(screen.getByRole("link", { name: /notes\.md/ }));

  const { byThreadKey } = useRightPanelStore.getState();
  expect(
    selectActiveRightPanelSurface(byThreadKey, globalRightPanelRef(ENVIRONMENT_ID)),
  ).toMatchObject({
    kind: "file",
    relativePath: "docs/notes.md",
    revealLine: 3,
    workspaceRoot: "/repo",
    projectName: "站点",
    projectId: "project-1",
  });
  expect(
    selectActiveRightPanelSurface(byThreadKey, scopeThreadRef(ENVIRONMENT_ID, SESSION_THREAD_ID)),
  ).toBeNull();
});

it("opens an absolute link in the global right panel when the message has no session", async () => {
  using _panel = emptyRightPanel();
  const hall: MxRoom = {
    id: "hall",
    kind: "channel",
    title: "大厅",
    members: [ME, "lead"],
    lastAt: 1_000,
    unread: 0,
  };
  const shout: MxMessage = {
    seq: 21,
    roomId: "hall",
    by: "lead",
    at: 1_000,
    text: "首页在 [index.html](/site/public/index.html)。",
    kind: "answer",
  };
  await using screen = await render(
    <MessageItem
      space={{
        assistants: [assistant],
        rooms: [hall],
        messages: [shout],
        bindings: [],
        now: 1_000,
      }}
      environmentId={ENVIRONMENT_ID}
      message={shout}
      now={1_000}
      userName="你"
      actions={makeActions()}
      onOpenThread={vi.fn()}
    />,
  );

  await userEvent.click(screen.getByRole("link", { name: /index\.html/ }));

  expect(
    selectActiveRightPanelSurface(
      useRightPanelStore.getState().byThreadKey,
      globalRightPanelRef(ENVIRONMENT_ID),
    ),
  ).toMatchObject({ kind: "file", relativePath: "/site/public/index.html" });
});
