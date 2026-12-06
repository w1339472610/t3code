import type {
  BotAssistant,
  BotBinding,
  BotChannel,
  RuntimeMode,
  ServerProvider,
} from "@t3tools/contracts";
import {
  ArrowLeftRightIcon,
  BrainIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CpuIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FolderCogIcon,
  PencilIcon,
  PlusIcon,
  SaveIcon,
  SettingsIcon,
  ShieldIcon,
  TrashIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import { useState } from "react";

import {
  type AssistantSubpage,
  JobSubpage,
  MemorySubpage,
  ProfileSubpage,
  RulesSubpage,
  WorkspaceDispatchSubpage,
} from "./AssistantSubpages";
import { AssistantFace, BotFace } from "./Faces";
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
  "approval-required": "每步需确认",
  "auto-accept-edits": "自动接受改动",
  auto: "自动执行",
  "full-access": "完全访问",
};
const FOLLOW_DEFAULT = "__default__";

type RootTab = "detail" | "connect" | "sessions";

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

function dispatchSummary(draft: BotAssistant): string {
  const conc = draft.maxConcurrency ?? 2;
  if (!draft.canDispatch) return `并发 ${conc}`;
  const allow = draft.allowCall ?? [];
  const scope = allow.length > 0 ? `可派 ${allow.length} 位` : "可派全部";
  return `${scope} · 并发 ${conc}`;
}

