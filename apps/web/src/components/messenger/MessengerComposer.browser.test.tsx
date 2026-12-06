import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { MessengerComposer } from "./MessengerComposer";
import {
  ME,
  type MxActions,
  type MxAssistant,
  type MxMessage,
  type MxRoom,
  type MxSession,
  type MxSpace,
  type MxTask,
} from "./messengerModel";

const lead: MxAssistant = {
  id: "lead",
  name: "主管",
  tagline: "空间的协调者",
  canDispatch: true,
  ink: "#3f4fd8",
  shape: "orb",
};
const dev: MxAssistant = {
  id: "dev",
  name: "开发助手",
  tagline: "写代码、修 bug",
  canDispatch: false,
  ink: "#12b76a",
  shape: "squircle",
};
const channel: MxRoom = {
  id: "general",
  kind: "channel",
  title: "大厅",
  members: [ME, lead.id, dev.id],
  lastAt: 0,
  unread: 0,
};
const dm: MxRoom = {
  id: "dm-lead",
  kind: "dm",
  title: "主管",
  assistantId: lead.id,
  members: [ME, lead.id],
  lastAt: 0,
  unread: 0,
};
const weather: MxTask = {
  id: "t-1",
  title: "查天气",
  requesterId: lead.id,
  doerId: dev.id,
  roomId: channel.id,
  status: "done",
  brief: "查一下明天的天气",
  startedAt: 0,
};
const space: MxSpace = {
  assistants: [lead, dev],
  rooms: [channel, dm],
  messages: [
    {
      seq: 1,
      roomId: channel.id,
      by: lead.id,
      at: 0,
      text: "",
      kind: "dispatch",
      task: weather,
    },
  ],
  now: 0,
};
const sessions: ReadonlyArray<MxSession> = [
  { threadId: "thread-1", title: "修复登录 超时" },
  { threadId: "thread-2", title: "查天气" },
];

const actions = (send: MxActions["send"]): MxActions => ({
  openRoom: vi.fn(),
  openThread: vi.fn(),
  closePanel: vi.fn(),
  openTasks: vi.fn(),
  replyTo: vi.fn(),
  toggleReaction: vi.fn(),
  answer: vi.fn(),
  archiveTask: vi.fn(),
  send,
  openSession: vi.fn(),
});

async function mount(
  room: MxRoom,
  send: MxActions["send"] = vi.fn(),
  onQuoteRef?: (quote: (text: string) => boolean) => void,
) {
  const screen = await render(
    <div className="mx-root">
      <MessengerComposer
        space={space}
        room={room}
        sessions={sessions}
        actions={actions(send)}
        userName="你"
        {...(onQuoteRef === undefined ? {} : { onQuoteRef })}
      />
    </div>,
    { router: "/" },
  );
  const input = screen.getByRole("combobox");
  await userEvent.click(input);
  return { screen, input };
}

it("offers assistants, sessions, and topics after an @ in a channel and inserts the first on Enter", async () => {
  const { screen, input } = await mount(channel);

  await userEvent.keyboard("@");

  const picker = screen.getByRole("listbox", { name: "可 @ 的对象" });
  await expect.element(picker).toBeVisible();
  await expect.element(screen.getByRole("tab", { name: "全部" })).toBeVisible();
  await expect.element(screen.getByRole("tab", { name: "助手" })).toBeVisible();
  await expect.element(screen.getByRole("tab", { name: "会话" })).toBeVisible();
  await expect.element(screen.getByRole("tab", { name: "话题" })).toBeVisible();
  await expect.element(screen.getByRole("option", { name: /主管/ })).toBeVisible();
  await expect.element(screen.getByRole("option", { name: "查天气（会话）" })).toBeVisible();
  await expect.element(screen.getByRole("option", { name: "查天气（话题）" })).toBeVisible();

  await userEvent.keyboard("{Enter}");

  await expect.element(input).toHaveValue("@主管 ");
  await expect.element(picker).not.toBeInTheDocument();
  await expect.element(input).toHaveFocus();
});

it("filters while the person types, moves with the arrows, and inserts the highlighted row", async () => {
  const { screen, input } = await mount(channel);

  await userEvent.keyboard("@天气");

  await expect
    .element(screen.getByRole("option", { name: "查天气（会话）" }))
    .toHaveAttribute("aria-selected", "true");
  await expect.element(screen.getByRole("option", { name: /主管/ })).not.toBeInTheDocument();

  await userEvent.keyboard("{ArrowDown}{Enter}");

  await expect.element(input).toHaveValue("@话题[查天气] ");
  await userEvent.keyboard("@会话[[");
  await expect.element(screen.getByRole("listbox")).not.toBeInTheDocument();
});

