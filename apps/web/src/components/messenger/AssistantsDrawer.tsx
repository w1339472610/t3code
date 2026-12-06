import type {
  BotAssistant,
  BotBinding,
  BotChannel,
  RuntimeMode,
  ServerProvider,
} from "@t3tools/contracts";
import {
  ArrowLeftIcon,
  ExternalLinkIcon,
  PlusIcon,
  SaveIcon,
  TrashIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";

import { AssistantFace } from "./Faces";
import { FeishuBotPanel, feishuStatusSummary } from "./FeishuBotPanel";
import { useFlash } from "./messengerContext";
import { assistantOf, type MxSpace } from "./messengerModel";
import type { BotSpaceConnection } from "./useBotSpace";
import { useOpenThread } from "./useOpenThread";

const RUNTIME_MODES: ReadonlyArray<RuntimeMode> = [
  "approval-required",
  "auto-accept-edits",
  "auto",
  "full-access",
];
const RUNTIME_MODE_WORD: Record<RuntimeMode, string> = {
  "approval-required": "每一步都要你同意",
  "auto-accept-edits": "自动接受改动",
  auto: "自动执行",
  "full-access": "完全访问",
};
const FOLLOW_DEFAULT = "__default__";

function blankAssistant(): BotAssistant {
  return {
    id: `a-${Math.random().toString(36).slice(2, 8)}`,
    name: "",
    tagline: "",
    job: "",
    canDispatch: false,
    workspaceRoot: "",
    modelSelection: null,
    runtimeMode: "full-access",
  };
}

function AssistantEditor(props: {
  readonly botSpace: BotSpaceConnection;
  readonly assistant: BotAssistant | null;
  readonly assistants: ReadonlyArray<BotAssistant>;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly channels: ReadonlyArray<BotChannel>;
  readonly bindings: ReadonlyArray<BotBinding>;
  readonly onBack: () => void;
}) {
  const { assistant: base } = props;
  const isNew = base === null;
  const flash = useFlash();
  const openThread = useOpenThread();
  const [draft, setDraft] = useState<BotAssistant>(() => base ?? blankAssistant());
  const [notesRaw, setNotesRaw] = useState<string>(() =>
    base === null ? "" : (props.botSpace.snapshot?.notes?.[base.id] ?? ""),
  );
  const [saving, setSaving] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  const usable = props.providers.filter((provider) => provider.enabled && provider.installed);
  const selection = draft.modelSelection;
  const provider =
    selection === null
      ? undefined
      : usable.find((candidate) => candidate.instanceId === selection.instanceId);
  const modes = provider?.supportedRuntimeModes ?? RUNTIME_MODES;
  const name = draft.name.trim();
  const idOkay = /^[a-zA-Z0-9_-]{1,64}$/.test(draft.id);
  const canSave = name !== "" && idOkay && (isNew || draft.id === base.id);
  const ownBindings = props.bindings.filter((binding) => binding.assistantId === draft.id);

  const set = <Key extends keyof BotAssistant>(key: Key, value: BotAssistant[Key]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const save = async () => {
    setSaving(true);
    const failure = await props.botSpace.command({
      type: "saveAssistant",
      assistant: { ...draft, name },
    });
    setSaving(false);
    if (failure !== null) {
      flash(`保存失败：${failure}`);
      return;
    }
    flash("已保存助手设置");
    props.onBack();
  };

  const remove = async () => {
    if (base === null) return;
    const failure = await props.botSpace.command({ type: "deleteAssistant", id: base.id });
    if (failure !== null) {
      flash(`删除失败：${failure}`);
      return;
    }
    flash(`已删除「${base.name}」`);
    props.onBack();
  };

  return (
    <div className="mx-tasks-body" style={{ gap: 12, display: "flex", flexDirection: "column" }}>
      {base !== null && (
        <div className="mx-agent-hero">
          <AssistantFace
            assistant={{
              id: base.id,
              name: draft.name || base.name,
              tagline: draft.tagline,
              canDispatch: draft.canDispatch,
              ink: "",
              shape: "squircle",
            }}
            size={56}
          />
          <div className="mx-agent-hero-name">{draft.name || base.name}</div>
          {draft.tagline && <div className="mx-agent-hero-sub">{draft.tagline}</div>}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">名字</label>
        <input
          className="h-8 rounded-md border border-border bg-background px-2.5 text-sm"
          value={draft.name}
          placeholder="例如：调研员"
          onChange={(event) => set("name", event.target.value)}
        />
      </div>
      {isNew && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label className="text-xs text-muted-foreground">ID（字母、数字、-、_）</label>
          <input
            className="h-8 rounded-md border border-border bg-background px-2.5 font-mono text-xs"
            value={draft.id}
            onChange={(event) => set("id", event.target.value)}
          />
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">一句话简介</label>
        <input
          className="h-8 rounded-md border border-border bg-background px-2.5 text-sm"
          value={draft.tagline}
          placeholder="它会做什么"
          onChange={(event) => set("tagline", event.target.value)}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">职责说明（每轮注入）</label>
        <textarea
          className="min-h-24 rounded-md border border-border bg-background p-2.5 text-xs leading-relaxed"
          value={draft.job}
          onChange={(event) => set("job", event.target.value)}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">做法（每行一条，默认工作习惯）</label>
        <textarea
          className="min-h-16 rounded-md border border-border bg-background p-2.5 text-xs leading-relaxed"
          value={(draft.ways ?? []).join("\n")}
          placeholder="每行一条默认做法"
          onChange={(event) => {
            const lines = event.target.value
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean);
            set("ways", lines);
          }}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">
          规矩（每行一条，助手收到「以后…」会自动写入）
        </label>
        <textarea
          className="min-h-16 rounded-md border border-border bg-background p-2.5 text-xs leading-relaxed"
          value={(draft.rules ?? []).join("\n")}
          placeholder="每行一条长期规矩"
          onChange={(event) => {
            const lines = event.target.value
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean);
            set("rules", lines);
          }}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">开工前会问（可选）</label>
        <input
          className="h-8 rounded-md border border-border bg-background px-2.5 text-xs"
          value={draft.needs ?? ""}
          placeholder="例如：目标仓库路径和验收标准"
          onChange={(event) => set("needs", event.target.value)}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">模型提供方</label>
        <select
          className="h-8 rounded-md border border-border bg-background px-2 text-xs"
          value={selection?.instanceId ?? FOLLOW_DEFAULT}
          onChange={(event) => {
            const value = event.target.value;
            if (value === FOLLOW_DEFAULT) {
              set("modelSelection", null);
              return;
            }
            const nextProvider = usable.find((candidate) => candidate.instanceId === value);
            const defaultModel =
              nextProvider?.models.find((model) => model.isDefault)?.slug ??
              nextProvider?.models[0]?.slug ??
              "";
            if (defaultModel !== "") {
              set("modelSelection", { instanceId: value, model: defaultModel });
            }
          }}
        >
          <option value={FOLLOW_DEFAULT}>跟随默认可用模型</option>
          {usable.map((candidate) => (
            <option key={candidate.instanceId} value={candidate.instanceId}>
              {candidate.displayName ?? candidate.instanceId}
            </option>
          ))}
        </select>
      </div>
      {provider !== undefined && selection !== null && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label className="text-xs text-muted-foreground">模型</label>
          <select
            className="h-8 rounded-md border border-border bg-background px-2 text-xs"
            value={selection.model}
            onChange={(event) =>
              set("modelSelection", { instanceId: selection.instanceId, model: event.target.value })
            }
          >
            {provider.models.map((model) => (
              <option key={model.slug} value={model.slug}>
                {model.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">运行权限</label>
        <select
          className="h-8 rounded-md border border-border bg-background px-2 text-xs"
          value={draft.runtimeMode}
          onChange={(event) => set("runtimeMode", event.target.value as RuntimeMode)}
        >
          {modes.map((mode) => (
            <option key={mode} value={mode}>
              {RUNTIME_MODE_WORD[mode]}
            </option>
          ))}
        </select>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">工作目录（留空使用独立目录）</label>
        <input
          className="h-8 rounded-md border border-border bg-background px-2.5 font-mono text-xs"
          value={draft.workspaceRoot}
          placeholder="留空自动创建"
          onChange={(event) => set("workspaceRoot", event.target.value)}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs text-muted-foreground">
          最大并发任务数（超出自动排队，默认 2）
        </label>
        <input
          type="number"
          min={1}
          max={8}
          className="h-8 rounded-md border border-border bg-background px-2.5 text-xs"
          value={draft.maxConcurrency ?? 2}
          onChange={(event) => {
            const num = Number(event.target.value);
            if (Number.isFinite(num) && num >= 1) set("maxConcurrency", Math.floor(num));
          }}
        />
      </div>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={draft.canDispatch}
          onChange={(event) => set("canDispatch", event.target.checked)}
        />
        <span>允许向其他助手派活</span>
      </label>
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          className="mx-head-btn"
          data-on
          disabled={!canSave || saving}
          onClick={() => void save()}
        >
          <SaveIcon style={{ width: 13, height: 13 }} />
          {saving ? "保存中…" : "保存"}
        </button>
        {!isNew && base.builtin !== true && (
          <button type="button" className="mx-head-btn" onClick={() => void remove()}>
            <TrashIcon style={{ width: 13, height: 13 }} />
            删除
          </button>
        )}
      </div>
      {!isNew && (
        <FeishuBotPanel
          botSpace={props.botSpace}
          assistantId={base.id}
          assistants={props.assistants}
          feishu={props.botSpace.snapshot?.feishu}
        />
      )}
      {!isNew && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
          <div className="mx-section">跨会话笔记（Done / Lessons / Background）</div>
          <textarea
            className="min-h-32 rounded-md border border-border bg-background p-2.5 font-mono text-xs leading-relaxed"
            value={notesRaw}
            placeholder="# 笔记&#10;&#10;## Done&#10;&#10;## Lessons&#10;&#10;## Background"
            onChange={(event) => setNotesRaw(event.target.value)}
          />
          <div>
            <button
              type="button"
              className="mx-head-btn"
              disabled={savingNotes}
              onClick={async () => {
                setSavingNotes(true);
                const err = await props.botSpace.command({
                  type: "saveNotes",
                  assistantId: base.id,
                  raw: notesRaw,
                });
                setSavingNotes(false);
                if (err !== null) flash(`保存笔记失败：${err}`);
                else flash("已保存跨会话笔记");
              }}
            >
              <SaveIcon style={{ width: 13, height: 13 }} />
              {savingNotes ? "保存中…" : "保存笔记"}
            </button>
          </div>
        </div>
      )}
      {ownBindings.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
          <div className="mx-section">频道会话</div>
          {ownBindings.map((binding) => {
            const channel = props.channels.find((candidate) => candidate.id === binding.channelId);
            return (
              <button
                key={`${binding.channelId}:${binding.threadId}`}
                type="button"
                className="mx-task-row"
                onClick={() => openThread(binding.threadId)}
              >
                <span className="mx-task-row-main">
                  <span className="mx-task-row-top">
                    <span>{channel?.name ?? binding.channelId}</span>
                    <ExternalLinkIcon style={{ width: 12, height: 12 }} />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Right drawer for listing and editing space assistants (model, workspace, permissions). */
export function AssistantsDrawer(props: {
  readonly space: MxSpace;
  readonly botSpace: BotSpaceConnection;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly activeAssistantId?: string | undefined;
  /** The address asks for the blank assistant form, whichever view the drawer was on. */
  readonly createAssistant?: boolean | undefined;
  /** Leaves that form, which drops the request from the address. */
  readonly onLeaveCreate: () => void;
  readonly onClose: () => void;
}) {
  const snapshot = props.botSpace.snapshot;
  const [editing, setEditing] = useState<string | "new" | null>(props.activeAssistantId ?? null);
  const shown = props.createAssistant === true ? "new" : editing;
  const assistants = snapshot?.assistants ?? [];
  const selected =
    shown === null || shown === "new"
      ? null
      : (assistants.find((assistant) => assistant.id === shown) ?? null);
  const leaveEditor = () => {
    setEditing(null);
    if (props.createAssistant === true) props.onLeaveCreate();
  };

  return (
    <aside className="mx-drawer" data-kind="tasks" aria-label="助手设置">
      <div className="mx-drawer-head">
        {shown !== null && (
          <button
            type="button"
            className="mx-icon-btn"
            aria-label="全部助手"
            data-tip="全部助手"
            onClick={leaveEditor}
          >
            <ArrowLeftIcon />
          </button>
        )}
        <span
          style={{
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {shown === "new" ? "新建助手" : selected !== null ? selected.name : "助手设置"}
        </span>
        {shown === null && snapshot !== null && (
          <button type="button" className="mx-head-btn" onClick={() => setEditing("new")}>
            <PlusIcon style={{ width: 13, height: 13 }} />
            新建
          </button>
        )}
        <button
          type="button"
          className="mx-icon-btn"
          aria-label="关闭面板"
          data-tip="关闭面板"
          onClick={props.onClose}
        >
          <XIcon />
        </button>
      </div>
      {snapshot === null ? (
        <div className="mx-tasks-body">
          <div className="mx-section">演示模式下不能修改助手</div>
        </div>
      ) : shown !== null ? (
        <AssistantEditor
          key={shown}
          botSpace={props.botSpace}
          assistant={selected}
          assistants={assistants}
          providers={props.providers}
          channels={snapshot.channels}
          bindings={snapshot.bindings}
          onBack={leaveEditor}
        />
      ) : (
        <div className="mx-tasks-body">
          <div className="mx-section">助手 {assistants.length}</div>
          {assistants.map((assistant) => (
            <button
              type="button"
              key={assistant.id}
              className="mx-task-row"
              onClick={() => setEditing(assistant.id)}
            >
              <AssistantFace assistant={assistantOf(props.space, assistant.id)} size={28} />
              <span className="mx-task-row-main">
                <span className="mx-task-row-top">
                  <span>{assistant.name}</span>
                  <time>{assistant.canDispatch ? "可派活" : "执行"}</time>
                </span>
                <span className="mx-task-row-sub">
                  <span>
                    {assistant.modelSelection === null
                      ? "默认模型"
                      : `${assistant.modelSelection.instanceId} / ${assistant.modelSelection.model}`}
                    {snapshot.feishu?.configured && snapshot.feishu.assistantId === assistant.id
                      ? ` · 飞书（${feishuStatusSummary(snapshot.feishu)}）`
                      : ""}
                  </span>
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
