import * as Schema from "effect/Schema";

import { IsoDateTime, TrimmedNonEmptyString } from "./baseSchemas.ts";
import { ChatAttachment } from "./chatAttachment.ts";
import { RuntimeMode } from "./providerPolicy.ts";

/**
 * The bot layer: a space of channels where assistants answer the person and hand work to each
 * other. Each assistant talks through one durable T3 thread per channel, and each task it is
 * handed runs in a thread of its own. The layer keeps only the channel log, tasks and inbox.
 */
export const BotAssistantId = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,64}$/));
export type BotAssistantId = typeof BotAssistantId.Type;

export const BotModelSelection = Schema.Struct({
  instanceId: TrimmedNonEmptyString,
  model: TrimmedNonEmptyString,
});
export type BotModelSelection = typeof BotModelSelection.Type;

export const BotAvatarShape = Schema.Literals([
  "blob",
  "squircle",
  "capsule",
  "orb",
  "pillow",
  "cat",
  "ghost",
  "bot",
  "star",
  "clover",
]);
export type BotAvatarShape = typeof BotAvatarShape.Type;

export const BotAvatarEyes = Schema.Literals(["dots", "happy", "starry", "cool", "wink", "sleepy"]);
export type BotAvatarEyes = typeof BotAvatarEyes.Type;

export const BotAssistant = Schema.Struct({
  id: BotAssistantId,
  name: TrimmedNonEmptyString,
  tagline: Schema.String,
  /** Optional custom avatar colour (hex), silhouette, eyes, emoji, or resized data URL image. */
  avatarInk: Schema.optionalKey(Schema.String),
  avatarShape: Schema.optionalKey(BotAvatarShape),
  avatarEyes: Schema.optionalKey(BotAvatarEyes),
  avatarEmoji: Schema.optionalKey(Schema.String),
  avatarImage: Schema.optionalKey(Schema.String),
  /** Who it is and how it works: given to it on every turn. */
  job: Schema.String,
  /** Default ways of working (做法); this turn's ask wins over them. */
  ways: Schema.optionalKey(Schema.Array(Schema.String)),
  /** Standing rules the person asked it to keep (规矩). */
  rules: Schema.optionalKey(Schema.Array(Schema.String)),
  /** What it may need to know before starting (开工前会问). */
  needs: Schema.optionalKey(Schema.String),
  /** Optional allowlist of assistant ids this one may hand work to. */
  allowCall: Schema.optionalKey(Schema.Array(BotAssistantId)),
  /** MCP server names explicitly hidden from this assistant's threads. */
  disabledMcpServers: Schema.optionalKey(Schema.Array(TrimmedNonEmptyString)),
  /** Max concurrent tasks this assistant runs before queuing new ones (default 2). */
  maxConcurrency: Schema.optionalKey(Schema.Number),
  canDispatch: Schema.Boolean,
  /** Empty means a folder of its own under the T3 home. */
  workspaceRoot: Schema.String,
  modelSelection: Schema.NullOr(BotModelSelection),
  runtimeMode: RuntimeMode,
  builtin: Schema.optional(Schema.Boolean),
});
export type BotAssistant = typeof BotAssistant.Type;

export const BotChannelKind = Schema.Literals(["dm", "channel"]);
export type BotChannelKind = typeof BotChannelKind.Type;

export const BotChannel = Schema.Struct({
  id: Schema.String,
  name: TrimmedNonEmptyString,
  kind: Schema.optionalKey(BotChannelKind),
  /** The assistant this private chat is with, when `kind === "dm"`. */
  assistantId: Schema.optionalKey(BotAssistantId),
  /** Highest message `seq` the person has read in this channel. */
  readSeq: Schema.optionalKey(Schema.Number),
  createdAt: IsoDateTime,
});
export type BotChannel = typeof BotChannel.Type;

export const BotWorkStepKind = Schema.Literals([
  "think",
  "read",
  "find",
  "edit",
  "test",
  "check",
  "shell",
  "web",
  "commit",
  "git",
  "write",
  "tool",
]);
export type BotWorkStepKind = typeof BotWorkStepKind.Type;

