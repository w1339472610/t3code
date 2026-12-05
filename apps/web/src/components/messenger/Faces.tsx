import { HashIcon } from "lucide-react";
import { memo, useLayoutEffect, useRef } from "react";

import { BotInstance, SHAPE_NAMES, type BotState, type ShapeName } from "./botface/engine";
import type { MxAssistant } from "./messengerModel";

const BOT_HUES = [
  "#3f4fd8",
  "#1f2a5a",
  "#12b76a",
  "#8b5cf6",
  "#e0704a",
  "#0ea5b7",
  "#c2417a",
  "#64748b",
];

/** A stable colour and figure for an assistant that names neither. */
export function botLook(
  seed: string,
  ink?: string,
  shape?: string,
): { ink: string; shape: ShapeName } {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const shapes: ShapeName[] = [
    "squircle",
    "capsule",
    "hexagon",
    "shield",
    "clover",
    "pebble",
    "diamond",
    "arch",
  ];
  const named = SHAPE_NAMES.includes(shape as ShapeName) ? (shape as ShapeName) : undefined;
  return {
    ink: ink ?? BOT_HUES[hash % BOT_HUES.length] ?? "#3f4fd8",
    shape: named ?? shapes[(hash >>> 3) % shapes.length] ?? "squircle",
  };
}

/**
 * An assistant's face: a small figure that blinks and looks about, and acts while it works
 * (drawn by botface/engine). Shape and colour come from the assistant, so each stays recognisable.
 */
export const BotFace = memo(function BotFace(props: {
  readonly seed: string;
  readonly ink?: string | undefined;
  readonly shape?: string | undefined;
  readonly size?: number;
  readonly state?: BotState;
  /** Only the sidebar enables live face motion; conversation avatars stay still. */
  readonly animate?: boolean | undefined;
}) {
  const { seed, size = 32, state = "idle", animate = false } = props;
  const look = botLook(seed, props.ink, props.shape);
  const svg = useRef<SVGSVGElement>(null);
  const bot = useRef<BotInstance | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- draws the figure into its svg (a DOM node) and animates it only when `animate` is on
  useLayoutEffect(() => {
    const element = svg.current;
    if (element === null) return;
    const instance = new BotInstance(element, {
      seed,
      size,
      state: "idle",
      shape: look.shape,
    });
    if (!animate) {
      // One static frame is already written into the SVG paths; stop its rAF loop immediately.
      instance.destroy();
      bot.current = null;
      return;
    }
    bot.current = instance;
    return () => {
      instance.destroy();
      bot.current = null;
    };
  }, [seed, size, animate, look.shape]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the animated figure its new state
  useLayoutEffect(() => {
    if (animate) bot.current?.setState(state);
  }, [animate, state]);

  return (
    <span
      className="mx-face-bot"
      data-state={state}
      style={{ width: size, height: size, color: look.ink }}
    >
      <svg ref={svg} viewBox="-50 -50 100 100" width={size} height={size} aria-hidden>
        <path data-deco fill="currentColor" fillRule="evenodd" />
        <path fill="currentColor" fillRule="evenodd" />
      </svg>
    </span>
  );
});

/** An assistant's avatar: still unless it is at work, then acting. */
export function AssistantFace(props: {
  readonly assistant: MxAssistant | undefined;
  readonly size?: number;
  readonly working?: boolean | undefined;
  readonly ring?: boolean | undefined;
  readonly animate?: boolean | undefined;
}) {
  const { assistant, size = 32, working, ring, animate } = props;
  return (
    <span className="mx-face" data-ring={ring || undefined} style={{ width: size, height: size }}>
      <BotFace
        seed={assistant?.id ?? "unknown"}
        ink={assistant?.ink}
        shape={assistant?.shape}
        size={size}
        state={working ? "working" : "idle"}
        animate={animate}
      />
    </span>
  );
}

/** The person. */
function MeFace(props: { readonly size?: number; readonly name: string }) {
  const { size = 32, name } = props;
  return (
    <span
      className="mx-face mx-face-me"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {[...name][0]?.toUpperCase() ?? "我"}
    </span>
  );
}

/** A channel: a tinted tile with a `#`. */
export function RoomFace(props: { readonly size?: number }) {
  const { size = 32 } = props;
  return (
    <span
      className="mx-face mx-face-tile"
      style={{ width: size, height: size, borderRadius: size * 0.28 }}
    >
      <HashIcon style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2.4} />
    </span>
  );
}

/** Whoever said it. */
export function IdentityFace(props: {
  readonly id: string;
  readonly size?: number;
  readonly assistants: ReadonlyArray<MxAssistant>;
  readonly userName: string;
  readonly working?: boolean | undefined;
  readonly ring?: boolean | undefined;
}) {
  const { id, size = 32, assistants, userName } = props;
  if (id === "me") return <MeFace size={size} name={userName} />;
  return (
    <AssistantFace
      assistant={assistants.find((assistant) => assistant.id === id)}
      size={size}
      working={props.working}
      ring={props.ring}
    />
  );
}
