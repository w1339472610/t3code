import {
  CheckIcon,
  ChevronRightIcon,
  CopyIcon,
  LinkIcon,
  ListChecksIcon,
  ListTodoIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  PanelRightIcon,
  ReplyIcon,
  SquareArrowOutUpRightIcon,
  ThumbsUpIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import ChatMarkdown from "~/components/ChatMarkdown";

import { AssistantFace, IdentityFace } from "./Faces";
import { useFlash } from "./messengerContext";
import {
  ME,
  HOST,
  assistantOf,
  elapsedText,
  hhmm,
  oneLine,
  speakerName,
  stampKeys,
  stepDid,
  stepDoing,
  tally,
  threadReplies,
  tookText,
  type MxActions,
  type MxChoice,
  type MxMessage,
  type MxPicture,
  type MxSpace,
  type MxTask,
} from "./messengerModel";

/** The four-point star that beats while an assistant works; grey and still when it is not. */
export function Star(props: { readonly still?: boolean }) {
  return (
    <span className="mx-star" data-still={props.still || undefined}>
      <i className={props.still ? undefined : "mx-live-beat"} aria-hidden />
    </span>
  );
}

function Chevron() {
  return (
    <span className="mx-chev">
      <ChevronRightIcon />
    </span>
  );
}

/** The message this one answers, as a line above the bubble. */
function Quote(props: {
  readonly space: MxSpace;
  readonly quoted: MxMessage;
  readonly userName: string;
}) {
  const text =
    oneLine(props.quoted.text) ||
    (props.quoted.task !== undefined ? props.quoted.task.title : "") ||
    (props.quoted.pictures !== undefined && props.quoted.pictures.length > 0 ? "[图片]" : "");
  return (
    <div className="mx-quote">
      <b>{speakerName(props.space, props.quoted.by, props.userName)}</b>
      <span>{text}</span>
    </div>
  );
}

function StepList(props: { readonly trail: NonNullable<MxMessage["trail"]> }) {
  const [earlier, setEarlier] = useState(false);
  const trail = props.trail;
  const shown = earlier ? trail : trail.slice(-6);
  const hidden = trail.length - shown.length;
  const lines = stampKeys(shown.map((step) => stepDid(step)));
  return (
    <ul className="mx-steps">
      {hidden > 0 && (
        <li>
          <button type="button" className="mx-steps-earlier" onClick={() => setEarlier(true)}>
            更早的 {hidden} 步
          </button>
        </li>
      )}
      {shown.map((step, index) => {
        const line = lines[index];
        if (line === undefined) return null;
        const code = step.target !== undefined && step.k !== "think" && !step.failed;
        return (
          <li key={line.key} data-failed={step.failed || undefined}>
            {step.failed ? (
              <span className="mx-check">
                <XIcon />
              </span>
            ) : step.k === "think" ? (
              <Star still />
            ) : (
              <span className="mx-check">
                <CheckIcon />
              </span>
            )}
            {code ? (
              <>
                {line.value.slice(0, line.value.length - (step.target?.length ?? 0))}
                <code>{step.target}</code>
              </>
            ) : (
              line.value
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** An assistant's turn under way: a status line that keeps talking, then what it has said and done. */
function LiveStatus(props: {
  readonly space: MxSpace;
  readonly message: MxMessage;
  readonly now: number;
  readonly userName: string;
  readonly quoted?: MxMessage | undefined;
  readonly onStop?: (() => void) | undefined;
}) {
  const { message, now } = props;
  const trail = message.trail ?? [];
  const notes = message.notes ?? [];
  const [open, setOpen] = useState(false);
  const last = trail.at(-1);
  const word =
    message.waiting === true
      ? "等你回答"
      : (message.statusText ?? (last === undefined ? "正在思考…" : stepDoing(last)));
  const waited = now - message.at;
  const counts = tally(trail);
  return (
    <div className="mx-bubble" data-kind="live" data-filled={notes.length > 0 || undefined}>
      {props.quoted !== undefined && (
        <Quote space={props.space} quoted={props.quoted} userName={props.userName} />
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          className="mx-live-head"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <Star still={message.waiting === true} />
          <span className="mx-live-text">{word}</span>
          {waited >= 60_000 && <span className="mx-live-time">· {elapsedText(waited)}</span>}
          <Chevron />
        </button>
        {props.onStop !== undefined && (
          <button
            type="button"
            className="mx-section-link"
            style={{ marginLeft: "auto" }}
            onClick={props.onStop}
          >
            停止
          </button>
        )}
      </div>
      {open && (
        <div className="mx-work-body">
          {trail.length > 0 ? <StepList trail={trail} /> : <p>还没动手</p>}
        </div>
      )}
      {counts.length > 1 && (
        <div className="mx-tally">
          {counts.map((count) => (
            <span key={count.label}>
              {count.label} <b>{count.count}</b>
            </span>
          ))}
        </div>
      )}
      {notes.length > 0 && (
        <div className="mx-notes">
          {stampKeys(notes).map((note) => (
            <p key={note.key}>{note.value}</p>
          ))}
        </div>
      )}
      <div className="mx-skel" aria-hidden>
        <i style={{ width: notes.length > 0 ? "58%" : "76%" }} />
        <i style={{ width: "38%" }} />
      </div>
    </div>
  );
}

/** 「✓ 处理了 5s ›」 over a finished answer; opens to what it did. */
function WorkLine(props: {
  readonly message: MxMessage;
  readonly sessionTitle?: string | undefined;
  readonly onOpenSession?: (() => void) | undefined;
}) {
  const { message } = props;
  const [open, setOpen] = useState(false);
  const trail = message.trail ?? [];
  const notes = message.notes ?? [];
  const took = message.tookMs ?? 0;
  if (!(took >= 60_000 || trail.length > 0 || notes.length > 0)) return null;
  return (
    <div className="mx-work" data-open={open || undefined}>
      <button
        type="button"
        className="mx-work-head"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="mx-check">
          <CheckIcon />
        </span>
        处理了 {tookText(took)}
        <Chevron />
      </button>
      {open && (
        <div className="mx-work-body">
          {stampKeys(notes).map((note) => (
            <p key={note.key}>{note.value}</p>
          ))}
          {trail.length > 0 && <StepList trail={trail} />}
          {props.onOpenSession !== undefined && (
            <button type="button" className="mx-link" onClick={props.onOpenSession}>
              看完整过程
              <SquareArrowOutUpRightIcon />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const TASK_WORDS: Record<MxTask["status"], string> = {
  queued: "排队中",
  running: "进行中",
  waiting: "等你回答",
  done: "已完成",
  failed: "没做完",
};

/** A coordinator's record of work it handed to an assistant. */
function DispatchRecord(props: {
  readonly space: MxSpace;
  readonly message: MxMessage;
  readonly now: number;
  readonly userName: string;
  readonly quoted?: MxMessage | undefined;
  readonly onOpen: () => void;
}) {
  const { space, message, now } = props;
  const task = message.task;
  if (task === undefined) return null;
  const doer = assistantOf(space, task.doerId);
  const running = task.status === "running";
  const stepMs = task.step === undefined ? 0 : now - task.step.since;
  const settled = task.status === "done" || task.status === "failed";
  return (
    <div className="mx-bubble" data-kind="dispatch">
      {props.quoted !== undefined && (
        <Quote space={space} quoted={props.quoted} userName={props.userName} />
      )}
      <button type="button" className="mx-task-title" onClick={props.onOpen}>
        <span>{task.title}</span>
        <Chevron />
      </button>
      <div className="mx-task-line">
        <IdentityFace
          id={task.doerId}
          size={16}
          assistants={space.assistants}
          userName={props.userName}
          working={running}
        />
        <b>{doer?.name ?? task.doerId}</b>
        <span className="mx-task-state" data-s={task.status}>
          <span className="mx-dot-mark" />
          {TASK_WORDS[task.status]}
        </span>
        {running && task.step !== undefined && (
          <span className="mx-task-step">
            · 第 {task.step.index}/{task.step.total} 步：{task.step.label}{" "}
            <span className="mx-time">{elapsedText(stepMs)}</span>
          </span>
        )}
      </div>
      {settled && message.text !== "" && (
        <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--mx-line)" }}>
          <WorkLine message={message} />
          <Markdown text={message.text} />
        </div>
      )}
    </div>
  );
}

/** The way into a topic, under the bubble it hangs under. */
function ThreadEntry(props: {
  readonly space: MxSpace;
  readonly message: MxMessage;
  readonly onOpen: () => void;
}) {
  const { space, message } = props;
  const task = message.task;
  const replies = threadReplies(space, message.seq);
  const doer = task === undefined ? undefined : assistantOf(space, task.doerId);
  const pending =
    task !== undefined &&
    (task.status === "running" || task.status === "queued" || task.status === "waiting");
  const failed = task?.status === "failed";
  const authors = [...new Set(replies.map((reply) => reply.by))].filter((id) => id !== ME);
  const faces =
    authors.length === 0 && doer !== undefined
      ? [doer]
      : authors
          .map((id) => assistantOf(space, id))
          .filter((assistant) => assistant !== undefined)
          .slice(0, 3);
  let label: ReactNode;
  if (pending && task !== undefined) {
    label = (
      <b data-warn={task.status !== "running" || undefined}>
        {doer?.name ?? ""} {task.status === "running" ? "工作中" : TASK_WORDS[task.status]}
      </b>
    );
  } else if (failed) {
    label = <b data-warn>{doer?.name ?? ""} 没做完</b>;
  } else if (replies.length > 0) {
    label = <b>{replies.length} 条回复</b>;
  } else {
    label = <b>{doer?.name ?? ""} 已完成</b>;
  }
  return (
    <button
      type="button"
      className="mx-thread"
      data-working={pending || undefined}
      onClick={props.onOpen}
    >
      <span className="mx-thread-avs">
        {faces.map((assistant) => (
          <AssistantFace
            key={assistant.id}
            assistant={assistant}
            size={18}
            ring
            working={pending}
          />
        ))}
      </span>
      {label}
      {replies.length > 0 && <span>最后回复 {hhmm(replies.at(-1)?.at ?? message.at)}</span>}
      <Chevron />
    </button>
  );
}

const GLYPHS: Record<string, string> = {
  在看: "👀",
  DONE: "✅",
  赞: "👍",
  收到: "🫡",
  OK: "👌",
  谢谢: "🙏",
};
const QUICK_WORDS = ["在看", "赞", "收到", "谢谢"];

function Reactions(props: {
  readonly space: MxSpace;
  readonly message: MxMessage;
  readonly userName: string;
  readonly actions: MxActions;
}) {
  const { space, message, actions } = props;
  if (message.reacts === undefined || message.reacts.length === 0) return null;
  return (
    <div className="mx-reacts">
      {message.reacts.map((react) => (
        <button
          type="button"
          key={react.word}
          className="mx-react"
          data-mine={react.who.includes(ME) || undefined}
          onClick={() => actions.toggleReaction(message.roomId, message.seq, react.word)}
        >
          <span className="mx-react-glyph">{GLYPHS[react.word] ?? "👍"}</span>
          <i />
          {react.who.map((who) => speakerName(space, who, props.userName)).join("  ")}
        </button>
      ))}
    </div>
  );
}

function Pictures(props: { readonly pictures: ReadonlyArray<MxPicture> }) {
  return (
    <div className="mx-pics">
      {props.pictures.map((picture) => (
        <div
          key={picture.name}
          className="mx-pic"
          style={{ "--pic-h": picture.hue } as CSSProperties}
        />
      ))}
    </div>
  );
}

/** The host's question under a report: archive it, or say it is not needed. */
function WrapAsk(props: { readonly task: MxTask; readonly actions: MxActions }) {
  const [mark, setMark] = useState<"archived" | "no" | null>(null);
  if (mark === "no") return null;
  if (mark === "archived") {
    return (
      <div className="mx-wrap">
        <span>已归档：{props.task.title}</span>
        <button
          type="button"
          onClick={() => {
            setMark(null);
            props.actions.archiveTask(props.task.id, false);
          }}
        >
          撤销
        </button>
      </div>
    );
  }
  return (
    <div className="mx-wrap">
      <span>看着做完了：{props.task.title}。要归档吗？</span>
      <button
        type="button"
        data-strong
        onClick={() => {
          setMark("archived");
          props.actions.archiveTask(props.task.id, true);
        }}
      >
        归档
      </button>
      <button type="button" onClick={() => setMark("no")}>
        不用
      </button>
    </div>
  );
}

/** A card the assistant asks the person to choose on. Answered, it folds to one line. */
function ChoiceCard(props: {
  readonly choice: MxChoice;
  readonly onPick?: (label: string) => void;
}) {
  const { choice } = props;
  const answered = choice.answer !== undefined;
  const [open, setOpen] = useState(false);
  const pick = props.onPick;
  return (
    <section
      className="mx-choice"
      data-answered={answered || undefined}
      data-open={open || undefined}
    >
      <header
        role={answered ? "button" : undefined}
        tabIndex={answered ? 0 : undefined}
        aria-expanded={answered ? open : undefined}
        onClick={answered ? () => setOpen((value) => !value) : undefined}
        onKeyDown={
          answered
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setOpen((value) => !value);
                }
              }
            : undefined
        }
      >
        <span className="mx-choice-kind">
          <ListChecksIcon />
        </span>
        <h4>{choice.title}</h4>
        {answered && <span className="mx-choice-picked">{choice.answer}</span>}
        <span className="mx-state-pill" data-s={answered ? "done" : "waiting"}>
          {answered ? "已提交" : "待你选择"}
        </span>
        {answered && <Chevron />}
      </header>
      {(!answered || open) && (
        <div className="mx-choice-body">
          {choice.options.map((option) => (
            <button
              type="button"
              key={option.label}
              className="mx-opt"
              data-picked={(answered && choice.answer === option.label) || undefined}
              disabled={answered}
              onClick={pick === undefined ? undefined : () => pick(option.label)}
            >
              <span className="mx-radio" />
              <span className="mx-opt-text">
                <b>
                  {option.label}
                  {option.recommended && <span className="mx-opt-tag">推荐</span>}
                </b>
                {option.desc !== undefined && <em>{option.desc}</em>}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** What can be done with a message, by the bubble, on hover. */
function HoverBar(props: {
  readonly message: MxMessage;
  readonly hasThread: boolean;
  readonly actions: MxActions;
}) {
  const { message, actions } = props;
  const flash = useFlash();
  const [menu, setMenu] = useState(false);
  const liked =
    message.reacts?.some((react) => react.word === "赞" && react.who.includes(ME)) === true;
  const task = message.task;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- closes the menu on a click elsewhere or Escape (document listeners) while it is open
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest(".mx-acts") === null) {
        setMenu(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      flash("复制失败");
      return;
    }
    flash(done);
    setMenu(false);
  };
  const link = `/space?channel=${encodeURIComponent(message.roomId)}${
    message.thread === undefined ? "" : `&thread=${message.thread}`
  }#msg-${message.seq}`;
  return (
    <div className="mx-acts" data-open={menu || undefined}>
      <button
        type="button"
        aria-label="赞"
        data-tip="赞"
        data-tip-pos="below"
        data-on={liked || undefined}
        onClick={() => actions.toggleReaction(message.roomId, message.seq, "赞")}
      >
        <ThumbsUpIcon />
      </button>
      <i />
      <button
        type="button"
        aria-label="回复"
        data-tip="回复"
        data-tip-pos="below"
        onClick={() => actions.replyTo(message.roomId, message.seq)}
      >
        <ReplyIcon />
      </button>
      {props.hasThread && (
        <button
          type="button"
          aria-label="在话题中回复"
          data-tip="在话题中回复"
          data-tip-pos="below"
          onClick={() => actions.openThread(message.roomId, message.seq)}
        >
          <MessageSquareIcon />
        </button>
      )}
      <i />
      <button
        type="button"
        aria-label="更多"
        data-tip="更多"
        data-tip-pos="below"
        data-on={menu || undefined}
        aria-expanded={menu}
        onClick={() => setMenu((value) => !value)}
      >
        <MoreHorizontalIcon />
      </button>
      {menu && (
        <div className="mx-menu" role="menu">
          <button
            type="button"
            className="mx-menu-item"
            onClick={() => void copy(message.text, "已复制文字")}
          >
            <CopyIcon />
            复制文字
          </button>
          <button
            type="button"
            className="mx-menu-item"
            onClick={() => void copy(link, "已复制链接")}
          >
            <LinkIcon />
            复制链接
          </button>
          {task?.sessionTitle !== undefined && (
            <button
              type="button"
              className="mx-menu-item"
              onClick={() => {
                actions.openSession(task.id);
                setMenu(false);
              }}
            >
              <SquareArrowOutUpRightIcon />
              打开会话
            </button>
          )}
          <button
            type="button"
            className="mx-menu-item"
            onClick={() => {
              flash("演示：接上功能后这里会记成一条事项");
              setMenu(false);
            }}
          >
            <ListTodoIcon />
            记为事项
          </button>
          {QUICK_WORDS.map((word) => (
            <button
              type="button"
              key={word}
              className="mx-menu-item"
              onClick={() => {
                actions.toggleReaction(message.roomId, message.seq, word);
                setMenu(false);
              }}
            >
              <span className="mx-react-glyph">{GLYPHS[word]}</span>
              {word}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** What a person wrote, as they wrote it; assistants they name are picked out. */
function TypedText(props: { readonly text: string }) {
  const parts = props.text.split(/(@[^\s@，。！？、,.!?：:]+)/g).filter((part) => part !== "");
  return (
    <div className="mx-text">
      {stampKeys(parts).map((part) =>
        part.value.startsWith("@") ? (
          <span key={part.key} className="mx-mention">
            {part.value}
          </span>
        ) : (
          part.value
        ),
      )}
    </div>
  );
}

/** An assistant's words: markdown. */
function Markdown(props: { readonly text: string }) {
  return (
    <div className="mx-md">
      <ChatMarkdown text={props.text} cwd={undefined} lineBreaks className="wrap-anywhere" />
    </div>
  );
}

export interface MessageItemProps {
  readonly space: MxSpace;
  readonly message: MxMessage;
  readonly now: number;
  readonly userName: string;
  readonly actions: MxActions;
  /** Continues the run above it: no avatar and name, the time on hover. */
  readonly grouped?: boolean | undefined;
  /** The next message continues this run. */
  readonly joined?: boolean | undefined;
  /** Drawn inside a topic, under the task it belongs to. */
  readonly inThread?: boolean | undefined;
  readonly rootTask?: MxTask | undefined;
  /** The assistant's card this message is the answer to, drawn folded under it. */
  readonly foldedChoice?: MxChoice | undefined;
  /** The card on this message is drawn under the person's answer instead. */
  readonly choiceFolded?: boolean | undefined;
  readonly onOpenThread: (seq: number) => void;
}

/** One line of a conversation, as Mira draws it: avatar, a small name row, a bubble. */
export function MessageItem(props: MessageItemProps) {
  const { space, message, now, userName, actions } = props;
  if (message.by === HOST) {
    return (
      <div className="mx-sys" data-chat-msg={message.seq}>
        {message.text}
      </div>
    );
  }
  const own = message.by === ME;
  const assistant = own ? undefined : assistantOf(space, message.by);
  const working = message.state === "working";
  const task = message.task;
  const grouped = props.grouped === true;
  const quoted =
    message.replyTo !== undefined && !grouped
      ? space.messages.find(
          (item) => item.seq === message.replyTo && item.roomId === message.roomId,
        )
      : undefined;
  const quote =
    quoted !== undefined && message.kind !== "text" ? (
      <Quote space={space} quoted={quoted} userName={userName} />
    ) : null;
  const openThread = () => props.onOpenThread(message.seq);

  let bubble: ReactNode = null;
  if (message.kind === "dispatch" || message.kind === "report") {
    bubble = (
      <DispatchRecord
        space={space}
        message={message}
        now={now}
        userName={userName}
        quoted={quoted}
        onOpen={openThread}
      />
    );
  } else if (working) {
    bubble = (
      <LiveStatus
        space={space}
        message={message}
        now={now}
        userName={userName}
        quoted={quoted}
        onStop={
          actions.stopTurn === undefined
            ? undefined
            : () => actions.stopTurn?.(message.roomId, message.seq)
        }
      />
    );
  } else if (message.kind === "answer") {
    bubble = (
      <div className="mx-bubble">
        {quote}
        <WorkLine
          message={message}
          onOpenSession={
            props.inThread && task?.sessionTitle !== undefined
              ? () => actions.openSession(task.id)
              : undefined
          }
        />
        {message.text !== "" && <Markdown text={message.text} />}
        {message.state === "failed" && actions.retryTurn !== undefined && (
          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="mx-head-btn"
              onClick={() => actions.retryTurn?.(message.roomId, message.seq)}
            >
              重试这一轮
            </button>
          </div>
        )}
        <Reactions space={space} message={message} userName={userName} actions={actions} />
      </div>
    );
  } else {
    bubble = (
      <div className="mx-bubble" data-own={own || undefined}>
        {message.pictures !== undefined && <Pictures pictures={message.pictures} />}
        {message.text !== "" &&
          (assistant === undefined ? (
            <TypedText text={message.text} />
          ) : message.text !== "" ? (
            <Markdown text={message.text} />
          ) : null)}
        <Reactions space={space} message={message} userName={userName} actions={actions} />
      </div>
    );
  }

  const replies = props.inThread ? [] : threadReplies(space, message.seq);
  const pendingTask =
    task !== undefined &&
    (task.status === "running" || task.status === "queued" || task.status === "waiting");
  const showThread = !props.inThread && (replies.length > 0 || pendingTask);
  const showChoice =
    message.choice !== undefined &&
    !props.choiceFolded &&
    !own &&
    message.choice.answer === undefined;
  const showWrap =
    task !== undefined &&
    task.status === "done" &&
    message.wrapAsk !== undefined &&
    !props.inThread;

  return (
    <div
      className="mx-msg"
      data-chat-msg={message.seq}
      data-own={own || undefined}
      data-ai={assistant !== undefined || undefined}
      data-grouped={grouped || undefined}
      data-joined={props.joined || undefined}
      data-live={(working && !own) || undefined}
    >
      <div className="mx-gutter">
        {grouped ? (
          <span className="mx-gtime">{hhmm(message.at)}</span>
        ) : (
          <IdentityFace
            id={message.by}
            size={32}
            assistants={space.assistants}
            userName={userName}
            working={working}
          />
        )}
      </div>
      <div className="mx-body">
        {!grouped && (
          <div className="mx-meta">
            <span className="mx-name">{speakerName(space, message.by, userName)}</span>
            {assistant !== undefined && <span className="mx-tag">助手</span>}
            {assistant !== undefined && <span>为你</span>}
            {working && !own && message.kind !== "dispatch" ? (
              <span className="mx-replying-now">
                {message.waiting === true ? "等你回答" : "正在回复"}
              </span>
            ) : (
              <span className="mx-time">{hhmm(message.at)}</span>
            )}
            {props.inThread && !own && props.rootTask?.sessionTitle !== undefined && (
              <button
                type="button"
                className="mx-open-session-pill"
                onClick={() => actions.openSession(props.rootTask?.id ?? "")}
              >
                <PanelRightIcon />
                打开会话
              </button>
            )}
          </div>
        )}
        <div className="mx-lead">
          <div className="mx-rowline">
            {bubble}
            {own && (
              <span className="mx-receipt" data-read>
                <CheckIcon style={{ width: 10, height: 10 }} />
              </span>
            )}
            <HoverBar message={message} hasThread={showThread} actions={actions} />
          </div>
          {showChoice && (
            <ChoiceCard
              choice={message.choice as MxChoice}
              onPick={(label) => actions.answer(message.roomId, message.seq, label)}
            />
          )}
          {own && props.foldedChoice !== undefined && <ChoiceCard choice={props.foldedChoice} />}
          {showThread && <ThreadEntry space={space} message={message} onOpen={openThread} />}
          {showWrap && <WrapAsk task={task} actions={actions} />}
        </div>
      </div>
    </div>
  );
}
