import { type EnvironmentId, ThreadId } from "@t3tools/contracts";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { ArrowUpRightIcon, ChevronLeftIcon, XIcon } from "lucide-react";

import ChatView from "~/components/ChatView";
import { BackgroundThreadContext } from "~/components/chat/backgroundThread";
import { ComposerHandleContext } from "~/composerHandleContext";
import type { SideChatParentPanel } from "~/lib/sideChatPane";

import type { MxRoom, MxTask } from "./messengerModel";

const TASK_STATUS_LABEL: Record<MxTask["status"], string> = {
  queued: "排队中",
  running: "进行中",
  waiting: "等你回答",
  done: "已完成",
  failed: "没做完",
};

/** Native T3 session embedded directly in the messenger right drawer, matching Mira's drawer flow. */
export function SessionDrawer(props: {
  readonly environmentId: EnvironmentId;
  readonly room: MxRoom;
  readonly task: MxTask;
  readonly canBack: boolean;
  readonly onBack: () => void;
  readonly onPopOut: () => void;
  readonly onClose: () => void;
}) {
  const { environmentId, room, task } = props;
  const threadId = task.threadId;
  if (!threadId) return null;
  // The drawer is no thread's panel, so the session is its own host; the diff panel and the
  // terminal drawer belong to the full thread view, which the header opens.
  const embeddedPanel: SideChatParentPanel = {
    hostRef: scopeThreadRef(environmentId, ThreadId.make(threadId)),
    openToolDiff() {},
    runShellCommand() {},
  };
  const prefix = room.kind === "dm" ? "" : "# ";

  return (
    <aside className="mx-drawer" data-kind="session" data-side-chat-pane aria-label="会话">
      <div className="mx-drawer-head mx-session-head">
        {props.canBack && (
          <button
            type="button"
            className="mx-icon-btn"
            aria-label="返回话题"
            data-tip="返回话题"
            data-tip-pos="below"
            onClick={props.onBack}
          >
            <ChevronLeftIcon />
          </button>
        )}
        <div className="mx-session-head-main">
          <div className="mx-session-title-row">
            <span className="mx-session-badge">会话</span>
            <h2>{task.title}</h2>
          </div>
          <div className="mx-session-crumb">
            {prefix}
            {room.title} › {task.title}
          </div>
        </div>
        <span className="mx-session-state" data-s={task.status}>
          {TASK_STATUS_LABEL[task.status]}
        </span>
        <button
          type="button"
          className="mx-icon-btn"
          aria-label="全屏打开会话"
          data-tip="在工作区打开"
          data-tip-pos="below"
          onClick={props.onPopOut}
        >
          <ArrowUpRightIcon />
        </button>
        <button
          type="button"
          className="mx-icon-btn"
          aria-label="关闭"
          data-tip="关闭"
          data-tip-pos="below"
          onClick={props.onClose}
        >
          <XIcon />
        </button>
      </div>
      <div className="mx-session-body">
        <BackgroundThreadContext value>
          <ComposerHandleContext value={null}>
            <ChatView
              environmentId={environmentId}
              threadId={ThreadId.make(threadId)}
              routeKind="server"
              embedded={embeddedPanel}
            />
          </ComposerHandleContext>
        </BackgroundThreadContext>
      </div>
    </aside>
  );
}
