import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import { ImagePlusIcon, PlusIcon, SmileIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import type { ChatComposerHandle } from "~/components/chat/ChatComposer";
import { ComposerSurface } from "~/components/chat/ComposerSurface";
import { PierreEntryIcon } from "~/components/chat/PierreEntryIcon";
import {
  StageBackdropButtonArt,
  useSidebarStageBackdropVariant,
} from "~/components/SidebarStageBackdrop";
import { useComposerHandleContext } from "~/composerHandleContext";
import { useEnvironmentIdentificationMode } from "~/hooks/useSettings";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useTheme } from "~/hooks/useTheme";
import { cn } from "~/lib/utils";

import { MentionPicker } from "./MentionPicker";
import { useFlash } from "./messengerContext";
import {
  assistantOf,
  oneLine,
  speakerName,
  spaceTasks,
  type MxActions,
  type MxMessage,
  type MxPicture,
  type MxRoom,
  type MxSession,
  type MxSpace,
} from "./messengerModel";
import {
  assistantMentions,
  insertMention,
  matchMentions,
  mentionAt,
  mentionKinds,
  mentionSections,
  sessionMentions,
  topicMentions,
  type Mention,
  type MentionItem,
  type MentionScope,
} from "./mentions";

/** Keys that move the caret away from the `@` someone was typing. */
const CARET_KEYS = new Set(["Home", "End"]);
const FILE_REF_INSERT_PATTERN = /^@文件\[([^\]\n]+)\]\s*$/;

function fileRefName(filePath: string): string {
  const normalized = filePath.replace(/[/\\]+$/, "");
  const parts = normalized.split(/[/\\]/);
  return parts.at(-1) || filePath;
}

/** What the arrows start from: the top match once something is typed, else the first row of a tab. */
const restHighlight = (next: Mention | null, scope: MentionScope): number =>
  next !== null && (next.query !== "" || scope !== "all") ? 0 : -1;

