import { describe, expect, it } from "vite-plus/test";

import { ME, spaceTasks, threadReplies, type MxSpace, type MxTask } from "./messengerModel";

describe("spaceTasks", () => {
  it("roots a task at its dispatch card, not at the report echoed to the main flow", () => {
    const task: MxTask = {
      id: "t-1",
      title: "查一下",
      brief: "检查状态",
      requesterId: "lead",
      doerId: "dev",
      roomId: "dm-lead",
      status: "failed",
      startedAt: 0,
      recordSeq: 2,
    };
    // As the server records a finished task: the card its topic hangs under, the delivery inside
    // the topic, and a summary of it posted at the bottom of the main flow.
    const space: MxSpace = {
      assistants: [],
      rooms: [
        { id: "dm-lead", kind: "dm", title: "主管", members: [ME, "lead"], lastAt: 0, unread: 0 },
      ],
      messages: [
        { seq: 1, roomId: "dm-lead", by: ME, at: 0, text: "帮忙查一下", kind: "text" },
        {
          seq: 2,
          roomId: "dm-lead",
          by: "lead",
          at: 0,
          text: "交给开发助手",
          kind: "dispatch",
          replyTo: 1,
          task,
        },
        {
          seq: 3,
          roomId: "dm-lead",
          by: "dev",
          at: 0,
          text: "查完了，一切正常。",
          kind: "answer",
          thread: 2,
          replyTo: 2,
          task,
        },
        {
          seq: 4,
          roomId: "dm-lead",
          by: "lead",
          at: 0,
          text: "查完了，一切正常。",
          kind: "report",
          replyTo: 1,
          task,
        },
      ],
      now: 0,
    };

    const entries = spaceTasks(space);

    expect(entries.map(({ recordSeq }) => recordSeq)).toEqual([2]);
    expect(threadReplies(space, entries[0]?.recordSeq ?? 0, task.roomId)).toEqual([
      expect.objectContaining({ seq: 3 }),
    ]);
  });
});