/** One step of a turn, as the channel shows it: what kind of thing was done, and to what. */
export const BotWorkStep = Schema.Struct({
  k: BotWorkStepKind,
  target: Schema.optionalKey(Schema.String),
  failed: Schema.optionalKey(Schema.Boolean),
});
export type BotWorkStep = typeof BotWorkStep.Type;

/** Current plan step of a running task: 「第 N/M 步：…」。 */
export const BotTaskStep = Schema.Struct({
  index: Schema.Number,
  total: Schema.Number,
  label: Schema.String,
  since: IsoDateTime,
});
export type BotTaskStep = typeof BotTaskStep.Type;

/** `answer`: a reply of an assistant. `task`: work handed out. `task-result`: full delivery inside the task topic. `task-report`: first-paragraph summary echoed to the main flow. `task-note`: additions. */
export const BotMessageCard = Schema.Struct({
  kind: Schema.Literals(["answer", "task", "task-result", "task-report", "task-note"]),
  state: Schema.Literals(["working", "done", "failed"]),
  /** Progress notes the assistant sent while working. */
  notes: Schema.Array(Schema.String),
  /** Steps taken during the turn; live while working, persisted on finish. */
  trail: Schema.optionalKey(Schema.Array(BotWorkStep)),
  /** Live status line while working (in-memory only, not persisted). */
  statusText: Schema.optionalKey(Schema.String),
  /** Stopped on an approval or question and waiting for the person (in-memory only). */
  waiting: Schema.optionalKey(Schema.Boolean),
  /** Elapsed time in ms, persisted when the turn ends. */
  tookMs: Schema.optionalKey(Schema.Number),
  /** Why the task looks finished, for 「看着做完了：…。要归档吗？」. */
  wrapReason: Schema.optionalKey(Schema.String),
  taskId: Schema.optionalKey(Schema.String),
  title: Schema.optionalKey(Schema.String),
  reason: Schema.optionalKey(Schema.String),
});
export type BotMessageCard = typeof BotMessageCard.Type;

export const BotReaction = Schema.Struct({
  word: Schema.String,
  who: Schema.Array(Schema.String),
});
export type BotReaction = typeof BotReaction.Type;

export const BotChoiceOption = Schema.Struct({
  label: Schema.String,
  desc: Schema.optionalKey(Schema.String),
  recommended: Schema.optionalKey(Schema.Boolean),
  value: Schema.optionalKey(Schema.String),
});
export type BotChoiceOption = typeof BotChoiceOption.Type;

export const BotChoiceCard = Schema.Struct({
  title: Schema.String,
  options: Schema.Array(BotChoiceOption),
  answer: Schema.optionalKey(Schema.String),
  /** Set when this card bridges a T3 RuntimeRequest (approval or user input). */
  runtimeRequestId: Schema.optionalKey(Schema.String),
  runtimeThreadId: Schema.optionalKey(Schema.String),
  runtimeKind: Schema.optionalKey(Schema.Literals(["approval", "user_input"])),
  runtimeQuestionId: Schema.optionalKey(Schema.String),
});
export type BotChoiceCard = typeof BotChoiceCard.Type;

export const BotMessage = Schema.Struct({
  seq: Schema.Number,
  channelId: Schema.String,
  /** `user`, `host`, or an assistant id. */
  by: Schema.String,
  /** Relayed on behalf of `by` by another assistant (e.g. a task brief handed over in its topic). */
  via: Schema.optionalKey(Schema.String),
  text: Schema.String,
  /** Pictures and files sent with it. An upload's id is replaced by the copy the assistant's thread keeps. */
  attachments: Schema.optionalKey(Schema.Array(ChatAttachment)),
  /** The message this one answers. */
  replyTo: Schema.optionalKey(Schema.Number),
  /** All request seqs answered together when multiple consecutive messages were batched in one turn. */
  replyToSeqs: Schema.optionalKey(Schema.Array(Schema.Number)),
  /** Thread root seq (one level deep), when posted inside a topic. */
  thread: Schema.optionalKey(Schema.Number),
  mentions: Schema.Array(Schema.String),
  card: Schema.optionalKey(BotMessageCard),
  choice: Schema.optionalKey(BotChoiceCard),
  reacts: Schema.optionalKey(Schema.Array(BotReaction)),
  /** Several messages reached the assistant in one turn; the answer is on the first. */
  joinedInto: Schema.optionalKey(Schema.Number),
  clientRef: Schema.optionalKey(Schema.String),
  createdAt: IsoDateTime,
});
export type BotMessage = typeof BotMessage.Type;

