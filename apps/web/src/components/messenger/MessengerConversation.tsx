import {
  ListChecksIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  SearchIcon,
  UsersIcon,
} from "lucide-react";
import { type ReactNode } from "react";

import { RoomFace, AssistantFace } from "./Faces";
import { MessageItem, Star } from "./MessageItem";
import { MessengerComposer } from "./MessengerComposer";
import { useAutoScroll } from "./messengerHooks";
import { useFlash } from "./messengerContext";
import {
  ME,
  assistantOf,
  dayLabel,
  isGrouped,
  roomMessages,
  stepDoing,
  type MxActions,
  type MxChoice,
  type MxMessage,
  type MxRoom,
  type MxSpace,
} from "./messengerModel";

/**
 * The assistant's card a short message of the person's answers, if any: one card between this
 * message and their previous one. The card then folds under the answer.
 */
function foldChoices(main: ReadonlyArray<MxMessage>): {
  under: Map<number, MxChoice>;
  on: Set<number>;
} {
  const under = new Map<number, MxChoice>();
  const on = new Set<number>();
  let cards: MxMessage[] = [];
  for (const message of main) {
    if (message.by !== ME) {
      if (message.choice !== undefined) cards.push(message);
      continue;
    }
    if (cards.length === 1 && message.text.length <= 16) {
      const card = cards[0];
      if (card !== undefined && card.choice !== undefined) {
        under.set(message.seq, { ...card.choice, answer: card.choice.answer ?? message.text });
        on.add(card.seq);
      }
    }
    cards = [];
  }
  return { under, on };
}

export function MessengerConversation(props: {
  readonly space: MxSpace;
  readonly room: MxRoom;
  readonly now: number;
  readonly userName: string;
  readonly actions: MxActions;
  readonly replyTo: MxMessage | null;
  readonly tasksOpen: boolean;
  /** The page runs on made-up content; the header says so. */
  readonly demo: boolean;
}) {
  const { space, room, now, actions } = props;
  const flash = useFlash();
  const main = roomMessages(space, room.id);
  const folds = foldChoices(main);
  const scroll = useAutoScroll();
  const assistant = assistantOf(space, room.assistantId);
  const live = main.find(
    (message) => message.state === "working" && message.by !== ME && message.kind !== "dispatch",
  );
  const liveLast = live?.trail?.at(-1);
  const liveWord =
    live === undefined
      ? ""
      : live.waiting === true
        ? "等你回答"
        : (live.statusText ?? (liveLast === undefined ? "正在思考…" : stepDoing(liveLast)));
  const unreadAt = room.unread > 0 ? main.length - room.unread : -1;
  const note = props.demo ? "演示" : null;

  let sub: ReactNode;
  if (live !== undefined) {
    sub = (
      <span className="mx-head-live">
        <Star still={live.waiting === true} />
        {liveWord}
      </span>
    );
  } else if (room.kind === "dm") {
    sub = assistant?.tagline ?? "";
  } else {
    sub = `${room.members.length - 1} 个助手`;
  }

  let day: string | null = null;
  const rows: ReactNode[] = [];
  main.forEach((message, index) => {
    const label = dayLabel(message.at, now);
    if (label !== day) {
      day = label;
      rows.push(
        <div className="mx-day" key={`day-${label}-${message.seq}`}>
          <span>{label}</span>
        </div>,
      );
    }
    if (index === unreadAt && index > 0) {
      rows.push(
        <div className="mx-new" key="new">
          <span>新消息</span>
        </div>,
      );
    }
    rows.push(
      <MessageItem
        key={message.seq}
        space={space}
        message={message}
        now={now}
        userName={props.userName}
        actions={actions}
        grouped={isGrouped(message, main[index - 1])}
        joined={isGrouped(main[index + 1], message)}
        foldedChoice={folds.under.get(message.seq)}
        choiceFolded={folds.on.has(message.seq)}
        onOpenThread={(seq) => actions.openThread(room.id, seq)}
      />,
    );
  });

  return (
    <div className="mx-conv-main">
      <header className="mx-head">
        {room.kind === "channel" ? (
          <RoomFace size={40} />
        ) : (
          <AssistantFace assistant={assistant} size={40} working={live !== undefined} />
        )}
        <div className="mx-head-main">
          <div className="mx-head-title">
            <h2>{room.title}</h2>
            {note !== null && <span className="mx-tag">演示</span>}
          </div>
          <div className="mx-head-sub">{sub}</div>
        </div>
        <div className="mx-head-actions">
          <button
            type="button"
            className="mx-icon-btn"
            aria-label="搜索"
            data-tip="搜索"
            data-tip-pos="below"
            onClick={() => flash("演示：对话内搜索在下一阶段")}
          >
            <SearchIcon />
          </button>
          {room.kind === "channel" && (
            <button
              type="button"
              className="mx-icon-btn"
              aria-label="成员"
              data-tip={`${room.members.length - 1} 个助手`}
              data-tip-pos="below"
              onClick={() => flash(`${room.members.length - 1} 个助手在这个频道里`)}
            >
              <UsersIcon />
            </button>
          )}
          <button
            type="button"
            className="mx-icon-btn"
            aria-label="助手任务"
            data-tip="助手任务"
            data-tip-pos="below"
            data-on={props.tasksOpen || undefined}
            onClick={props.tasksOpen ? actions.closePanel : actions.openTasks}
          >
            <ListChecksIcon />
          </button>
          <button
            type="button"
            className="mx-icon-btn"
            aria-label="更多"
            data-tip="更多"
            data-tip-pos="below"
            onClick={() => flash("演示：频道设置在下一阶段")}
          >
            <MoreHorizontalIcon />
          </button>
        </div>
      </header>
      <div className="mx-scroll" key={room.id} ref={scroll}>
        <div className="mx-scroll-inner">
          {rows.length === 0 && (
            <div className="mx-empty">
              <MessageSquareIcon />
              <span>还没有消息</span>
              <span>
                {room.kind === "channel" ? "@ 一个助手，它会在频道里接活" : "说一句，它就开始"}
              </span>
            </div>
          )}
          {rows}
        </div>
      </div>
      <MessengerComposer
        space={space}
        room={room}
        actions={actions}
        userName={props.userName}
        replyTo={props.replyTo}
        onCancelReply={() => actions.replyTo(room.id, null)}
      />
    </div>
  );
}
