import type { EnvironmentId, ServerProvider } from "@t3tools/contracts";
import {
  ArrowDownIcon,
  ArrowUpRightIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  MessageSquareIcon,
  PanelRightIcon,
  PinIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { RoomFace, AssistantFace } from "./Faces";
import { BotSelectionToolbar } from "./BotSelectionToolbar";
import { MessageItem, Star } from "./MessageItem";
import { MessengerComposer } from "./MessengerComposer";
import { useAutoScroll } from "./messengerHooks";
import {
  ME,
  assistantOf,
  dayLabel,
  isGrouped,
  oneLine,
  roomMessages,
  spaceTasks,
  stepDoing,
  type MxActions,
  type MxChoice,
  type MxMessage,
  type MxRoom,
  type MxSession,
  type MxSpace,
} from "./messengerModel";
import { togglePinMessage, useMessengerUiState } from "./messengerUiStore";
import type { BotSpaceConnection } from "./useBotSpace";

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
  readonly environmentId?: EnvironmentId | null | undefined;
  /** The T3 sessions someone can `@` in a message. */
  readonly sessions: ReadonlyArray<MxSession>;
  readonly now: number;
  readonly userName: string;
  readonly actions: MxActions;
  readonly replyTo: MxMessage | null;
  readonly tasksOpen: boolean;
  readonly settingsOpen: boolean;
  readonly rightPanelOpen: boolean;
  readonly showRightPanelToggle: boolean;
  readonly rightPanelShortcutLabel: string | null;
  readonly botSpace: BotSpaceConnection;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly onToggleSettings: () => void;
  readonly onToggleRightPanel: () => void;
  /** The page runs on made-up content; the header says so. */
  readonly demo: boolean;
}) {
  const { space, room, now, actions } = props;
  const ui = useMessengerUiState();
  const [openMenu, setOpenMenu] = useState<"tasks" | "pins" | null>(null);
  const [doneExpanded, setDoneExpanded] = useState(false);
  const quoteRef = useRef<(text: string) => boolean>(() => false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- closes header popovers on outside click or Escape
  useEffect(() => {
    if (openMenu === null) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest("[data-mx-head-popover]")) {
        return;
      }
      setOpenMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  const main = roomMessages(space, room.id);
  const folds = foldChoices(main);
  const { attach: scrollRef, isAway, scrollToBottom, element: scrollElement } = useAutoScroll();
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
  const note = props.demo ? "演示" : null;

  const isDispatcherDm = room.kind === "dm" && assistant?.canDispatch === true;
  const roomTasks = spaceTasks(space).filter(({ task }) =>
    room.kind === "dm" && !isDispatcherDm && room.assistantId !== undefined
      ? task.roomId === room.id || task.doerId === room.assistantId
      : task.roomId === room.id,
  );
  const activeRoomTasks = roomTasks.filter(
    ({ task }) =>
      task.status === "running" || task.status === "queued" || task.status === "waiting",
  );
  const completedRoomTasks = isDispatcherDm
    ? []
    : roomTasks.filter(({ task }) => task.status === "done" || task.status === "failed");
  const pillTaskFaces =
    activeRoomTasks.length > 0
      ? activeRoomTasks.slice(0, 3).map(({ task }) => ({
          key: task.id,
          assistant: assistantOf(space, task.doerId),
        }))
      : completedRoomTasks
          .filter(
            ({ task }, idx, arr) =>
              arr.findIndex((other) => other.task.doerId === task.doerId) === idx,
          )
          .slice(0, 3)
          .map(({ task }) => ({
            key: task.doerId,
            assistant: assistantOf(space, task.doerId),
          }));

  const pinnedSeqs = ui.pinnedMessageSeqs[room.id] ?? [];
  const pinnedMessages = pinnedSeqs
    .map((seq) => space.messages.find((m) => m.roomId === room.id && m.seq === seq))
    .filter((m): m is MxMessage => m !== undefined);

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
    rows.push(
      <MessageItem
        key={message.seq}
        space={space}
        environmentId={props.environmentId}
        sessions={props.sessions}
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
        <button
          type="button"
          className="mx-head-agent-btn"
          data-on={props.settingsOpen || undefined}
          data-tip="点击展开 / 收起助手或频道设置"
          data-tip-pos="below"
          onClick={props.onToggleSettings}
        >
          {room.kind === "channel" ? (
            <RoomFace size={24} room={room} assistants={space.assistants} />
          ) : (
            <AssistantFace assistant={assistant} size={24} working={live !== undefined} />
          )}
          <span className="mx-head-name">{room.title}</span>
          {note !== null && <span className="mx-tag">演示</span>}
          {sub ? <span className="mx-head-sub">{sub}</span> : null}
        </button>

        <div className="mx-head-actions">
          {(activeRoomTasks.length > 0 || completedRoomTasks.length > 0) && (
            <div className="mx-v2-popover-anchor" data-mx-head-popover="">
              <button
                type="button"
                className="mx-head-pill"
                data-has-faces={pillTaskFaces.length > 0 || undefined}
                data-on={openMenu === "tasks" || undefined}
                data-tip={openMenu === "tasks" ? undefined : "查看当前对话中并行推进的助手事项"}
                data-tip-pos="below"
                onClick={() => setOpenMenu((m) => (m === "tasks" ? null : "tasks"))}
              >
                {pillTaskFaces.length > 0 && (
                  <span className="mx-head-pill-faces">
                    {pillTaskFaces.map(({ key, assistant: faceAssistant }) => (
                      <span key={key} className="mx-head-pill-face">
                        <AssistantFace assistant={faceAssistant} size={18} />
                      </span>
                    ))}
                  </span>
                )}
                {activeRoomTasks.length > 0 ? (
                  <>
                    <span className="mx-head-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="mx-head-pill-label">进行中 {activeRoomTasks.length}</span>
                  </>
                ) : (
                  <span className="mx-head-pill-label">事项 {completedRoomTasks.length}</span>
                )}
              </button>
              {openMenu === "tasks" && (
                <div
                  className="mx-head-popover mx-rtp-popover"
                  role="dialog"
                  aria-label="这个对话的助手事项"
                >
                  <div className="mx-rtp-head">
                    <strong>这个对话的助手事项</strong>
                    {activeRoomTasks.length > 0 && (
                      <span className="mx-rtp-summary">进行中 {activeRoomTasks.length}</span>
                    )}
                  </div>
                  {activeRoomTasks.length > 0 && (
                    <div className="mx-rtp-list">
                      {activeRoomTasks.map(({ task, recordSeq }) => {
                        const doer = assistantOf(space, task.doerId);
                        return (
                          <div
                            key={task.id}
                            className="mx-rtp-card group"
                            onClick={() => {
                              setOpenMenu(null);
                              actions.openThread(task.roomId, recordSeq);
                            }}
                            role="button"
                            tabIndex={0}
                          >
                            <AssistantFace
                              assistant={doer}
                              size={24}
                              working={task.status === "running"}
                            />
                            <div className="mx-rtp-card-main">
                              <div className="mx-rtp-card-title">{task.title}</div>
                              <div className="mx-rtp-card-sub">
                                {doer?.name ?? "助手"} ·{" "}
                                {task.status === "waiting" ? "待拍板" : "进行中"}
                              </div>
                            </div>
                            {task.threadId && (
                              <button
                                type="button"
                                className="mx-rtp-session-btn"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setOpenMenu(null);
                                  actions.openSession(task.id);
                                }}
                              >
                                <span>会话</span>
                                <ArrowUpRightIcon className="size-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {completedRoomTasks.length > 0 && (
                    <>
                      <button
                        type="button"
                        className="mx-rtp-done-toggle"
                        data-has-above={activeRoomTasks.length > 0 || undefined}
                        onClick={() => setDoneExpanded((v) => !v)}
                      >
                        <span>做完了 · {completedRoomTasks.length} 件</span>
                        {doneExpanded ? (
                          <ChevronDownIcon className="size-3.5" />
                        ) : (
                          <ChevronRightIcon className="size-3.5" />
                        )}
                      </button>
                      {doneExpanded && (
                        <div className="mx-rtp-done-list">
                          {completedRoomTasks.map(({ task, recordSeq }) => {
                            const doer = assistantOf(space, task.doerId);
                            return (
                              <button
                                key={task.id}
                                type="button"
                                className="mx-rtp-done-row"
                                onClick={() => {
                                  setOpenMenu(null);
                                  actions.openThread(task.roomId, recordSeq);
                                }}
                              >
                                <AssistantFace assistant={doer} size={18} />
                                <span className="mx-rtp-done-title">{task.title}</span>
                                <span className="mx-rtp-done-who">
                                  {task.status === "failed" ? "没做完" : (doer?.name ?? "")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mx-v2-popover-anchor" data-mx-head-popover="">
            <button
              type="button"
              className="mx-icon-btn relative"
              aria-label="置顶消息"
              data-tip={openMenu === "pins" ? undefined : "查看当前对话置顶消息"}
              data-tip-pos="below"
              data-on={openMenu === "pins" || undefined}
              onClick={() => setOpenMenu((m) => (m === "pins" ? null : "pins"))}
            >
              <PinIcon className="size-4" />
              {pinnedMessages.length > 0 && <span className="mx-pin-active-dot" />}
            </button>
            {openMenu === "pins" && (
              <div className="mx-head-popover mx-pins-popover" role="dialog" aria-label="置顶消息">
                <div className="mx-rtp-head">
                  <strong>置顶消息</strong>
                  <span className="mx-rtp-summary">{pinnedMessages.length} 条</span>
                </div>
                {pinnedMessages.length === 0 ? (
                  <div className="mx-rtp-empty">
                    暂无置顶消息。可将重要结论置顶在这里方便随时回看。
                  </div>
                ) : (
                  <div className="mx-rtp-list">
                    {pinnedMessages.map((msg) => (
                      <div key={msg.seq} className="mx-pin-item">
                        <div className="mx-pin-item-text">
                          {oneLine(msg.text) || "（卡片消息）"}
                        </div>
                        <button
                          type="button"
                          className="mx-icon-btn"
                          aria-label="取消置顶"
                          onClick={() => togglePinMessage(room.id, msg.seq)}
                        >
                          <XIcon className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {props.showRightPanelToggle && (
            <button
              type="button"
              className="mx-icon-btn"
              aria-label="展开 / 收起右侧面板"
              data-right-panel-toggle=""
              data-tip={
                props.rightPanelShortcutLabel
                  ? `展开 / 收起右侧面板 (${props.rightPanelShortcutLabel})`
                  : "展开 / 收起右侧面板"
              }
              data-tip-pos="below"
              data-on={props.rightPanelOpen || undefined}
              onClick={props.onToggleRightPanel}
            >
              <PanelRightIcon className="size-4" />
            </button>
          )}
        </div>
      </header>
      <div className="mx-scroll-wrap">
        <div className="mx-scroll" key={room.id} ref={scrollRef}>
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
        {isAway && (
          <button
            type="button"
            className="mx-to-bottom"
            onClick={scrollToBottom}
            aria-label="回到最新消息"
          >
            <ArrowDownIcon className="size-3.5" />
            <span>回到最新</span>
          </button>
        )}
      </div>
      <MessengerComposer
        space={space}
        room={room}
        environmentId={props.environmentId}
        demo={props.demo}
        sessions={props.sessions}
        actions={actions}
        userName={props.userName}
        replyTo={props.replyTo}
        onCancelReply={() => actions.replyTo(room.id, null)}
        onQuoteRef={(quote) => {
          quoteRef.current = quote;
        }}
      />
      <BotSelectionToolbar
        viewport={scrollElement}
        onQuote={(text) => quoteRef.current(text)}
      />
    </div>
  );
}