export const BotTaskStatus = Schema.Literals([
  "queued",
  "running",
  "waiting",
  "done",
  "failed",
  "stopped",
]);
export type BotTaskStatus = typeof BotTaskStatus.Type;

export const BotTask = Schema.Struct({
  id: Schema.String,
  title: TrimmedNonEmptyString,
  brief: Schema.String,
  requesterId: BotAssistantId,
  doerId: BotAssistantId,
  channelId: Schema.String,
  /** The person's message the requester was answering when it handed this out. */
  requestSeq: Schema.Number,
  /** The message the round under way answers: the request, or the last note added to the task. */
  answerSeq: Schema.optionalKey(Schema.Number),
  /** The `task` card in the channel that records it. */
  recordSeq: Schema.Number,
  threadId: Schema.NullOr(Schema.String),
  projectId: Schema.NullOr(Schema.String),
  status: BotTaskStatus,
  /** Live plan step while running (in-memory only, not persisted). */
  step: Schema.optionalKey(BotTaskStep),
  result: Schema.optionalKey(Schema.String),
  wrapReason: Schema.optionalKey(Schema.String),
  archived: Schema.optionalKey(Schema.Boolean),
  createdAt: IsoDateTime,
  endedAt: Schema.optionalKey(IsoDateTime),
});
export type BotTask = typeof BotTask.Type;

/** What waits for the person: `pending` until they archive it or say it needs no look. */
export const BotInboxState = Schema.Literals(["pending", "archived", "dismissed"]);
export type BotInboxState = typeof BotInboxState.Type;

export const BotInboxItem = Schema.Struct({
  id: Schema.String,
  taskId: Schema.String,
  title: TrimmedNonEmptyString,
  excerpt: Schema.String,
  channelId: Schema.String,
  state: BotInboxState,
  createdAt: IsoDateTime,
  decidedAt: Schema.optionalKey(IsoDateTime),
});
export type BotInboxItem = typeof BotInboxItem.Type;

/** Where an assistant's durable thread for a channel is, so the client can open it. */
export const BotBinding = Schema.Struct({
  channelId: Schema.String,
  assistantId: BotAssistantId,
  threadId: Schema.String,
  projectId: Schema.String,
});
export type BotBinding = typeof BotBinding.Type;

export const BotFeishuService = Schema.Literals(["feishu", "lark"]);
export type BotFeishuService = typeof BotFeishuService.Type;

export const BotFeishuConnectionStatus = Schema.Literals([
  "idle",
  "connecting",
  "connected",
  "reconnecting",
  "conflict",
  "error",
]);
export type BotFeishuConnectionStatus = typeof BotFeishuConnectionStatus.Type;

/** Present only while a QR registration waits for the scan, or after it failed. */
export const BotFeishuRegistrationStatus = Schema.Literals(["pending", "expired", "error"]);
export type BotFeishuRegistrationStatus = typeof BotFeishuRegistrationStatus.Type;

export const BotFeishuRegistrationState = Schema.Struct({
  status: BotFeishuRegistrationStatus,
  service: BotFeishuService,
  userCode: Schema.optionalKey(Schema.String),
  verificationUrl: Schema.optionalKey(Schema.String),
  expiresAt: Schema.optionalKey(Schema.Number),
  error: Schema.optionalKey(Schema.String),
});
export type BotFeishuRegistrationState = typeof BotFeishuRegistrationState.Type;

export const BotFeishuState = Schema.Struct({
  configured: Schema.Boolean,
  service: BotFeishuService,
  appId: Schema.NullOr(Schema.String),
  ownerOpenId: Schema.NullOr(Schema.String),
  assistantId: BotAssistantId,
  status: BotFeishuConnectionStatus,
  error: Schema.optionalKey(Schema.String),
  registration: Schema.optionalKey(BotFeishuRegistrationState),
});
export type BotFeishuState = typeof BotFeishuState.Type;

