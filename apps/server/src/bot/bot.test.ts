import { expect, it } from "@effect/vitest";
import {
  type BotAssistant,
  type BotMessage,
  type BotTask,
  type ChatAttachment,
  EventId,
  MessageId,
  NodeId,
  type OrchestrationV2DomainEvent,
  type OrchestrationV2Run,
  type OrchestrationV2TurnItem,
  PlanId,
  ProviderInstanceId,
  RunId,
  RuntimeRequestId,
  ThreadId,
  TurnItemId,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";

import { plainText, resolveMainReportReplyTo, turnOutcome } from "./Bot.ts";
import {
  attachmentClaimMap,
  postAttachmentProblem,
  turnAttachments,
  withClaimedAttachments,
} from "./attachments.ts";
import {
  applyDomainEvent,
  createLiveProgress,
  describeLiveStatus,
  isWaiting,
  snapshotTrail,
} from "./liveProgress.ts";
import {
  formatNoteLine,
  formatNotesForPrompt,
  parseNotesMarkdown,
  serializeNotesMarkdown,
} from "./memory.ts";
import {
  botSystemInstructions,
  brief,
  channelContext,
  firstParagraph,
  messageWords,
  messageTurnPrompt,
  persona,
  referenceBlock,
  taskOfReference,
  taskTurnPrompt,
} from "./prompt.ts";
import { formatMarkdownMirrorLine, replayRoomLog } from "./store.ts";

const at = DateTime.makeUnsafe("2026-01-01T00:00:00.000Z");
const base = (ordinal: number) => ({
  id: TurnItemId.make(`turn-item:${ordinal}`),
  threadId: ThreadId.make("thread:bot-test"),
  runId: null,
  nodeId: null,
  providerThreadId: null,
  providerTurnId: null,
  nativeItemRef: null,
  parentItemId: null,
  ordinal,
  status: "completed" as const,
  title: null,
  startedAt: at,
  completedAt: at,
  updatedAt: at,
});
const said = (ordinal: number, text: string): OrchestrationV2TurnItem => ({
  ...base(ordinal),
  type: "assistant_message",
  messageId: MessageId.make(`message:${ordinal}`),
  text,
  streaming: false,
});
const ran = (ordinal: number): OrchestrationV2TurnItem => ({
  ...base(ordinal),
  type: "command_execution",
  input: "cat hello.txt",
});
const failed = (ordinal: number, message: string): OrchestrationV2TurnItem => ({
  ...base(ordinal),
  type: "error",
  failure: { class: "provider_error", message, code: null, retryable: null },
});

const lead: BotAssistant = {
  id: "lead",
  name: "主管",
  tagline: "接需求、派活",
  job: "把要动手的活派出去。",
  canDispatch: true,
  workspaceRoot: "",
  modelSelection: null,
  runtimeMode: "full-access",
};
const dev: BotAssistant = {
  ...lead,
  id: "dev",
  name: "开发助手",
  tagline: "写代码",
  job: "负责开发。",
  canDispatch: false,
};

it("keeps what was said after the last tool call, in the order it was said", () => {
  const outcome = turnOutcome([said(2, "做完了：文件在这里。"), said(0, "我先去看一下。"), ran(1)]);
  expect(outcome).toEqual({ text: "做完了：文件在这里。", error: undefined, files: [] });
});

it("collects created and edited files from completed file_change items", () => {
  const edited: OrchestrationV2TurnItem = {
    ...base(0),
    type: "file_change",
    fileName: "docs/plan.md",
    changes: [
      { operation: "create", path: "/Users/wcl/work/docs/plan.md" },
      { operation: "delete", path: "/Users/wcl/work/docs/old.md" },
    ],
  };
  const outcome = turnOutcome([edited, said(1, "已整理好文档。")]);
  expect(outcome.files).toEqual([{ path: "/Users/wcl/work/docs/plan.md", name: "plan.md" }]);
});

it("falls back to the last paragraph when a turn ended on a tool call", () => {
  expect(turnOutcome([said(0, "第一段\n\n第二段\n\n最后一段"), ran(1)]).text).toBe("最后一段");
  expect(turnOutcome([said(0, "只有一段"), ran(1)]).text).toBe("只有一段");
  expect(turnOutcome([ran(0)]).text).toBe("");
});

it("names the error a failed turn ended with", () => {
  expect(turnOutcome([ran(0), failed(1, "rate limited")])).toEqual({
    text: "",
    error: "rate limited",
    files: [],
  });
});

it("strips the markdown of an excerpt to its words", () => {
  expect(plainText("[hello.txt](/tmp/hello.txt) 写好了 `hello from mira`，**没有**别的改动")).toBe(
    "hello.txt 写好了 hello from mira，没有别的改动",
  );
  expect(plainText("## 结果\n```\ncode\n```")).toBe("结果\ncode");
});

it("tells a dispatcher who it can hand work to, by name and id", () => {
  const text = persona({ assistant: lead, assistants: [lead, dev], channelName: "大厅" });
  expect(text).toContain("你是「主管」");
  expect(text).toContain("频道「大厅」");
  expect(text).toContain("把要动手的活派出去。");
  expect(text).toContain("## 派活");
  expect(text).toContain("开发助手（id: dev）：写代码");
  expect(persona({ assistant: dev, assistants: [lead, dev], channelName: "大厅" })).not.toContain(
    "## 派活",
  );
  const dmPersona = persona({
    assistant: lead,
    assistants: [lead, dev],
    channelName: "主管",
    channelKind: "dm",
  });
  expect(dmPersona).toContain("私信里和用户对话");
  expect(dmPersona).not.toContain("频道「主管」");
  expect(dmPersona).not.toContain("## 你的话怎么到对方那里");
  expect(botSystemInstructions(false)).toContain("私信里的内容不要主动带到其他频道");
  expect(botSystemInstructions(true)).toContain("task_wrap");
  expect(Buffer.byteLength(botSystemInstructions(false), "utf8")).toBeLessThan(4_000);
  expect(Buffer.byteLength(botSystemInstructions(true), "utf8")).toBeLessThan(4_000);
});

it("places user words and task brief before the divider and omits persona on follow-up turns", () => {
  const userMessage: BotMessage = {
    seq: 5,
    channelId: "dm-lead",
    by: "user",
    text: "帮我查一下今天的天气",
    mentions: ["lead"],
    createdAt: "2026-12-05T05:30:00.000Z",
  };
  const firstTurn = messageTurnPrompt({
    assistant: lead,
    assistants: [lead, dev],
    channelName: "主管",
    channelKind: "dm",
    earlier: [],
    message: userMessage,
    quoted: undefined,
    includePersona: true,
  });
  expect(firstTurn.indexOf("帮我查一下今天的天气")).toBe(0);
  expect(firstTurn.indexOf("---")).toBeLessThan(firstTurn.indexOf("你是「主管」"));
  expect(firstTurn).toContain("From 私信「主管」 · 用户 · dm-lead#5");

  const followUp = messageTurnPrompt({
    assistant: lead,
    assistants: [lead, dev],
    channelName: "主管",
    channelKind: "dm",
    earlier: [userMessage],
    message: { ...userMessage, seq: 6, text: "顺便看下明天" },
    quoted: undefined,
    includePersona: false,
  });
  expect(followUp.indexOf("顺便看下明天")).toBe(0);
  expect(followUp).toContain("From 私信「主管」 · 用户 · dm-lead#6");
  expect(followUp).not.toContain("你是「主管」");

  const taskPrompt = taskTurnPrompt({
    requester: lead,
    title: "查天气",
    brief: "查询北京今天和明天的天气并汇总。",
    additions: [],
    originText: "帮我查一下今天的天气",
    channelId: "dm-lead",
    channelName: "主管",
    channelKind: "dm",
    recordSeq: 7,
    createdAt: "2026-12-05T05:31:00.000Z",
    personaBlock: persona({
      assistant: dev,
      assistants: [lead, dev],
      channelName: "主管",
      channelKind: "dm",
      inTask: true,
    }),
  });
  expect(taskPrompt.indexOf("帮我查一下今天的天气")).toBeLessThan(taskPrompt.indexOf("---"));
  expect(taskPrompt.indexOf("---")).toBeLessThan(taskPrompt.indexOf("你是「开发助手」"));

  const batched = messageTurnPrompt({
    assistant: lead,
    assistants: [lead, dev],
    channelName: "主管",
    channelKind: "dm",
    earlier: [],
    message: { ...userMessage, seq: 6, text: "只要减肥相关的" },
    batch: [
      { ...userMessage, seq: 5, text: "帮我看下小红书最新文章" },
      { ...userMessage, seq: 6, text: "只要减肥相关的" },
    ],
    quoted: undefined,
    includePersona: false,
  });
  expect(batched).toContain("[1] #5（用户）：帮我看下小红书最新文章");
  expect(batched).toContain("[2] #6（用户）：只要减肥相关的");
  expect(batched).toContain("共 2 条连续消息");
  expect(batched).toContain("属于同一件事请合并一次回答");

  const referenced = messageTurnPrompt({
    assistant: lead,
    assistants: [lead, dev],
    channelName: "大厅",
    earlier: [],
    message: { ...userMessage, seq: 8, text: "看看 @话题[查天气] 和 @会话[打招呼]" },
    quoted: undefined,
    includePersona: true,
    references: [
      { kind: "topic", title: "查天气", task: task("t-1", "查天气"), doer: "开发助手" },
      { kind: "session", title: "打招呼", threadId: "7761f38c" },
    ],
  });
  expect(referenced.indexOf("看看 @话题[查天气] 和 @会话[打招呼]")).toBe(0);
  expect(referenced).toContain("- 话题「查天气」：任务 id t-1，已完成，开发助手在做");
  expect(referenced).toContain(
    "- 会话「打招呼」：T3 会话，线程 id 7761f38c，用 `t3_thread_read` 读它",
  );
  expect(referenced.indexOf("线程 id 7761f38c")).toBeLessThan(referenced.indexOf("---"));
});

const task = (id: string, title: string, patch: Partial<BotTask> = {}): BotTask => ({
  id,
  title,
  brief: "",
  requesterId: "lead",
  doerId: "dev",
  channelId: "general",
  requestSeq: 1,
  recordSeq: 1,
  threadId: null,
  projectId: null,
  status: "done",
  createdAt: "2026-12-05T05:30:00.000Z",
  ...patch,
});

it("names the task a topic mention stands for and says when nothing does", () => {
  const tasks = [
    task("t-1", "查天气"),
    task("t-2", "查天气", { archived: true }),
    task("t-3", "查天气 北京"),
  ];
  expect(taskOfReference(tasks, "查天气")?.id).toBe("t-1");
  expect(taskOfReference(tasks, "查天气 北京")?.id).toBe("t-3");
  expect(taskOfReference([tasks[1]!], "查天气")?.id).toBe("t-2");
  expect(taskOfReference(tasks, "查湿度")).toBeUndefined();
  expect(
    referenceBlock([
      { kind: "topic", title: "查湿度", task: undefined, doer: undefined },
      { kind: "session", title: "不存在的会话", threadId: undefined },
      { kind: "file", title: "/Users/wcl/docs/fde.md", path: "/Users/wcl/docs/fde.md" },
      { kind: "file", title: "FDE一页纸.pdf", path: undefined },
    ]).split("\n"),
  ).toStrictEqual([
    "用户在这条消息里 @ 了这些，对应如下：",
    "- 话题「查湿度」：空间里没有这个话题，请跟用户确认是哪一件。",
    "- 会话「不存在的会话」：没有找到同名的 T3 会话，请跟用户确认是哪一个。",
    "- 文件「/Users/wcl/docs/fde.md」：本地文档路径 `/Users/wcl/docs/fde.md`，请直接读取该文件作为参考材料。",
    "- 文件「FDE一页纸.pdf」：频道里的历史文档或附件，如本地路径不明确请用 `chat_history` 查看来源消息或向用户确认。",
  ]);
  expect(referenceBlock([])).toBe("");
});

it("marks the task cards and replies of the channel log it hands over", () => {
  const message = (seq: number, patch: Partial<BotMessage>): BotMessage => ({
    seq,
    channelId: "general",
    by: "user",
    text: `第 ${seq} 句`,
    mentions: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    ...patch,
  });
  const log = channelContext(
    [
      message(1, {}),
      message(2, {
        by: "lead",
        text: "",
        replyTo: 1,
        card: { kind: "task", state: "done", notes: [], taskId: "t-1", title: "建文件" },
      }),
    ],
    (id) => (id === "user" ? "用户" : "主管"),
  );
  expect(log).toBe("【用户】#1 第 1 句\n【主管】#2（派了任务「建文件」）");
});

it("cuts a brief by characters, not by halves of one", () => {
  expect(brief("ab😀cd", 3)).toBe("ab😀…");
  expect(brief("ab😀cd", 5)).toBe("ab😀cd");
  expect(brief("  a  b  ", 10)).toBe("a  b");
});

const upload = (ordinal: number, type: "image" | "file" = "file"): ChatAttachment =>
  type === "image"
    ? {
        type,
        id: `pending-00000000-0000-4000-8000-${ordinal.toString(16).padStart(12, "0")}.png`,
        name: `截图${ordinal}.png`,
        mimeType: "image/png",
        sizeBytes: 1234,
      }
    : {
        type,
        id: `pending-00000000-0000-4000-8000-${ordinal.toString(16).padStart(12, "0")}`,
        name: `说明${ordinal}.pdf`,
        mimeType: "application/pdf",
        sizeBytes: 5678,
      };
const carrying = (
  seq: number,
  attachments: ReadonlyArray<ChatAttachment>,
  text = "",
): BotMessage => ({
  seq,
  channelId: "general",
  by: "user",
  text,
  mentions: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  attachments,
});

it("names what a message attached wherever its words are repeated to an assistant", () => {
  const shot = carrying(5, [upload(1, "image")], "这里报错了");
  const onlyShot = carrying(6, [upload(2, "image")]);
  const prompt = messageTurnPrompt({
    assistant: lead,
    assistants: [lead, dev],
    channelName: "大厅",
    earlier: [],
    message: shot,
    quoted: onlyShot,
    includePersona: false,
  });
  expect(prompt).toContain("> 引用 用户 #6：[附件：截图2.png]");
  expect(prompt).toContain("[附件：截图1.png]\n这里报错了");
  const batch = messageTurnPrompt({
    assistant: lead,
    assistants: [lead, dev],
    channelName: "大厅",
    earlier: [],
    message: onlyShot,
    batch: [shot, onlyShot],
    quoted: undefined,
    includePersona: false,
  });
  expect(batch).toContain("[1] #5（用户）：[附件：截图1.png] 这里报错了");
  expect(batch).toContain("[2] #6（用户）：[附件：截图2.png]");
  expect(messageWords(shot, " ")).toBe("[附件：截图1.png] 这里报错了");
  expect(messageWords(carrying(7, [], "没有附件"))).toBe("没有附件");
  expect(channelContext([shot], () => "用户")).toBe("【用户】#5 [附件：截图1.png] 这里报错了");
  expect(formatMarkdownMirrorLine(shot, "你").line).toBe(
    "- 00:00 **你** [附件:截图1.png]: 这里报错了 <!-- #5 -->",
  );
});

it("carries each upload of a turn once and swaps in the thread's copies", () => {
  const shot = upload(1, "image");
  const doc = upload(2);
  const first = carrying(1, [shot]);
  const second = carrying(2, [doc, shot]);
  expect(turnAttachments([first, second], carrying(3, [doc]))).toEqual([shot, doc]);
  expect(turnAttachments([first], undefined)).toEqual([shot]);
  expect(turnAttachments([carrying(1, [])], undefined)).toEqual([]);

  const shotCopy = { ...shot, id: "bot-general-lead-00000000-0000-4000-8000-000000000001.png" };
  const docCopy = { ...doc, id: "bot-general-lead-00000000-0000-4000-8000-000000000002" };
  const claims = attachmentClaimMap([shotCopy, docCopy], [shot, doc]);
  expect(claims).toEqual(
    new Map([
      [shot.id, shotCopy],
      [doc.id, docCopy],
    ]),
  );
  // A thread that did not echo one attachment per upload leaves every id as it was.
  expect(attachmentClaimMap([shotCopy], [shot, doc])).toEqual(new Map());
  expect(attachmentClaimMap(undefined, [shot])).toEqual(new Map());
  expect(withClaimedAttachments(second, claims)).toEqual({
    ...second,
    attachments: [docCopy, shotCopy],
  });
  expect(withClaimedAttachments(first, new Map())).toBe(first);
});

it("refuses attachments that are not fresh uploads or that break the send limits", () => {
  expect(postAttachmentProblem([])).toBeNull();
  expect(postAttachmentProblem([upload(1)])).toBeNull();
  expect(
    postAttachmentProblem([
      { ...upload(1), id: "bot-general-lead-00000000-0000-4000-8000-000000000001" },
    ]),
  ).toBe("附件不是刚上传的，请移除后重新添加。");
  expect(postAttachmentProblem(Array.from({ length: 101 }, (_, index) => upload(index + 1)))).toBe(
    "附件发不了：You can attach up to 100 files per message or question response.",
  );
});

it("maps tool calls, todo plans, and waiting approvals into live turn progress", () => {
  const runId = RunId.make("run:bot-live-1");
  const threadId = ThreadId.make("thread:bot-test");
  const progress = createLiveProgress(runId);
  const eventBase = (seq: number) => ({
    id: EventId.make(`evt:${seq}`),
    threadId,
    runId,
    occurredAt: DateTime.makeUnsafe(`2026-01-01T00:00:0${seq}.000Z`),
  });

  // Command execution -> test step; internal chat_reply tool is ignored
  const testCmd: OrchestrationV2DomainEvent = {
    ...eventBase(1),
    type: "turn-item.updated",
    payload: {
      ...base(1),
      runId,
      type: "command_execution",
      input: "vp test run apps/server/src/bot/bot.test.ts",
      status: "running",
    },
  };
  expect(applyDomainEvent(progress, testCmd).changed).toBe(true);
  expect(snapshotTrail(progress)).toEqual([{ k: "test" }]);

  const internalReply: OrchestrationV2DomainEvent = {
    ...eventBase(2),
    type: "turn-item.updated",
    payload: {
      ...base(2),
      runId,
      type: "dynamic_tool",
      toolName: "chat_reply",
      input: { text: "进度" },
    },
  };
  expect(applyDomainEvent(progress, internalReply).changed).toBe(false);

  // File change -> edit step with short path
  const editEvent: OrchestrationV2DomainEvent = {
    ...eventBase(3),
    type: "turn-item.updated",
    payload: {
      ...base(3),
      runId,
      type: "file_change",
      fileName: "/repo/apps/server/src/bot/Bot.ts",
      status: "completed",
    },
  };
  expect(applyDomainEvent(progress, editEvent).changed).toBe(true);
  expect(snapshotTrail(progress)).toEqual([{ k: "test" }, { k: "edit", target: "bot/Bot.ts" }]);

  // Todo list -> 第 N/M 步
  const planEvent: OrchestrationV2DomainEvent = {
    ...eventBase(4),
    type: "plan.updated",
    payload: {
      id: PlanId.make("plan:1"),
      threadId,
      runId,
      nodeId: NodeId.make("node:1"),
      status: "active",
      kind: "todo_list",
      steps: [
        { id: "s1", text: "补合约字段", status: "completed" },
        { id: "s2", text: "接通事件流", status: "running" },
        { id: "s3", text: "跑闭环验收", status: "pending" },
      ],
    },
  };
  expect(applyDomainEvent(progress, planEvent).changed).toBe(true);
  expect(progress.step).toEqual({
    index: 2,
    total: 3,
    label: "接通事件流",
    since: "2026-01-01T00:00:04.000Z",
  });
  expect(describeLiveStatus(progress)).toBe("第 2/3 步：接通事件流");

  // Approval request -> 等你回答 (urgent)
  const approvalEvent: OrchestrationV2DomainEvent = {
    ...eventBase(5),
    type: "turn-item.updated",
    payload: {
      ...base(5),
      runId,
      type: "approval_request",
      requestId: RuntimeRequestId.make("req:1"),
      requestKind: "command",
      status: "waiting",
    },
  };
  const waitResult = applyDomainEvent(progress, approvalEvent);
  expect(waitResult.changed).toBe(true);
  expect(waitResult.urgent).toBe(true);
  expect(isWaiting(progress)).toBe(true);
  expect(describeLiveStatus(progress)).toBe("等你回答");

  // Terminal run.updated stops the stream
  const terminal: OrchestrationV2Run = {
    id: runId,
    threadId,
    ordinal: 1,
    providerInstanceId: ProviderInstanceId.make("codex"),
    modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-5" },
    providerThreadId: null,
    userMessageId: MessageId.make("msg:1"),
    rootNodeId: NodeId.make("node:1"),
    activeAttemptId: null,
    status: "completed",
    requestedAt: at,
    startedAt: at,
    completedAt: at,
    checkpointId: null,
    contextHandoffId: null,
    freshContext: false,
  };
  const doneEvent: OrchestrationV2DomainEvent = {
    ...eventBase(6),
    type: "run.updated",
    payload: terminal,
  };
  const doneResult = applyDomainEvent(progress, doneEvent);
  expect(doneResult.terminalRun?.id).toBe(runId);
});

it("extracts the first paragraph for Mira-style main-flow echo", () => {
  expect(firstParagraph("已完成页面制作，产出在 index.html。\n\n详细验证：\n- 检查了语法")).toBe(
    "已完成页面制作，产出在 index.html。",
  );
  expect(firstParagraph("只有一段结论")).toBe("只有一段结论");
  expect(firstParagraph("## 结论\n\n这份点餐方案整体可行，但缺少异常处理。\n\n详细建议：")).toBe(
    "这份点餐方案整体可行，但缺少异常处理。",
  );
  expect(firstParagraph("### 结论\n这份方案可以直接落地。")).toBe("结论\n这份方案可以直接落地。");
});

it("omits superseded task-reports from channelContext", () => {
  const log = channelContext(
    [
      {
        seq: 1,
        channelId: "general",
        by: "user",
        text: "看看这个方案",
        mentions: ["lead"],
        createdAt: "2026-12-05T12:00:00.000Z",
      },
      {
        seq: 2,
        channelId: "general",
        by: "lead",
        text: "第一轮结论",
        replyTo: 1,
        mentions: [],
        card: {
          kind: "task-report",
          state: "done",
          notes: [],
          taskId: "t-1",
          title: "评审方案",
        },
        createdAt: "2026-12-05T12:01:00.000Z",
      },
      {
        seq: 3,
        channelId: "general",
        by: "lead",
        text: "第二轮更新结论",
        replyTo: 1,
        mentions: [],
        card: {
          kind: "task-report",
          state: "done",
          notes: [],
          supersedes: 2,
          taskId: "t-1",
          title: "评审方案",
        },
        createdAt: "2026-12-05T12:02:00.000Z",
      },
    ],
    (id) => (id === "user" ? "用户" : "主管"),
  );
  expect(log).not.toContain("第一轮结论");
  expect(log).toContain("第二轮更新结论");
});

it("quotes the user's main-flow follow-up rather than the internal task-note relay", () => {
  const messages: ReadonlyArray<BotMessage> = [
    {
      seq: 1,
      channelId: "dm-lead",
      by: "user",
      text: "帮我派活给助手写一个hello网页",
      mentions: ["lead"],
      createdAt: "2026-12-07T05:29:00.000Z",
    },
    {
      seq: 2,
      channelId: "dm-lead",
      by: "lead",
      text: "我已把 Hello 网页交给开发助手制作",
      replyTo: 1,
      mentions: [],
      card: { kind: "task", state: "working", notes: [], taskId: "t-1", title: "制作 Hello 网页" },
      createdAt: "2026-12-07T05:29:05.000Z",
    },
    {
      seq: 3,
      channelId: "dm-lead",
      by: "user",
      text: "hello网页中加上你好",
      mentions: ["lead"],
      createdAt: "2026-12-07T05:29:20.000Z",
    },
    {
      seq: 4,
      channelId: "dm-lead",
      by: "lead",
      text: "补充用户要求：请在 Hello 网页中加入“你好”",
      thread: 2,
      replyTo: 3,
      mentions: ["dev"],
      card: {
        kind: "task-note",
        state: "done",
        notes: [],
        taskId: "t-1",
        title: "制作 Hello 网页",
      },
      createdAt: "2026-12-07T05:29:25.000Z",
    },
    {
      seq: 5,
      channelId: "dm-lead",
      by: "user",
      text: "话题里的补充",
      thread: 2,
      replyTo: 2,
      mentions: ["dev"],
      createdAt: "2026-12-07T05:30:00.000Z",
    },
  ];

  expect(
    resolveMainReportReplyTo(messages, {
      channelId: "dm-lead",
      requestSeq: 1,
      answerSeq: 4,
    }),
  ).toBe(3);

  expect(
    resolveMainReportReplyTo(messages, {
      channelId: "dm-lead",
      requestSeq: 1,
      answerSeq: 5,
    }),
  ).toBe(1);

  expect(
    resolveMainReportReplyTo(messages, {
      channelId: "dm-lead",
      requestSeq: 1,
    }),
  ).toBe(1);
});

it("replays room JSONL logs with edits and removals and formats markdown mirror lines", () => {
  const m1: BotMessage = {
    seq: 1,
    channelId: "general",
    by: "user",
    text: "你好",
    mentions: [],
    createdAt: "2026-12-05T12:00:00.000Z",
  };
  const m2: BotMessage = {
    seq: 2,
    channelId: "general",
    by: "lead",
    text: "占位",
    replyTo: 1,
    mentions: [],
    createdAt: "2026-12-05T12:00:01.000Z",
  };
  const m3: BotMessage = {
    seq: 3,
    channelId: "general",
    by: "dev",
    text: "完整结果",
    thread: 1,
    replyTo: 1,
    mentions: [],
    createdAt: "2026-12-05T12:00:05.000Z",
  };
  const log = [
    JSON.stringify({ v: 1, kind: "message", message: m1 }),
    JSON.stringify({ v: 1, kind: "message", message: m2 }),
    JSON.stringify({ v: 1, kind: "remove", seq: 2, ts: "2026-12-05T12:00:02.000Z" }),
    JSON.stringify({ v: 1, kind: "message", message: m3 }),
    JSON.stringify({
      v: 1,
      kind: "edit",
      seq: 3,
      message: { ...m3, text: "更新后的结果" },
      ts: "2026-12-05T12:00:06.000Z",
    }),
  ].join("\n");
  const replayed = replayRoomLog(log);
  expect(replayed.map((m) => [m.seq, m.text])).toEqual([
    [1, "你好"],
    [3, "更新后的结果"],
  ]);
  expect(formatMarkdownMirrorLine(m3, "开发助手")).toEqual({
    day: "2026-12-05",
    line: "- 12:00 **开发助手** ⤷#1 ↩#1: 完整结果 <!-- #3 -->",
  });
});

it("parses, serializes, and formats three-section cross-session assistant notes", () => {
  const doneLine = formatNoteLine("建表完成", "2026-12-05T12:00:00.000Z", "general#10");
  const lessonLine = formatNoteLine("先读测试再改", "2026-12-05T12:00:00.000Z", "dm-lead#2");
  const raw = serializeNotesMarkdown("开发助手", {
    done: [doneLine],
    lessons: [lessonLine],
    background: ["12-05 主仓库在 /repo · general#1"],
  });
  const parsed = parseNotesMarkdown("dev", "/tmp/dev.md", raw);
  expect(parsed.done).toEqual(["12-05 建表完成 · general#10"]);
  expect(parsed.lessons).toEqual(["12-05 先读测试再改 · dm-lead#2"]);
  expect(parsed.background).toEqual(["12-05 主仓库在 /repo · general#1"]);
  const block = formatNotesForPrompt(parsed);
  expect(block).toContain("### Lessons");
  expect(block).toContain("### Background");
  expect(block).toContain("### Done");
});
