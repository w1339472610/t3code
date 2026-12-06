import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { MessengerList } from "./MessengerList";
import { ME, type MxAssistant, type MxRoom, type MxSpace } from "./messengerModel";
import {
  dismissUndoToast,
  getMessengerUiState,
  solveRoom,
  togglePinRoom,
  unsolveRoom,
} from "./messengerUiStore";

const assistant: MxAssistant = {
  id: "research",
  name: "调研助手",
  tagline: "查资料、读论文",
  canDispatch: false,
  ink: "#8b5cf6",
  shape: "orb",
};
const room: MxRoom = {
  id: "general",
  kind: "channel",
  title: "大厅",
  members: [ME],
  lastAt: 0,
  unread: 0,
};
const space: MxSpace = {
  assistants: [assistant],
  rooms: [room],
  messages: [],
  now: 0,
};

it("starts a chat with the assistant picked from the new menu", async () => {
  const onOpenRoom = vi.fn();
  await using screen = await render(
    <MessengerList
      space={space}
      now={0}
      roomId={room.id}
      onOpenRoom={onOpenRoom}
      onOpenThread={vi.fn()}
      onOpenSettings={vi.fn()}
      onCreateChannel={vi.fn()}
      onCreateAssistant={vi.fn()}
      onArchiveTask={vi.fn()}
      onDeleteRoom={vi.fn()}
    />,
    // The list renders no links and reads no route.
    { router: false },
  );

  await userEvent.click(screen.getByRole("button", { name: "新建" }));
  await userEvent.click(screen.getByRole("menuitem", { name: "发起聊天" }));

  const pick = screen.getByRole("menuitem", { name: new RegExp(assistant.name) });
  await expect.element(pick).toBeVisible();
  await userEvent.click(pick);
  expect(onOpenRoom).toHaveBeenCalledExactlyOnceWith(`dm-${assistant.id}`);
  await expect.element(screen.getByRole("menu")).not.toBeInTheDocument();
});

it("keeps collapsing and pinning a room independent", async () => {
  togglePinRoom(room.id);
  using _unpin = {
    [Symbol.dispose]: () => {
      dismissUndoToast();
      if (getMessengerUiState().pinnedRoomIds.includes(room.id)) togglePinRoom(room.id);
      unsolveRoom(room.id);
    },
  };

  await using screen = await render(
    <MessengerList
      space={space}
      now={0}
      roomId={room.id}
      onOpenRoom={vi.fn()}
      onOpenThread={vi.fn()}
      onOpenSettings={vi.fn()}
      onCreateChannel={vi.fn()}
      onCreateAssistant={vi.fn()}
      onArchiveTask={vi.fn()}
      onDeleteRoom={vi.fn()}
    />,
    { router: false },
  );

  await expect.element(screen.getByRole("button", { name: room.title })).toBeInTheDocument();
  await expect.element(screen.getByRole("button", { name: "完成并收起" })).toBeInTheDocument();

  const row = screen.container.querySelector(".mx-v2-row");
  expect(row).toBeInstanceOf(HTMLElement);
  row!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  await userEvent.click(page.getByRole("menu").getByRole("button", { name: "完成并收起" }));

  await expect.element(screen.getByRole("button", { name: "完成并收起" })).not.toBeInTheDocument();
  await expect.element(screen.getByRole("button", { name: room.title })).toBeInTheDocument();
  expect(getMessengerUiState().pinnedRoomIds).toContain(room.id);

  const tile = screen.container.querySelector(".mx-v2-pinned-tile");
  expect(tile).toBeInstanceOf(HTMLElement);
  tile!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  await userEvent.click(page.getByRole("menu").getByRole("button", { name: "重新打开" }));
  await expect.element(screen.getByRole("button", { name: "完成并收起" })).toBeInTheDocument();

  solveRoom(room.id);
  togglePinRoom(room.id);
  expect(getMessengerUiState().solvedRoomIds).toContain(room.id);
  expect(getMessengerUiState().pinnedRoomIds).not.toContain(room.id);
});
