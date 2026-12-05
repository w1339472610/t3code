import { PanelLeftCloseIcon, PlusIcon, SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AssistantFace, RoomFace } from "./Faces";
import { useFlash } from "./messengerContext";
import {
  listTime,
  oneLine,
  roomMessages,
  roomPreview,
  spaceTasks,
  threadReplies,
  type MxActions,
  type MxRoom,
  type MxSpace,
} from "./messengerModel";

type Kind = "全部" | "私信" | "频道" | "话题";
const KINDS: Kind[] = ["全部", "私信", "频道", "话题"];

export function MessengerList(props: {
  readonly space: MxSpace;
  readonly now: number;
  readonly roomId: string | undefined;
  readonly actions: MxActions;
  readonly folded: boolean;
  readonly onFold: (folded: boolean) => void;
}) {
  const { space, now, actions } = props;
  const flash = useFlash();
  const [kind, setKind] = useState<Kind>("全部");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [channelName, setChannelName] = useState("");
  const search = useRef<HTMLInputElement>(null);

  const submitChannel = () => {
    const trimmed = channelName.trim();
    if (trimmed === "") {
      setCreating(false);
      return;
    }
    if (actions.createChannel !== undefined) {
      actions.createChannel(trimmed);
    } else {
      flash("演示模式暂不支持新建频道");
    }
    setChannelName("");
    setCreating(false);
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window keydown listener that focuses the search on ⌘K
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || event.isComposing)
        return;
      const editable =
        event.target instanceof HTMLElement &&
        event.target.closest("input, textarea, [contenteditable]");
      if (editable) return;
      event.preventDefault();
      search.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const working = (roomId: string) =>
    space.messages.some(
      (message) => message.roomId === roomId && message.state === "working" && message.by !== "me",
    );
  const needle = query.trim().toLowerCase();
  const matches = (haystack: string) => needle === "" || haystack.toLowerCase().includes(needle);
  const latest = (room: MxRoom) => roomMessages(space, room.id).at(-1)?.at ?? room.lastAt;

  const dms = space.rooms
    .filter((room) => room.kind === "dm")
    .sort((left, right) => latest(right) - latest(left))
    .filter(() => kind === "全部" || kind === "私信")
    .filter((room) => matches(room.title) || matches(roomPreview(space, room)));
  const channels = space.rooms
    .filter((room) => room.kind === "channel")
    .sort((left, right) => latest(right) - latest(left))
    .filter(() => kind === "全部" || kind === "频道")
    .filter((room) => matches(room.title) || matches(roomPreview(space, room)));
  const topics = spaceTasks(space)
    .filter(({ task }) => !(task.archived === true))
    .filter(
      ({ task, recordSeq }) =>
        threadReplies(space, recordSeq, task.roomId).length > 0 || task.status === "running",
    )
    .filter(() => kind === "话题")
    .filter(({ task }) => matches(task.title));
  const talkedTo = new Set(
    space.rooms.filter((room) => room.kind === "dm").map((room) => room.assistantId),
  );
  const fresh = space.assistants.filter((assistant) => !talkedTo.has(assistant.id));

  return (
    <aside className="mx-side" data-folded={props.folded || undefined} aria-label="消息列表">
      <div className="mx-col-head">
        <span className="mx-col-title">消息</span>
        <div className="mx-col-acts">
          <button
            type="button"
            className="mx-icon-btn"
            aria-label="新建频道"
            data-tip="新建频道"
            data-tip-pos="below"
            onClick={() => setCreating((value) => !value)}
          >
            <PlusIcon />
          </button>
          <button
            type="button"
            className="mx-icon-btn"
            aria-label="收起列表"
            data-tip="收起列表"
            data-tip-pos="below"
            onClick={() => props.onFold(true)}
          >
            <PanelLeftCloseIcon />
          </button>
        </div>
      </div>
      <div className="mx-online">本机</div>
      {creating && (
        <div className="mx-search" style={{ marginBottom: 6 }}>
          <input
            autoFocus
            value={channelName}
            placeholder="输入新频道名，回车创建"
            onChange={(event) => setChannelName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitChannel();
              } else if (event.key === "Escape") {
                setCreating(false);
                setChannelName("");
              }
            }}
          />
        </div>
      )}
      <label className="mx-search">
        <SearchIcon />
        <input
          ref={search}
          value={query}
          placeholder="搜索消息"
          onChange={(event) => setQuery(event.target.value)}
        />
        <kbd>⌘K</kbd>
      </label>
      <div className="mx-kinds" role="tablist">
        {KINDS.map((name) => (
          <button
            type="button"
            key={name}
            className="mx-kind"
            role="tab"
            aria-selected={kind === name}
            data-on={kind === name || undefined}
            onClick={() => setKind(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="mx-list">
        {dms.map((room) => (
          <button
            type="button"
            key={room.id}
            className="mx-row"
            data-on={room.id === props.roomId || undefined}
            data-unread={room.unread > 0 || undefined}
            onClick={() => actions.openRoom(room.id)}
          >
            <AssistantFace
              assistant={space.assistants.find((assistant) => assistant.id === room.assistantId)}
              size={32}
              working={working(room.id)}
              animate
            />
            <span className="mx-row-main">
              <span className="mx-row-top">
                <span className="mx-row-title">{room.title}</span>
                <span className="mx-row-time">{listTime(latest(room), now)}</span>
              </span>
              <span className="mx-row-line">{roomPreview(space, room)}</span>
            </span>
            {room.unread > 0 && <span className="mx-badge">{room.unread}</span>}
          </button>
        ))}
        {channels.map((room) => (
          <button
            type="button"
            key={room.id}
            className="mx-row"
            data-on={room.id === props.roomId || undefined}
            data-unread={room.unread > 0 || undefined}
            onClick={() => actions.openRoom(room.id)}
          >
            <RoomFace size={32} />
            <span className="mx-row-main">
              <span className="mx-row-top">
                <span className="mx-row-title">{room.title}</span>
                <span className="mx-row-time">{listTime(latest(room), now)}</span>
              </span>
              <span className="mx-row-line">{roomPreview(space, room)}</span>
            </span>
            {room.unread > 0 && <span className="mx-badge">{room.unread}</span>}
          </button>
        ))}
        {topics.map(({ task, recordSeq }) => {
          const doer = space.assistants.find((assistant) => assistant.id === task.doerId);
          const last = threadReplies(space, recordSeq, task.roomId).at(-1);
          return (
            <button
              type="button"
              key={task.id}
              className="mx-row"
              onClick={() => actions.openThread(task.roomId, recordSeq)}
            >
              <AssistantFace
                assistant={doer}
                size={32}
                working={task.status === "running"}
                animate
              />
              <span className="mx-row-main">
                <span className="mx-row-top">
                  <span className="mx-row-title">{task.title}</span>
                  <span className="mx-row-time">{listTime(last?.at ?? task.startedAt, now)}</span>
                </span>
                <span className="mx-row-line">
                  {doer?.name}：{oneLine(last?.text ?? (task.status === "running" ? "工作中" : ""))}
                </span>
              </span>
            </button>
          );
        })}
        {fresh.length > 0 && (kind === "全部" || kind === "私信") && needle === "" && (
          <>
            <div className="mx-section">还没聊过</div>
            {fresh.map((assistant) => (
              <button
                type="button"
                key={assistant.id}
                className="mx-row"
                onClick={() => actions.openRoom(`dm-${assistant.id}`)}
              >
                <AssistantFace assistant={assistant} size={32} animate />
                <span className="mx-row-main">
                  <span className="mx-row-top">
                    <span className="mx-row-title">{assistant.name}</span>
                  </span>
                  <span className="mx-row-line">{assistant.tagline}</span>
                </span>
              </button>
            ))}
          </>
        )}
      </div>
    </aside>
  );
}
