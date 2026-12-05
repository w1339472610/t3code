import { PanelLeftOpenIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useEnvironmentProviders, usePrimaryEnvironmentId } from "~/state/environments";

import { AssistantsDrawer } from "./AssistantsDrawer";
import { MessengerConversation } from "./MessengerConversation";
import { MessengerList } from "./MessengerList";
import { RightRail } from "./RightRail";
import { SessionDrawer } from "./SessionDrawer";
import { TasksDrawer } from "./TasksDrawer";
import { ThreadPanel } from "./ThreadPanel";
import { adaptBotSnapshot } from "./adaptBotSnapshot";
import { FlashContext } from "./messengerContext";
import { useNow } from "./messengerHooks";
import { messengerMock } from "./messengerMock";
import {
  ME,
  roomMessages,
  spaceTasks,
  type MxActions,
  type MxMessage,
  type MxSpace,
} from "./messengerModel";
import { useBotSpace } from "./useBotSpace";
import { useOpenThread } from "./useOpenThread";

/** What the address carries. */
export interface MessengerSearch {
  readonly channel?: string;
  readonly thread?: number;
  readonly tasks?: "1";
  readonly settings?: "1";
  readonly mock?: "1";
}

const LAST_ROOM_STORAGE_KEY = "t3code:messenger:last-room";