function AssistantEditor(props: {
  readonly space: MxSpace;
  readonly botSpace: BotSpaceConnection;
  readonly assistant: BotAssistant | null;
  readonly assistants: ReadonlyArray<BotAssistant>;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly channels: ReadonlyArray<BotChannel>;
  readonly bindings: ReadonlyArray<BotBinding>;
  readonly onShowList: () => void;
  readonly onClose: () => void;
}) {
  const { assistant: base } = props;
  const isNew = base === null;
  const flash = useFlash();
  const openThread = useOpenThread();
  const [draft, setDraft] = useState<BotAssistant>(() => base ?? blankAssistant());
  const [notesRaw, setNotesRaw] = useState<string>(() =>
    base === null ? "" : (props.botSpace.snapshot?.notes?.[base.id] ?? ""),
  );
  const [tab, setTab] = useState<RootTab>("detail");
  const [subpage, setSubpage] = useState<AssistantSubpage | null>(() => (isNew ? "profile" : null));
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
  const rulesCount = (draft.ways?.length ?? 0) + (draft.rules?.length ?? 0);

  const set = <Key extends keyof BotAssistant>(key: Key, value: BotAssistant[Key]) =>
    setDraft((current) => {
      if (value === undefined) {
        const next = { ...current };
        delete next[key];
        return next;
      }
      return { ...current, [key]: value };
    });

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
    if (isNew) props.onShowList();
  };

  const remove = async () => {
    if (base === null) return;
    const failure = await props.botSpace.command({ type: "deleteAssistant", id: base.id });
    if (failure !== null) {
      flash(`删除失败：${failure}`);
      return;
    }
    flash(`已删除「${base.name}」`);
    props.onShowList();
  };

  const saveNotes = async () => {
    if (base === null) return;
    setSavingNotes(true);
    const err = await props.botSpace.command({
      type: "saveNotes",
      assistantId: base.id,
      raw: notesRaw,
    });
    setSavingNotes(false);
    if (err !== null) flash(`保存笔记失败：${err}`);
    else flash("已保存跨会话笔记");
  };

  return (
    <>
      <div className="mx-botset-top">
        {subpage !== null && (
          <button type="button" className="mx-botset-back" onClick={() => setSubpage(null)}>
            <ChevronLeftIcon style={{ width: 14, height: 14 }} />
            <span>详情</span>
          </button>
        )}
        <div className="mx-botset-circles">
          <button
            type="button"
            className="mx-botset-circle"
            aria-label="全部助手"
            data-tip="切换助手"
            onClick={props.onShowList}
          >
            <ArrowLeftRightIcon />
          </button>
          <button
            type="button"
            className="mx-botset-circle"
            data-on={subpage === "profile"}
            aria-label="外观与身份"
            data-tip="外观与身份"
            onClick={() => setSubpage(subpage === "profile" ? null : "profile")}
          >
            <SettingsIcon />
          </button>
          <button
            type="button"
            className="mx-botset-circle"
            aria-label="关闭面板"
            data-tip="关闭"
            onClick={props.onClose}
          >
            <XIcon />
          </button>
        </div>
      </div>

      <div className="mx-botset-scroll">
        {subpage === null ? (
          <>
            <div className="mx-botset-hero">
              <button
                type="button"
                className="mx-botset-avbtn"
                aria-label="更换头像与名称"
                onClick={() => setSubpage("profile")}
              >
                <BotFace
                  seed={draft.id}
                  ink={draft.avatarInk}
                  shape={draft.avatarShape}
                  eyes={draft.avatarEyes}
                  emoji={draft.avatarEmoji}
                  image={draft.avatarImage}
                  size={58}
                />
                <span className="mx-botset-avdot">
                  <PencilIcon />
                </span>
              </button>
              <div className="mx-botset-name">{draft.name || "未命名助手"}</div>
              <div className="mx-botset-tag">{draft.tagline || "点击头像编辑简介"}</div>
            </div>

            <div className="mx-botset-pills">
              <button
                type="button"
                className="mx-botset-pill"
                data-on={tab === "detail"}
                onClick={() => setTab("detail")}
              >
                详情
              </button>
              {!isNew && (
                <button
                  type="button"
                  className="mx-botset-pill"
                  data-on={tab === "connect"}
                  onClick={() => setTab("connect")}
                >
                  接入
                </button>
              )}
              {!isNew && (
                <button
                  type="button"
                  className="mx-botset-pill"
                  data-on={tab === "sessions"}
                  onClick={() => setTab("sessions")}
                >
                  会话
                </button>
              )}
            </div>

            {tab === "detail" && (
              <div className="mx-botset-rows">
                <div className="mx-botset-row mx-botset-row-static">
                  <CpuIcon className="mx-botset-ic" />
                  <span className="mx-botset-lbl">模型提供方</span>
                  <select
                    className="mx-botset-sel"
                    value={selection?.instanceId ?? FOLLOW_DEFAULT}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value === FOLLOW_DEFAULT) {
                        set("modelSelection", null);
                        return;
                      }
                      const nextProvider = usable.find(
                        (candidate) => candidate.instanceId === value,
                      );
                      const defaultModel =
                        nextProvider?.models.find((model) => model.isDefault)?.slug ??
                        nextProvider?.models[0]?.slug ??
                        "";
                      if (defaultModel !== "") {
                        set("modelSelection", { instanceId: value, model: defaultModel });
                      }
                    }}
                  >
                    <option value={FOLLOW_DEFAULT}>跟随默认</option>
                    {usable.map((candidate) => (
                      <option key={candidate.instanceId} value={candidate.instanceId}>
                        {candidate.displayName ?? candidate.instanceId}
                      </option>
                    ))}
                  </select>
                </div>

                {provider !== undefined && selection !== null && (
                  <div className="mx-botset-row mx-botset-row-static">
                    <CpuIcon className="mx-botset-ic" style={{ opacity: 0.45 }} />
                    <span className="mx-botset-lbl">模型</span>
                    <select
                      className="mx-botset-sel"
                      value={selection.model}
                      onChange={(event) =>
                        set("modelSelection", {
                          instanceId: selection.instanceId,
                          model: event.target.value,
                        })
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

                <div className="mx-botset-row mx-botset-row-static">
                  <ShieldIcon className="mx-botset-ic" />
                  <span className="mx-botset-lbl">运行权限</span>
                  <select
                    className="mx-botset-sel"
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

                <div className="mx-botset-sep" />

                <button type="button" className="mx-botset-row" onClick={() => setSubpage("job")}>
                  <FileTextIcon className="mx-botset-ic" />
                  <span className="mx-botset-lbl">职责说明</span>
                  <span className="mx-botset-val">
                    {draft.job.trim() !== "" ? `${draft.job.trim().length} 字` : "未填写"}
                  </span>
                  <ChevronRightIcon className="mx-botset-chev" />
                </button>

                <button type="button" className="mx-botset-row" onClick={() => setSubpage("rules")}>
                  <ZapIcon className="mx-botset-ic" />
                  <span className="mx-botset-lbl">做法与规矩</span>
                  <span className="mx-botset-val">
                    {rulesCount > 0 ? `${rulesCount} 条` : "还没有"}
                  </span>
                  <ChevronRightIcon className="mx-botset-chev" />
                </button>

                {!isNew && (
                  <button
                    type="button"
                    className="mx-botset-row"
                    onClick={() => setSubpage("memory")}
                  >
                    <BrainIcon className="mx-botset-ic" />
                    <span className="mx-botset-lbl">它记住了什么</span>
                    <span className="mx-botset-val">
                      {notesRaw.trim() !== "" ? "已记录" : "还没有"}
                    </span>
                    <ChevronRightIcon className="mx-botset-chev" />
                  </button>
                )}

                <button
                  type="button"
                  className="mx-botset-row"
                  onClick={() => setSubpage("workspace")}
                >
                  <FolderCogIcon className="mx-botset-ic" />
                  <span className="mx-botset-lbl">工作目录与调度</span>
                  <span className="mx-botset-val">{dispatchSummary(draft)}</span>
                  <ChevronRightIcon className="mx-botset-chev" />
                </button>
              </div>
            )}

            {tab === "connect" && !isNew && (
              <FeishuBotPanel
                botSpace={props.botSpace}
                assistantId={base.id}
                assistants={props.assistants}
                feishu={props.botSpace.snapshot?.feishu}
              />
            )}

            {tab === "sessions" && !isNew && (
              <div className="mx-botset-rows" style={{ gap: 4 }}>
                {ownBindings.length === 0 ? (
                  <div className="px-2 py-3 text-xs text-muted-foreground">
                    暂无已关联的频道会话
                  </div>
                ) : (
                  ownBindings.map((binding) => {
                    const channel = props.channels.find(
                      (candidate) => candidate.id === binding.channelId,
                    );
                    return (
                      <button
                        key={`${binding.channelId}:${binding.threadId}`}
                        type="button"
                        className="mx-botset-row"
                        onClick={() => openThread(binding.threadId)}
                      >
                        <span className="mx-botset-lbl">{channel?.name ?? binding.channelId}</span>
                        <ExternalLinkIcon className="mx-botset-chev" />
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </>
        ) : subpage === "profile" ? (
          <ProfileSubpage draft={draft} isNew={isNew} set={set} onError={flash} />
        ) : subpage === "job" ? (
          <JobSubpage draft={draft} set={set} />
        ) : subpage === "rules" ? (
          <RulesSubpage draft={draft} set={set} />
        ) : subpage === "memory" ? (
          <MemorySubpage
            notesRaw={notesRaw}
            savingNotes={savingNotes}
            onChange={setNotesRaw}
            onSaveNotes={() => void saveNotes()}
          />
        ) : (
          <WorkspaceDispatchSubpage
            draft={draft}
            assistants={props.assistants}
            space={props.space}
            set={set}
          />
        )}
      </div>

      <div className="mx-botset-foot">
        <div>
          {!isNew && base.builtin !== true && (
            <button type="button" className="mx-head-btn" onClick={() => void remove()}>
              <TrashIcon style={{ width: 13, height: 13 }} />
              删除
            </button>
          )}
        </div>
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
      </div>
    </>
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
  /** Leave the create address so closing the form does not re-open it. */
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
      {snapshot === null ? (
        <>
          <div className="mx-drawer-head">
            <span style={{ flex: 1 }}>助手设置</span>
            <button
              type="button"
              className="mx-icon-btn"
              aria-label="关闭面板"
              onClick={props.onClose}
            >
              <XIcon />
            </button>
          </div>
          <div className="mx-tasks-body">
            <div className="mx-section">演示模式下不能修改助手</div>
          </div>
        </>
      ) : shown !== null ? (
        <AssistantEditor
          key={shown}
          space={props.space}
          botSpace={props.botSpace}
          assistant={selected}
          assistants={assistants}
          providers={props.providers}
          channels={snapshot.channels}
          bindings={snapshot.bindings}
          onShowList={leaveEditor}
          onClose={props.onClose}
        />
      ) : (
        <>
          <div className="mx-botset-top">
            <span style={{ fontSize: 14, fontWeight: 600 }}>助手 {assistants.length}</span>
            <div className="mx-botset-circles">
              <button type="button" className="mx-head-btn" onClick={() => setEditing("new")}>
                <PlusIcon style={{ width: 13, height: 13 }} />
                新建
              </button>
              <button
                type="button"
                className="mx-botset-circle"
                aria-label="关闭面板"
                onClick={props.onClose}
              >
                <XIcon />
              </button>
            </div>
          </div>
          <div className="mx-tasks-body">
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
        </>
      )}
    </aside>
  );
}
