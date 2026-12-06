import type { BotSnapshot } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { adaptBotSnapshot } from "./adaptBotSnapshot";
import { ME } from "./messengerModel";

describe("adaptBotSnapshot", () => {
  it("maps channels, DMs, unread counts, live progress, and task results", () => {
    const snapshot: BotSnapshot = {
      seq: 3,
      assistants: [
        {
          id: "lead",
          name: "主管",
          tagline: "接需求、派活",
          job: "主管职责",
          canDispatch: true,
          workspaceRoot: "/tmp/lead",
          modelSelection: null,
          runtimeMode: "full-access",
          builtin: true,
        },
        {
          id: "dev",
          name: "开发助手",
          tagline: "写代码",
          job: "开发职责",
          canDispatch: false,
          workspaceRoot: "/tmp/dev",
          modelSelection: null,
          runtimeMode: "full-access",
          builtin: true,
        },
      ],
      channels: [
        {
          id: "general",
          name: "大厅",
          kind: "channel",
          readSeq: 1,
          createdAt: "2026-12-05T03:00:00.000Z",
        },
        {
          id: "dm-lead",
          name: "主管",
          kind: "dm",
          assistantId: "lead",
          readSeq: 0,
          createdAt: "2026-12-05T03:00:00.000Z",
        },
      ],
      messages: [
        {
          seq: 1,
          channelId: "general",
          by: "user",
          text: "@主管 帮忙查一下",
          mentions: ["lead"],
          createdAt: "2026-12-05T03:01:00.000Z",
        },
        {
          seq: 2,
          channelId: "general",
          by: "lead",
          text: "交给开发助手",
          replyTo: 1,
          mentions: ["dev"],
          card: {
            kind: "task",
            state: "working",
            notes: [],
            taskId: "t-1",
            title: "查一下",
          },
          createdAt: "2026-12-05T03:01:05.000Z",
        },
        {
          seq: 3,
          channelId: "general",
          by: "dev",
          text: "查完了，一切正常。",
          thread: 2,
          replyTo: 2,
          mentions: [],
          card: {
            kind: "task-result",
            state: "done",
            notes: [],
            tookMs: 4200,
            trail: [{ k: "read", target: "README.md" }],
            taskId: "t-1",
            title: "查一下",
          },
          createdAt: "2026-12-05T03:01:10.000Z",
        },
        {
          seq: 4,
          channelId: "general",
          by: "lead",
          text: "查完了，一切正常。",
          replyTo: 1,
          mentions: [],
          card: {
            kind: "task-report",
            state: "done",
            notes: [],
            wrapReason: "查一下",
            taskId: "t-1",
            title: "查一下",
          },
          createdAt: "2026-12-05T03:01:10.000Z",
        },
      ],
      tasks: [
        {
          id: "t-1",
          title: "查一下",
          brief: "检查状态",
          requesterId: "lead",
          doerId: "dev",
          channelId: "general",
          requestSeq: 1,
          recordSeq: 2,
          threadId: "bot:task:1",
          projectId: "proj:1",
          status: "done",
          result: "查完了，一切正常。",
          createdAt: "2026-12-05T03:01:05.000Z",
          endedAt: "2026-12-05T03:01:10.000Z",
        },
      ],
      inbox: [],
      bindings: [],
    };

    const space = adaptBotSnapshot(snapshot, Date.parse("2026-12-05T03:02:00.000Z"));
    expect(space.rooms).toHaveLength(2);
    expect(space.rooms[0]).toMatchObject({
      id: "general",
      kind: "channel",
      unread: 3,
      unreadWrapAsk: true,
    });
    expect(space.rooms[1]).toMatchObject({
      id: "dm-lead",
      kind: "dm",
      assistantId: "lead",
      members: [ME, "lead"],
    });
    expect(space.messages[0]?.by).toBe(ME);
    expect(space.messages[1]?.kind).toBe("dispatch");
    expect(space.messages[1]?.wrapAsk).toBeUndefined();
    expect(space.messages[1]?.task?.recordSeq).toBe(2);
    expect(space.messages[1]?.task?.threadId).toBe("bot:task:1");
    expect(space.messages[2]).toMatchObject({
      kind: "answer",
      thread: 2,
      tookMs: 4200,
      trail: [{ k: "read", target: "README.md" }],
    });
    expect(space.messages[2]?.wrapAsk).toBeUndefined();
    expect(space.messages[3]).toMatchObject({
      kind: "report",
      replyTo: 1,
      wrapAsk: "查一下",
      task: { id: "t-1", recordSeq: 2 },
    });

    // Reading the report clears the room's badge, not the question it asks.
    const read = adaptBotSnapshot(
      {
        ...snapshot,
        channels: snapshot.channels.map((channel) =>
          channel.id === "general" ? { ...channel, readSeq: 4 } : channel,
        ),
      },
      Date.parse("2026-12-05T03:02:00.000Z"),
    );
    expect(read.rooms[0]).toMatchObject({ id: "general", unread: 0 });
    expect(read.rooms[0]).not.toHaveProperty("unreadWrapAsk");
    expect(read.messages[3]?.wrapAsk).toBe("查一下");
  });

  it("projects channel memberIds into room.members and ignores unknown assistant ids", () => {
    const snapshot: BotSnapshot = {
      seq: 1,
      assistants: [
        {
          id: "lead",
          name: "主管",
          tagline: "派活",
          job: "",
          canDispatch: true,
          workspaceRoot: "",
          modelSelection: null,
          runtimeMode: "full-access",
          builtin: true,
        },
        {
          id: "dev",
          name: "开发助手",
          tagline: "写代码",
          job: "",
          canDispatch: false,
          workspaceRoot: "",
          modelSelection: null,
          runtimeMode: "full-access",
          builtin: true,
        },
      ],
      channels: [
        {
          id: "general",
          name: "大厅",
          kind: "channel",
          createdAt: "2026-12-05T03:00:00.000Z",
        },
        {
          id: "c-custom",
          name: "专项",
          kind: "channel",
          memberIds: ["lead", "deleted-id"],
          avatar: { kind: "emoji", emoji: "🚀", ink: "#9a74f7" },
          createdAt: "2026-12-05T03:00:00.000Z",
        },
      ],
      messages: [],
      tasks: [],
      inbox: [],
      bindings: [],
    };

    const space = adaptBotSnapshot(snapshot, Date.parse("2026-12-05T03:02:00.000Z"));
    expect(space.rooms[0]?.members).toEqual([ME, "lead", "dev"]);
    expect(space.rooms[0]?.avatar).toBeUndefined();
    expect(space.rooms[1]?.members).toEqual([ME, "lead"]);
    expect(space.rooms[1]?.avatar).toEqual({ kind: "emoji", emoji: "🚀", ink: "#9a74f7" });
  });
});