export const BotSnapshot = Schema.Struct({
  seq: Schema.Number,
  assistants: Schema.Array(BotAssistant),
  channels: Schema.Array(BotChannel),
  messages: Schema.Array(BotMessage),
  tasks: Schema.Array(BotTask),
  inbox: Schema.Array(BotInboxItem),
  bindings: Schema.Array(BotBinding),
  /** Raw markdown of each assistant's cross-session notes (`assistant-memory/<id>.md`). */
  notes: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  /** Self-built Feishu / Lark bot connection state. */
  feishu: Schema.optionalKey(BotFeishuState),
});
export type BotSnapshot = typeof BotSnapshot.Type;

export const BotCommand = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("postMessage"),
    channelId: Schema.String,
    text: Schema.String,
    /** Fresh uploads, as `attachments.createUploadUrl` returned their ids. */
    attachments: Schema.optionalKey(Schema.Array(ChatAttachment)),
    replyTo: Schema.optional(Schema.Number),
    thread: Schema.optionalKey(Schema.Number),
    /** Sent again after a dropped connection; a message with it is not posted twice. */
    clientRef: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({ type: Schema.Literal("saveAssistant"), assistant: BotAssistant }),
  Schema.Struct({ type: Schema.Literal("deleteAssistant"), id: BotAssistantId }),
  Schema.Struct({ type: Schema.Literal("createChannel"), name: TrimmedNonEmptyString }),
  Schema.Struct({ type: Schema.Literal("openDm"), assistantId: BotAssistantId }),
  Schema.Struct({
    type: Schema.Literal("markRead"),
    channelId: Schema.String,
    seq: Schema.Number,
  }),
  Schema.Struct({
    type: Schema.Literal("archiveTask"),
    taskId: Schema.String,
    archived: Schema.Boolean,
  }),
  Schema.Struct({
    type: Schema.Literal("renameTask"),
    taskId: Schema.String,
    title: TrimmedNonEmptyString,
  }),
  Schema.Struct({
    type: Schema.Literal("stopTurn"),
    channelId: Schema.String,
    seq: Schema.Number,
  }),
  Schema.Struct({
    type: Schema.Literal("retryTurn"),
    channelId: Schema.String,
    seq: Schema.Number,
  }),
  Schema.Struct({
    type: Schema.Literal("toggleReaction"),
    channelId: Schema.String,
    seq: Schema.Number,
    word: TrimmedNonEmptyString,
  }),
  Schema.Struct({
    type: Schema.Literal("recallMessage"),
    channelId: Schema.String,
    seq: Schema.Number,
  }),
  Schema.Struct({
    type: Schema.Literal("deleteMessage"),
    channelId: Schema.String,
    seq: Schema.Number,
  }),
  Schema.Struct({
    type: Schema.Literal("answerCard"),
    channelId: Schema.String,
    seq: Schema.Number,
    answer: TrimmedNonEmptyString,
    /** Marks the pick as sent from an external channel, so its reply goes back there. */
    clientRef: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal("saveNotes"),
    assistantId: BotAssistantId,
    raw: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("setInboxState"),
    id: Schema.String,
    state: BotInboxState,
  }),
  Schema.Struct({
    type: Schema.Literal("feishuConnect"),
    service: BotFeishuService,
    appId: TrimmedNonEmptyString,
    appSecret: TrimmedNonEmptyString,
    assistantId: Schema.optionalKey(BotAssistantId),
  }),
  Schema.Struct({ type: Schema.Literal("feishuDisconnect") }),
  Schema.Struct({ type: Schema.Literal("feishuReconnect") }),
  Schema.Struct({
    type: Schema.Literal("feishuSetAssistant"),
    assistantId: BotAssistantId,
  }),
  Schema.Struct({
    type: Schema.Literal("feishuRegistrationBegin"),
    service: BotFeishuService,
    assistantId: Schema.optionalKey(BotAssistantId),
  }),
  Schema.Struct({ type: Schema.Literal("feishuRegistrationCancel") }),
]);
export type BotCommand = typeof BotCommand.Type;

export class BotError extends Schema.TaggedError<BotError>()("BotError", {
  message: Schema.String,
}) {}