it("switches tabs with the arrows while nothing is typed", async () => {
  const { screen, input } = await mount(channel);

  await userEvent.keyboard("@{ArrowRight}");

  await expect
    .element(screen.getByRole("tab", { name: "助手" }))
    .toHaveAttribute("aria-selected", "true");
  await expect
    .element(screen.getByRole("option", { name: /主管/ }))
    .toHaveAttribute("aria-selected", "true");
  await expect.element(screen.getByRole("option", { name: /修复登录/ })).not.toBeInTheDocument();

  await userEvent.keyboard("{Enter}");

  await expect.element(input).toHaveValue("@主管 ");
});

it("opens a kind's tab from its 全部 N link and inserts the row clicked without losing focus", async () => {
  const { screen, input } = await mount(channel);
  const many: MxSpace = {
    ...space,
    messages: [
      ...space.messages,
      ...Array.from({ length: 3 }, (_, index): MxMessage => ({
        seq: 10 + index,
        roomId: channel.id,
        by: lead.id,
        at: 0,
        text: "",
        kind: "dispatch",
        task: { ...weather, id: `t-${index}`, title: `再看一次 ${index + 1}` },
      })),
    ],
  };
  await screen.rerender(
    <div className="mx-root">
      <MessengerComposer
        space={many}
        room={channel}
        sessions={sessions}
        actions={actions(vi.fn())}
        userName="你"
      />
    </div>,
  );
  await userEvent.click(input);
  await userEvent.keyboard("@");

  const more = screen.getByRole("button", { name: /全部 4/ });
  await expect.element(more).toBeVisible();
  await userEvent.click(more);

  await expect
    .element(screen.getByRole("tab", { name: "话题" }))
    .toHaveAttribute("aria-selected", "true");
  await userEvent.click(screen.getByRole("option", { name: "再看一次 3（已完成）" }));

  await expect.element(input).toHaveValue("@话题[再看一次 3] ");
  await expect.element(input).toHaveFocus();
  await expect.element(screen.getByRole("listbox")).not.toBeInTheDocument();
});

it("offers only sessions and topics in a private chat, and closes on Escape", async () => {
  const { screen, input } = await mount(dm);

  await userEvent.keyboard("@");

  await expect.element(screen.getByRole("tab", { name: "助手" })).not.toBeInTheDocument();
  await expect.element(screen.getByRole("tab", { name: "会话" })).toBeVisible();
  await expect.element(screen.getByRole("option", { name: /主管/ })).not.toBeInTheDocument();
  await expect.element(screen.getByRole("option", { name: /修复登录/ })).toBeVisible();

  await userEvent.keyboard("{Escape}");

  await expect.element(screen.getByRole("listbox")).not.toBeInTheDocument();
  await expect.element(input).toHaveValue("@");
});

it("sends what was typed when nothing matches", async () => {
  const send = vi.fn();
  const { screen, input } = await mount(channel, send);

  await userEvent.keyboard("@没有这个名字{Enter}");

  await expect.element(screen.getByRole("option")).not.toBeInTheDocument();
  expect(send).toHaveBeenCalledExactlyOnceWith(channel.id, "@没有这个名字", undefined, undefined);
  await expect.element(input).toHaveValue("");
});

it("stages a quoted selection as a chip, edits it, and sends it ahead of the words", async () => {
  const send = vi.fn();
  let quote: ((text: string) => boolean) | undefined;
  const { screen, input } = await mount(channel, send, (registered) => {
    quote = registered;
  });

  quote!("引用第一段话");
  await expect.element(screen.getByText("引用第一段话")).toBeVisible();

  await userEvent.click(screen.getByRole("button", { name: "编辑引用" }));
  const editor = screen.getByRole("textbox", { name: "编辑引用内容" });
  await userEvent.clear(editor);
  await userEvent.type(editor, "改成引用第二段话");
  await userEvent.click(screen.getByRole("button", { name: "保存" }));

  await expect.element(screen.getByText("改成引用第二段话")).toBeVisible();
  await userEvent.keyboard("帮我看看");
  await userEvent.keyboard("{Enter}");

  expect(send).toHaveBeenCalledExactlyOnceWith(
    channel.id,
    "改成引用第二段话\n\n帮我看看",
    undefined,
    undefined,
  );
  await expect.element(input).toHaveValue("");
  await expect.element(screen.getByText("改成引用第二段话")).not.toBeInTheDocument();
});

it("shows a single attachment entry point", async () => {
  const { screen } = await mount(channel);

  await expect.element(screen.getByRole("button", { name: "附件" })).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "表情" })).not.toBeInTheDocument();
});
