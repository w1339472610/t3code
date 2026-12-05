import { ArchiveIcon, ArrowLeftIcon, ChevronRightIcon, FileTextIcon } from "lucide-react";
import { useState } from "react";

import { AssistantFace } from "./Faces";
import { MessageItem, Star } from "./MessageItem";
import { MessengerComposer } from "./MessengerComposer";
import { useAutoScroll } from "./messengerHooks";
import { useFlash } from "./messengerContext";
import {
  assistantOf,
  threadReplies,
  type MxActions,
  type MxMessage,
  type MxRoom,
  type MxSpace,
} from "./messengerModel";

/** A topic beside the conversation: the work handed to an assistant, and what came of it. */
export function ThreadPanel(props: {
  readonly space: MxSpace;
  readonly room: MxRoom;
  readonly root: MxMessage;
  readonly now: number;
  readonly userName: string;
  readonly actions: MxActions;
}) {
  const { space, root, now, actions } = props;
  const flash = useFlash();
  const [briefOpen, setBriefOpen] = useState(false);
  const task = root.task;
  const replies = threadReplies(space, root.seq, props.room.id);
  const scroll = useAutoScroll();
  const doer = task === undefined ? undefined : assistantOf(space, task.doerId);
  const requester = task === undefined ? undefined : assistantOf(space, task.requesterId);
  const working = replies.some((reply) => reply.state === "working");
  const pending =
    task !== undefined &&
    (task.status === "running" || task.status === "queued" || task.status === "waiting");
  const origin =
    root.replyTo === undefined
      ? undefined
      : space.messages.find(
          (message) => message.seq === root.replyTo && message.roomId === root.roomId,
        );
  const name = doer?.name ?? replies.at(-1)?.by ?? "";

  return (
    <aside className="mx-drawer" data-kind="thread" aria-label="话题">
      <div className="mx-drawer-head">
        <button
          type="button"
          className="mx-icon-btn"
          aria-label="返回对话"
          data-tip="返回对话"
          data-tip-pos="below"
          onClick={actions.closePanel}
        >
          <ArrowLeftIcon />
        </button>
        <AssistantFace
          assistant={doer ?? assistantOf(space, root.by)}
          size={40}
          working={working || pending}
        />
        <div className="mx-thread-head-main">
          <h2>{task?.title ?? name}</h2>
          <button
            type="button"
            className="mx-head-from"
            onClick={() =>
              flash(
                requester === undefined
                  ? "演示：这里会跳到原对话"
                  : `演示：这里会跳到 ${requester.name} 的对话`,
              )
            }
          >
            <Star />
            你交的 · 来自 {requester?.name ?? "你"}
            <ChevronRightIcon />
          </button>
        </div>
        <button
          type="button"
          className="mx-archive"
          onClick={() => {
            if (task === undefined) {
              flash("演示：话题归档在下一阶段");
              return;
            }
            actions.archiveTask(task.id, !(task.archived === true));
            flash(task.archived === true ? "已重新打开" : "已归档");
          }}
        >
          <ArchiveIcon />
          {task?.archived === true ? "已归档" : "归档"}
        </button>
      </div>
      {task !== undefined && (
        <div className="mx-brief" data-open={briefOpen || undefined}>
          <button
            type="button"
            aria-expanded={briefOpen}
            onClick={() => setBriefOpen((value) => !value)}
          >
            <FileTextIcon />
            <span>
              {requester?.name ?? "你"} 交给 {doer?.name ?? "助手"} 的说明
            </span>
            <span className="mx-chev">
              <ChevronRightIcon />
            </span>
          </button>
          {briefOpen && (
            <div className="mx-brief-body">
              <div className="mx-brief-said">{requester?.name ?? "你"}：</div>
              {task.brief}
            </div>
          )}
        </div>
      )}
      <div className="mx-scroll" key={`scroll-${props.room.id}-${root.seq}`} ref={scroll}>
        <div className="mx-scroll-inner">
          {origin !== undefined ? (
            <MessageItem
              space={space}
              message={origin}
              now={now}
              userName={props.userName}
              actions={actions}
              onOpenThread={(seq) => actions.openThread(props.room.id, seq)}
            />
          ) : task === undefined ? (
            <MessageItem
              space={space}
              message={root}
              now={now}
              userName={props.userName}
              actions={actions}
              inThread
              onOpenThread={() => {}}
            />
          ) : null}
          {(pending || replies.length > 0) && (
            <div className="mx-new">
              <span>新消息</span>
            </div>
          )}
          {replies.length === 0 && (
            <div className="mx-empty">
              <span>{pending ? `${name} 正在做` : "还没有回复"}</span>
            </div>
          )}
          {replies.map((reply) => (
            <MessageItem
              key={reply.seq}
              space={space}
              message={reply}
              now={now}
              userName={props.userName}
              actions={actions}
              inThread
              rootTask={task}
              onOpenThread={(seq) => actions.openThread(props.room.id, seq)}
            />
          ))}
        </div>
      </div>
      <MessengerComposer
        key={`composer-${props.room.id}-${root.seq}`}
        space={space}
        room={props.room}
        actions={actions}
        userName={props.userName}
        thread={root.seq}
        prefix={doer === undefined ? "" : `@${doer.name} `}
      />
    </aside>
  );
}