export function MessengerComposer(props: {
  readonly space: MxSpace;
  readonly room: MxRoom;
  readonly actions: MxActions;
  readonly userName: string;
  /** The T3 sessions someone can `@`, for an assistant to read. */
  readonly sessions: ReadonlyArray<MxSession>;
  /** The message being answered, shown as a strip over the input. */
  readonly replyTo?: MxMessage | null;
  readonly onCancelReply?: () => void;
  /** Writes into a topic. */
  readonly thread?: number;
  /** Put in front of every message: the assistant a topic is with. */
  readonly prefix?: string;
}) {
  const { space, room, actions } = props;
  const flash = useFlash();
  const pickerId = useId();
  const { resolvedTheme } = useTheme();
  const stageBackdropVariant = useSidebarStageBackdropVariant(useEnvironmentIdentificationMode());
  const [text, setText] = useState(props.prefix ?? "");
  const [mention, setMention] = useState<Mention | null>(null);
  const [scope, setScope] = useState<MentionScope>("all");
  const [picked, setPicked] = useState(-1);
  const [pictures, setPictures] = useState<MxPicture[]>([]);
  const [fileRefs, setFileRefs] = useState<ReadonlyArray<{ path: string; name: string }>>([]);
  const field = useRef<HTMLTextAreaElement>(null);
  const composerHandleRef = useComposerHandleContext();
  // A private chat goes to one assistant; naming another there would reroute the message.
  const items: ReadonlyArray<MentionItem> = [
    ...(room.kind === "channel" || props.thread !== undefined
      ? assistantMentions(space.assistants)
      : []),
    ...sessionMentions(props.sessions),
    ...topicMentions(spaceTasks(space)),
  ];
  const scopes: ReadonlyArray<MentionScope> = ["all", ...mentionKinds(items)];
  const activeScope = scopes.includes(scope) ? scope : "all";
  const open = mention !== null && items.length > 0;
  const sections = open ? mentionSections(matchMentions(items, mention.query), activeScope) : [];
  const rows = sections.flatMap((section) => section.items);

  /** Reads the `@` at the caret; a new one starts over from the 全部 tab. */
  const readMention = (value: string, caret: number) => {
    const next = mentionAt(value, caret);
    const fresh = next === null || next.from !== mention?.from;
    setText(value);
    setMention(next);
    const nextScope = fresh ? "all" : activeScope;
    setScope(nextScope);
    setPicked(restHighlight(next, nextScope));
  };

  /** Grows the field with its text, up to a point. */
  const fit = (element: HTMLTextAreaElement) => {
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  };

  const insertTextAtEndStable = useStableCallback(
    (insertion: string, options?: { ensureLeadingBoundary?: boolean }) => {
      if (insertion.length === 0) return false;
      const fileMatch = FILE_REF_INSERT_PATTERN.exec(insertion.trim());
      if (fileMatch?.[1]) {
        const path = fileMatch[1].trim();
        if (path.length === 0) return false;
        setFileRefs((current) =>
          current.some((entry) => entry.path === path)
            ? current
            : [...current, { path, name: fileRefName(path) }],
        );
        requestAnimationFrame(() => {
          field.current?.focus();
        });
        return true;
      }
      const needsSpace =
        options?.ensureLeadingBoundary === true &&
        text.length > 0 &&
        !/\s$/.test(text) &&
        !/^\s/.test(insertion);
      const nextValue = `${text}${needsSpace ? " " : ""}${insertion}`;
      setMention(null);
      setText(nextValue);
      requestAnimationFrame(() => {
        const el = field.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(nextValue.length, nextValue.length);
        fit(el);
      });
      return true;
    },
  );

  const focusAtEndStable = useStableCallback(() => {
    const el = field.current;
    if (!el) return;
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  });

  const focusAtStable = useStableCallback((cursor: number) => {
    const el = field.current;
    if (!el) return;
    el.focus();
    const clamped = Math.max(0, Math.min(cursor, el.value.length));
    el.setSelectionRange(clamped, clamped);
  });

  const getAttachmentTargetKeyStable = useStableCallback(
    () => `bot:${room.id}:${props.thread ?? "main"}`,
  );

  const readSnapshotStable = useStableCallback(() => {
    const cursor = field.current?.selectionStart ?? text.length;
    return { value: text, cursor, expandedCursor: cursor, contextIds: [] };
  });

  const getSendContextStable = useStableCallback(() => ({
    answeringPendingUserInput: false,
    prompt: text,
    images: [],
    files: [],
    terminalContexts: [],
    previewAnnotations: [],
    reviewComments: [],
    threadContexts: [],
    environmentContexts: [],
    selectedPromptEffort: null,
    selectedModelSelection: { instanceId: ProviderInstanceId.make(""), model: "" },
    multipleModelSelections: null,
    providerAvailable: false,
    selectedProvider: ProviderDriverKind.make("codex"),
    selectedModel: "",
    selectedProviderModels: [],
    shownPendingApprovalIds: [],
  }));

  const [composerHandle] = useState<ChatComposerHandle>(() => ({
    focusAtEnd: focusAtEndStable,
    focusAt: focusAtStable,
    addDroppedFiles: () => {},
    attachFilesToThread: () => null,
    getAttachmentTargetKey: getAttachmentTargetKeyStable,
    attachmentLimitFor: () => null,
    addDroppedFolders: () => {},
    hasPendingAttachments: () => false,
    insertTextAtEnd: insertTextAtEndStable,
    pasteTextAtEnd: () => false,
    citeAssistantText: () => false,
    replyToResponse: () => false,
    openModelPicker: () => {},
    stepReasoningEffort: () => {},
    toggleModelPicker: () => {},
    openControl: () => {},
    isModelPickerOpen: () => false,
    isCaretAtStart: () => (field.current?.selectionStart ?? 0) === 0,
    compactContext: () => {},
    readSnapshot: readSnapshotStable,
    resetCursorState: () => {},
    addTerminalContext: (selection) => {
      insertTextAtEndStable(
        `@${selection.terminalLabel}:${selection.lineStart}-${selection.lineEnd} `,
        { ensureLeadingBoundary: true },
      );
    },
    getSendContext: getSendContextStable,
    validateProviderInput: () => false,
    setMultipleModelSelections: () => {},
  }));

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers this Bot composer with ComposerHandleContext so right-panel "Add to chat" inserts into it
  useEffect(() => {
    if (!composerHandleRef) return;
    if (props.thread === undefined || composerHandleRef.current === null) {
      composerHandleRef.current = composerHandle;
    }
    return () => {
      if (composerHandleRef.current === composerHandle) {
        composerHandleRef.current = null;
      }
    };
  }, [composerHandle, composerHandleRef, props.thread]);

  const choose = (index: number) => {
    const item = rows[index];
    if (mention === null || item === undefined) return;
    const next = insertMention(text, mention, item, field.current?.selectionStart ?? text.length);
    setMention(null);
    setText(next.text);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(next.caret, next.caret);
      if (field.current) fit(field.current);
    });
  };

  const changeScope = (next: MentionScope) => {
    setScope(next);
    setPicked(0);
  };

  const send = () => {
    const trimmed = text.trim();
    if (trimmed === "" && pictures.length === 0 && fileRefs.length === 0) return;
    const refsPrefix = fileRefs.map((ref) => `@文件[${ref.path}]`).join(" ");
    const body =
      refsPrefix.length === 0
        ? trimmed
        : trimmed.length === 0
          ? refsPrefix
          : `${refsPrefix} ${trimmed}`;
    setMention(null);
    setText(props.prefix ?? "");
    setPictures([]);
    setFileRefs([]);
    actions.send(room.id, body, props.thread, pictures.length > 0 ? pictures : undefined);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (open) {
      if (rows.length > 0) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setPicked((index) => (index < 0 ? 0 : (index + 1) % rows.length));
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          setPicked((index) =>
            index < 0 ? rows.length - 1 : (index - 1 + rows.length) % rows.length,
          );
          return;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          event.preventDefault();
          choose(Math.min(Math.max(picked, 0), rows.length - 1));
          return;
        }
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMention(null);
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const step = event.key === "ArrowRight" ? 1 : scopes.length - 1;
        if (mention?.query === "" && scopes.length > 1) {
          event.preventDefault();
          changeScope(scopes[(scopes.indexOf(activeScope) + step) % scopes.length] ?? "all");
          return;
        }
        setMention(null);
        return;
      }
      if (CARET_KEYS.has(event.key)) setMention(null);
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  };

  const placeholder =
    room.kind === "channel" ? `发消息到 ${room.title}，@ 助手让它接活` : `发消息到 ${room.title}`;

  return (
    <div className="mx-composer-tray">
      {open && mention !== null && (
        <MentionPicker
          id={pickerId}
          sections={sections}
          scopes={scopes}
          scope={activeScope}
          picked={picked}
          assistantOf={(id) => assistantOf(space, id)}
          onScope={changeScope}
          onPick={choose}
          onHover={setPicked}
        />
      )}
      {props.replyTo !== undefined && props.replyTo !== null && (
        <div className="mx-replying">
          <div className="mx-quote">
            <b>{speakerName(space, props.replyTo.by, props.userName)}</b>
            <span>{oneLine(props.replyTo.text) || props.replyTo.task?.title || "[图片]"}</span>
          </div>
          <button type="button" aria-label="取消回复" onClick={props.onCancelReply}>
            <XIcon />
          </button>
        </div>
      )}
      <ComposerSurface.Shell className="max-w-none">
        <ComposerSurface.Host>
          <div className="mx-composer">
            {fileRefs.length > 0 && (
              <div className="mx-pending-refs" aria-label="已引用文件">
                {fileRefs.map((ref) => (
                  <span
                    key={ref.path}
                    className="mx-file-ref group"
                    data-tip={ref.path}
                    data-tip-pos="above"
                  >
                    <PierreEntryIcon
                      pathValue={ref.path}
                      kind="file"
                      theme={resolvedTheme}
                      className="size-4 shrink-0"
                    />
                    <span className="mx-file-ref-name">{ref.name}</span>
                    <button
                      type="button"
                      className="mx-file-ref-remove"
                      aria-label={`移除引用 ${ref.name}`}
                      onClick={() =>
                        setFileRefs((current) =>
                          current.filter((entry) => entry.path !== ref.path),
                        )
                      }
                    >
                      <XIcon />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {pictures.length > 0 && (
              <div className="mx-pending-pics">
                {pictures.map((picture) => (
                  <div
                    key={picture.name}
                    className="mx-pic"
                    style={{ "--pic-h": picture.hue } as CSSProperties}
                  />
                ))}
              </div>
            )}
            <textarea
              ref={field}
              rows={1}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={open ? pickerId : undefined}
              aria-activedescendant={open && picked >= 0 ? `${pickerId}-${picked}` : undefined}
              data-thread={props.thread !== undefined || undefined}
              placeholder={placeholder}
              value={text}
              onChange={(event) => {
                fit(event.currentTarget);
                readMention(event.target.value, event.target.selectionStart);
              }}
              onKeyDown={onKeyDown}
              onClick={(event) => readMention(text, event.currentTarget.selectionStart)}
              onFocus={() => {
                if (composerHandleRef) {
                  composerHandleRef.current = composerHandle;
                }
              }}
              onBlur={() => setMention(null)}
            />
            <div className="mx-composer-bar">
              <button
                type="button"
                className="mx-icon-btn"
                aria-label="表情"
                data-tip="表情"
                data-tip-pos="below"
                onClick={() => flash("演示：表情面板在下一阶段")}
              >
                <SmileIcon />
              </button>
              <button
                type="button"
                className="mx-icon-btn"
                aria-label="图片"
                data-tip="图片"
                data-tip-pos="below"
                onClick={() =>
                  setPictures((list) => [
                    ...list,
                    { name: `粘贴图 ${list.length + 1}.png`, hue: (list.length * 67 + 200) % 360 },
                  ])
                }
              >
                <ImagePlusIcon />
              </button>
              <button
                type="button"
                className="mx-icon-btn"
                aria-label="更多"
                data-tip="更多"
                data-tip-pos="below"
                onClick={() => flash("演示：附件和卡片在下一阶段")}
              >
                <PlusIcon />
              </button>
              <span className="mx-hint">
                <kbd>⇧↵</kbd> 换行
              </span>
              <button
                type="button"
                className={cn(
                  "relative isolate flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full shadow-xs transition-all duration-150 enabled:cursor-pointer enabled:inset-shadow-control-highlight hover:scale-105 active:inset-shadow-control-pressed active:shadow-none disabled:pointer-events-none disabled:shadow-none disabled:hover:scale-100 sm:h-8 sm:w-8 [&_svg]:pointer-events-none",
                  stageBackdropVariant
                    ? "bg-transparent text-white enabled:shadow-black/24 enabled:hover:brightness-110 disabled:opacity-64"
                    : "bg-message-action text-message-action-foreground enabled:shadow-message-action/24 hover:bg-message-action-hover disabled:bg-foreground/12 disabled:text-muted-foreground",
                )}
                aria-label="发送"
                disabled={text.trim() === "" && pictures.length === 0 && fileRefs.length === 0}
                onClick={send}
              >
                {stageBackdropVariant ? (
                  <span className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
                    <StageBackdropButtonArt variant={stageBackdropVariant} />
                  </span>
                ) : null}
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M7 11.5V2.5M7 2.5L3 6.5M7 2.5L11 6.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        </ComposerSurface.Host>
      </ComposerSurface.Shell>
    </div>
  );
}