function readLastRoomId(): string | null {
  try {
    return window.localStorage.getItem(LAST_ROOM_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeLastRoomId(roomId: string): void {
  try {
    window.localStorage.setItem(LAST_ROOM_STORAGE_KEY, roomId);
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
}

/** When the page loaded; used to anchor relative times and mock timestamps. */
const LOADED_AT = Date.now();

const DEMO_ANSWER = "这是页面效果的演示数据。去掉地址里的 mock=1 即可连接真实的助手服务。";

function nextSeq(space: MxSpace): number {
  return space.messages.reduce((largest, message) => Math.max(largest, message.seq), 0) + 1;
}

function patchMessage(
  space: MxSpace,
  seq: number,
  patch: (message: MxMessage) => MxMessage,
): MxSpace {
  return {
    ...space,
    messages: space.messages.map((message) => (message.seq === seq ? patch(message) : message)),
  };
}

/**
 * The messenger: the list of conversations, one of them open, and a drawer for tasks, topics,
 * or assistant settings beside it. Defaults to live server state; `?mock=1` shows demo content.
 */
export function MessengerPage(props: {
  readonly search: MessengerSearch;
  readonly onSearch: (next: MessengerSearch) => void;
}) {
  const { search } = props;
  const isMock = search.mock === "1";
  const botSpace = useBotSpace(!isMock);
  const openThread = useOpenThread();
  const environmentId = usePrimaryEnvironmentId();
  const providersByEnvironment = useEnvironmentProviders();
  const providers = environmentId === null ? [] : (providersByEnvironment.get(environmentId) ?? []);

  const [mockSpace, setMockSpace] = useState<MxSpace>(() => messengerMock(LOADED_AT));
  const [reply, setReply] = useState<{ room: string; seq: number | null } | null>(null);
  const [folded, setFolded] = useState(false);
  const [sessionTaskId, setSessionTaskId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; at: number } | null>(null);
  const timers = useRef<number[]>([]);

  const liveTicking = isMock
    ? mockSpace.messages.some((message) => message.state === "working")
    : botSpace.snapshot !== null &&
      (botSpace.snapshot.messages.some((message) => message.card?.state === "working") ||
        botSpace.snapshot.tasks.some(
          (task) => task.status === "running" || task.status === "waiting",
        ));

  const now = useNow(LOADED_AT, liveTicking);

  const space: MxSpace | null = isMock
    ? mockSpace
    : botSpace.snapshot === null
      ? null
      : adaptBotSnapshot(botSpace.snapshot, now);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears the toast and demo timers started while the page is mounted
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) window.clearTimeout(timer);
    };
  }, []);

  const flash = (text: string) => {
    setToast({ text, at: Date.now() });
    const timer = window.setTimeout(() => setToast(null), 2200);
    timers.current.push(timer);
  };

  const go = (next: MessengerSearch) => {
    setSessionTaskId(null);
    if (next.channel) writeLastRoomId(next.channel);
    props.onSearch({ ...(search.mock !== undefined ? { mock: search.mock } : {}), ...next });
  };

  const savedRoomId = search.channel ?? readLastRoomId();
  const mostRecentRoom =
    space === null
      ? undefined
      : [...space.rooms].toSorted((left, right) => right.lastAt - left.lastAt)[0];
  const room =
    space === null
      ? undefined
      : (space.rooms.find((item) => item.id === savedRoomId) ?? mostRecentRoom ?? space.rooms[0]);

  const activeRoomId = room?.id;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- remembers the last viewed conversation across navigations back to /space
  useEffect(() => {
    if (activeRoomId !== undefined) writeLastRoomId(activeRoomId);
  }, [activeRoomId]);

  const lastSeqInRoom =
    space !== null && room !== undefined ? (roomMessages(space, room.id).at(-1)?.seq ?? 0) : 0;

  const lastReadRef = useRef<string>("");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- marks the open channel read on the server when unread messages are viewed
  useEffect(() => {
    if (isMock || room === undefined || room.unread === 0 || lastSeqInRoom === 0) return;
    const key = `${room.id}:${lastSeqInRoom}`;
    if (lastReadRef.current === key) return;
    lastReadRef.current = key;
    void botSpace.command({ type: "markRead", channelId: room.id, seq: lastSeqInRoom });
  }, [isMock, room, lastSeqInRoom, botSpace]);

  const root =
    space !== null && search.thread !== undefined
      ? space.messages.find(
          (message) => message.seq === search.thread && message.roomId === room?.id,
        )
      : undefined;
  const panel =
    root !== undefined
      ? "thread"
      : search.tasks === "1"
        ? "tasks"
        : search.settings === "1"
          ? "settings"
          : "none";
  const replyTo =
    space !== null && reply !== null && reply.room === room?.id && reply.seq !== null
      ? (space.messages.find((message) => message.seq === reply.seq) ?? null)
      : null;
  const waiting =
    space === null
      ? 0
      : space.messages.filter(
          (message) => message.wrapAsk !== undefined && message.task?.archived !== true,
        ).length;

  /** Demo-only simulated assistant reply when `?mock=1`. */
  const answerLater = (roomId: string, askSeq: number, thread: number | undefined, by: string) => {
    const name = mockSpace.assistants.find((assistant) => assistant.id === by)?.name ?? "助手";
    const liveSeq = nextSeq(mockSpace) + 1;
    const after = (ms: number, run: () => void) => {
      timers.current.push(window.setTimeout(run, ms));
    };
    after(600, () => {
      const live: MxMessage = {
        seq: liveSeq,
        roomId,
        by,
        at: Date.now(),
        text: "",
        kind: "answer",
        replyTo: askSeq,
        ...(thread === undefined ? {} : { thread }),
        state: "working",
        notes: ["收到，先看一眼相关的文件"],
        trail: [{ k: "read", target: "2 个文件" }],
      };
      setMockSpace((current) => ({
        ...current,
        messages: [...current.messages, live],
      }));
    });
    after(7000, () => {
      setMockSpace((current) =>
        patchMessage(current, liveSeq, (message) => ({
          ...message,
          state: "done",
          tookMs: 7000,
          notes: ["读了 2 个文件，看了最近的改动", "写了回答"],
          trail: [
            { k: "read", target: "2 个文件" },
            { k: "git", target: "4 次提交" },
            { k: "write" },
          ],
          text: DEMO_ANSWER.replace("{name}", name),
        })),
      );
    });
  };

  if (space === null) {
    return (
      <div className="mx-root">
        <div className="mx-empty" style={{ flex: 1 }}>
          <span>
            {botSpace.error !== null ? `连接空间失败：${botSpace.error}` : "正在连接空间…"}
          </span>
        </div>
      </div>
    );
  }

  const actions: MxActions = {
    openRoom(roomId) {
      if (!space.rooms.some((candidate) => candidate.id === roomId)) {
        const assistant = space.assistants.find((item) => `dm-${item.id}` === roomId);
        if (assistant === undefined) return;
        if (isMock) {
          setMockSpace((current) => ({
            ...current,
            rooms: [
              {
                id: roomId,
                kind: "dm",
                title: assistant.name,
                assistantId: assistant.id,
                members: [ME, assistant.id],
                lastAt: current.now,
                unread: 0,
              },
              ...current.rooms,
            ],
          }));
        } else {
          void botSpace.command({ type: "openDm", assistantId: assistant.id }).then((err) => {
            if (err !== null) flash(err);
          });
        }
      }
      go({ channel: roomId });
    },
    openThread(roomId, seq) {
      go({ channel: roomId, thread: seq });
    },
    closePanel() {
      go(room === undefined ? {} : { channel: room.id });
    },
    openTasks() {
      go(room === undefined ? { tasks: "1" } : { channel: room.id, tasks: "1" });
    },
    replyTo(roomId, seq) {
      setReply({ room: roomId, seq });
    },
    toggleReaction(roomId, seq, word) {
      if (!isMock) {
        void botSpace
          .command({ type: "toggleReaction", channelId: roomId, seq, word })
          .then((err) => {
            if (err !== null) flash(err);
          });
        return;
      }
      setMockSpace((current) =>
        patchMessage(current, seq, (message) => {
          const reacts = [...(message.reacts ?? [])];
          const mine = reacts.find((react) => react.word === word);
          if (mine === undefined) return { ...message, reacts: [...reacts, { word, who: [ME] }] };
          const who = mine.who.includes(ME)
            ? mine.who.filter((id) => id !== ME)
            : [...mine.who, ME];
          return {
            ...message,
            reacts:
              who.length === 0
                ? reacts.filter((react) => react.word !== word)
                : reacts.map((react) => (react.word === word ? { ...react, who } : react)),
          };
        }),
      );
    },
    answer(roomId, seq, label) {
      if (!isMock) {
        void botSpace
          .command({
            type: "answerCard",
            channelId: roomId,
            seq,
            answer: label,
          })
          .then((err) => {
            if (err !== null) flash(err);
          });
        return;
      }
      const card = space.messages.find((message) => message.seq === seq);
      const said: MxMessage = {
        seq: nextSeq(space),
        roomId,
        by: ME,
        at: Date.now(),
        text: label,
        kind: "text",
        ...(card?.choice !== undefined ? { replyTo: seq } : {}),
      };
      setMockSpace((current) => ({
        ...current,
        messages: [
          ...current.messages.map((message) =>
            message.seq === seq && message.choice !== undefined
              ? { ...message, choice: { ...message.choice, answer: label } }
              : message,
          ),
          said,
        ],
      }));
    },
    archiveTask(taskId, archived) {
      if (isMock) {
        setMockSpace((current) => ({
          ...current,
          messages: current.messages.map((message) =>
            message.task?.id === taskId
              ? { ...message, task: { ...message.task, archived } }
              : message,
          ),
        }));
        return;
      }
      void botSpace.command({ type: "archiveTask", taskId, archived }).then((err) => {
        if (err !== null) flash(err);
      });
    },
    send(roomId, text, thread, pictures) {
      const targetReplySeq =
        reply !== null && reply.room === roomId && reply.seq !== null ? reply.seq : undefined;
      setReply({ room: roomId, seq: null });
      if (!isMock) {
        const clientRef = `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        void botSpace
          .command({
            type: "postMessage",
            channelId: roomId,
            text,
            ...(targetReplySeq !== undefined ? { replyTo: targetReplySeq } : {}),
            ...(thread !== undefined ? { thread } : {}),
            clientRef,
          })
          .then((err) => {
            if (err !== null) flash(err);
          });
        return;
      }
      const currentRoom = space.rooms.find((item) => item.id === roomId);
      const seq = nextSeq(space);
      const mentions = space.assistants
        .filter((assistant) => text.includes(`@${assistant.name}`))
        .map((assistant) => assistant.id);
      const sent: MxMessage = {
        seq,
        roomId,
        by: ME,
        at: Date.now(),
        text,
        kind: "text",
        ...(thread === undefined ? {} : { thread }),
        ...(mentions.length > 0 ? { mentions } : {}),
        ...(pictures === undefined ? {} : { pictures }),
        ...(targetReplySeq !== undefined ? { replyTo: targetReplySeq } : {}),
      };
      setMockSpace((current) => ({
        ...current,
        rooms: current.rooms.map((item) =>
          item.id === roomId ? { ...item, lastAt: Date.now(), unread: 0 } : item,
        ),
        messages: [...current.messages, sent],
      }));
      const asked =
        mentions[0] ?? (currentRoom?.kind === "dm" ? currentRoom.assistantId : undefined);
      if (asked !== undefined && text !== "") answerLater(roomId, seq, thread, asked);
    },
    openSession(taskId) {
      const task = spaceTasks(space).find(({ task }) => task.id === taskId)?.task;
      if (isMock) {
        flash(
          task?.sessionTitle === undefined
            ? "演示：这里会打开这次工作的会话"
            : `演示：这里会打开「${task.sessionTitle}」的会话`,
        );
        return;
      }
      if (task?.threadId) {
        if (environmentId !== null) {
          setSessionTaskId(task.id);
        } else {
          openThread(task.threadId);
        }
      } else {
        flash("这件任务还没有关联的会话");
      }
    },
    createChannel(name) {
      if (isMock) {
        flash("演示模式暂不支持新建频道");
        return;
      }
      void botSpace.command({ type: "createChannel", name }).then((err) => {
        if (err !== null) flash(err);
        else flash(`已创建频道「${name}」`);
      });
    },
    stopTurn(roomId, seq) {
      if (isMock) return;
      void botSpace.command({ type: "stopTurn", channelId: roomId, seq }).then((err) => {
        if (err !== null) flash(err);
        else flash("已请求停止这一轮");
      });
    },
    retryTurn(roomId, seq) {
      if (isMock) return;
      void botSpace.command({ type: "retryTurn", channelId: roomId, seq }).then((err) => {
        if (err !== null) flash(err);
        else flash("已重新发起这一轮");
      });
    },
  };

  if (room === undefined) return null;

  const sessionEntry =
    sessionTaskId === null
      ? undefined
      : spaceTasks(space).find(({ task }) => task.id === sessionTaskId);
  const showingSession =
    sessionEntry !== undefined &&
    sessionEntry.task.threadId !== undefined &&
    environmentId !== null;
  const hasDrawer = showingSession || panel !== "none";

  return (
    <FlashContext.Provider value={flash}>
      <div className="mx-root">
        <div className="mx-desk">
          <MessengerList
            space={space}
            now={now}
            roomId={room.id}
            actions={actions}
            folded={folded}
            onFold={setFolded}
          />
          {folded && (
            <button
              type="button"
              className="mx-side-peek"
              aria-label="展开列表"
              data-tip="展开列表"
              data-tip-pos="below"
              onClick={() => setFolded(false)}
            >
              <PanelLeftOpenIcon />
            </button>
          )}
          <div className="mx-conv" data-with-drawer={hasDrawer || undefined}>
            <MessengerConversation
              space={space}
              room={room}
              now={now}
              userName="你"
              actions={actions}
              replyTo={replyTo}
              tasksOpen={panel === "tasks"}
              demo={isMock}
            />
            {showingSession ? (
              <SessionDrawer
                environmentId={environmentId}
                room={space.rooms.find((item) => item.id === sessionEntry.task.roomId) ?? room}
                task={sessionEntry.task}
                canBack={panel === "thread" && root !== undefined}
                onBack={() => setSessionTaskId(null)}
                onPopOut={() => {
                  const targetThreadId = sessionEntry.task.threadId;
                  if (targetThreadId) openThread(targetThreadId);
                }}
                onClose={actions.closePanel}
              />
            ) : (
              panel === "thread" &&
              root !== undefined && (
                <ThreadPanel
                  key={`${room.id}:${root.seq}`}
                  space={space}
                  room={room}
                  root={root}
                  now={now}
                  userName="你"
                  actions={actions}
                />
              )
            )}
            {!showingSession && panel === "tasks" && (
              <TasksDrawer
                space={space}
                now={now}
                userName="你"
                roomId={room.id}
                openRecord={undefined}
                actions={actions}
              />
            )}
            {!showingSession && panel === "settings" && (
              <AssistantsDrawer
                space={space}
                botSpace={botSpace}
                providers={providers}
                onClose={actions.closePanel}
              />
            )}
          </div>
          <RightRail
            tasksOpen={panel === "tasks"}
            onTasks={panel === "tasks" ? actions.closePanel : actions.openTasks}
            settingsOpen={panel === "settings"}
            onSettings={() =>
              panel === "settings" ? actions.closePanel() : go({ channel: room.id, settings: "1" })
            }
            waiting={waiting}
          />
        </div>
        {toast !== null && (
          <div className="mx-toast" key={toast.at} role="status">
            {toast.text}
          </div>
        )}
      </div>
    </FlashContext.Provider>
  );
}
