import { ArrowUpIcon, ImagePlusIcon, PlusIcon, SmileIcon, XIcon } from "lucide-react";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { AssistantFace } from "./Faces";
import { useFlash } from "./messengerContext";
import {
  oneLine,
  speakerName,
  type MxActions,
  type MxAssistant,
  type MxMessage,
  type MxPicture,
  type MxRoom,
  type MxSpace,
} from "./messengerModel";

interface Mention {
  readonly from: number;
  readonly query: string;
}

/** The `@` someone is typing, if any: at the caret, after a space or the start. */
function mentionAt(text: string, caret: number): Mention | null {
  const match = /(^|\s)@([^\s@]*)$/.exec(text.slice(0, caret));
  if (match === null) return null;
  const query = match[2] ?? "";
  return { from: caret - query.length, query };
}

export function MessengerComposer(props: {
  readonly space: MxSpace;
  readonly room: MxRoom;
  readonly actions: MxActions;
  readonly userName: string;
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
  const [text, setText] = useState(props.prefix ?? "");
  const [mention, setMention] = useState<Mention | null>(null);
  const [picked, setPicked] = useState(0);
  const [pictures, setPictures] = useState<MxPicture[]>([]);
  const field = useRef<HTMLTextAreaElement>(null);
  const mentions = mention === null ? [] : space.assistants;
  const matches =
    mention === null
      ? []
      : mentions.filter((assistant) =>
          assistant.name.toLowerCase().includes(mention.query.toLowerCase()),
        );

  const onChange = (value: string, caret: number) => {
    setText(value);
    setMention(
      room.kind === "channel" || props.thread !== undefined ? mentionAt(value, caret) : null,
    );
    setPicked(0);
  };

  /** Grows the field with its text, up to a point. */
  const fit = (element: HTMLTextAreaElement) => {
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  };

  const choose = (assistant: MxAssistant) => {
    if (mention === null) return;
    const caret = field.current?.selectionStart ?? text.length;
    const next = `${text.slice(0, mention.from)}@${assistant.name} ${text.slice(caret)}`;
    setMention(null);
    setText(next);
    const at = mention.from + assistant.name.length + 2;
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(at, at);
    });
  };

  const send = () => {
    const body = text.trim();
    if (body === "" && pictures.length === 0) return;
    setMention(null);
    setText(props.prefix ?? "");
    setPictures([]);
    actions.send(room.id, body, props.thread, pictures.length > 0 ? pictures : undefined);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (matches.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setPicked((index) => (index + 1) % matches.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setPicked((index) => (index - 1 + matches.length) % matches.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const assistant = matches[picked];
        if (assistant !== undefined) choose(assistant);
        return;
      }
      if (event.key === "Escape") {
        setMention(null);
        return;
      }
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
      {matches.length > 0 && (
        <div className="mx-mention-pop" role="listbox">
          {matches.map((assistant, index) => (
            <button
              type="button"
              key={assistant.id}
              className="mx-mention-row"
              data-on={index === picked || undefined}
              role="option"
              aria-selected={index === picked}
              onMouseEnter={() => setPicked(index)}
              onClick={() => choose(assistant)}
            >
              <AssistantFace assistant={assistant} size={24} />
              <b>{assistant.name}</b>
              <span className="mx-mention-tag">{assistant.tagline}</span>
            </button>
          ))}
        </div>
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
      <div className="mx-composer">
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
          data-thread={props.thread !== undefined || undefined}
          placeholder={placeholder}
          value={text}
          onChange={(event) => {
            fit(event.currentTarget);
            onChange(event.target.value, event.target.selectionStart);
          }}
          onKeyDown={onKeyDown}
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
            className="mx-send"
            aria-label="发送"
            disabled={text.trim() === "" && pictures.length === 0}
            onClick={send}
          >
            <ArrowUpIcon />
          </button>
        </div>
      </div>
    </div>
  );
}
