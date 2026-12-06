import { HashIcon } from "lucide-react";
import { memo } from "react";

import type { BotState, ShapeName } from "./botface/engine";
import type { MxAssistant, MxRoom } from "./messengerModel";

const BLOUB_PALETTE = [
  "#9a74f7",
  "#36c78c",
  "#f08324",
  "#e64a94",
  "#fbbf24",
  "#60a5fa",
  "#34d399",
  "#94a3b8",
  "#c084fc",
  "#38bdf8",
] as const;

type BloubVariant = "blob" | "squircle" | "capsule" | "orb" | "pillow";

const BLOUB_VARIANTS: ReadonlyArray<BloubVariant> = [
  "blob",
  "squircle",
  "capsule",
  "orb",
  "pillow",
];

const SEED_PRESETS: Readonly<
  Record<string, { readonly ink: string; readonly variant: BloubVariant }>
> = {
  lead: { ink: "#9a74f7", variant: "blob" },
  research: { ink: "#36c78c", variant: "squircle" },
  dev: { ink: "#f08324", variant: "capsule" },
  social: { ink: "#e64a94", variant: "orb" },
  pm: { ink: "#fbbf24", variant: "pillow" },
  ops: { ink: "#34d399", variant: "blob" },
  mac: { ink: "#94a3b8", variant: "pillow" },
  report: { ink: "#60a5fa", variant: "pillow" },
  content: { ink: "#c084fc", variant: "orb" },
  qa: { ink: "#38bdf8", variant: "squircle" },
};

const CHANNEL_TONES = ["green", "plum", "indigo", "amber", "teal", "rose"] as const;

function hashSeed(seed: string): number {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

/** A stable colour and silhouette for an assistant. */
export function botLook(
  seed: string,
  ink?: string,
  shape?: string,
): { ink: string; shape: ShapeName; variant: BloubVariant } {
  const preset = SEED_PRESETS[seed];
  const hash = hashSeed(seed);
  const resolvedInk =
    preset?.ink ?? (ink && ink.trim() !== "" ? ink : BLOUB_PALETTE[hash % BLOUB_PALETTE.length]!);
  const variant =
    preset?.variant ?? BLOUB_VARIANTS[(hash >>> 3) % BLOUB_VARIANTS.length] ?? "pillow";
  const fallbackShape: ShapeName =
    shape === "orb" ||
    shape === "squircle" ||
    shape === "capsule" ||
    shape === "hexagon" ||
    shape === "shield" ||
    shape === "clover" ||
    shape === "pebble" ||
    shape === "diamond" ||
    shape === "arch"
      ? shape
      : "squircle";
  return { ink: resolvedInk, shape: fallbackShape, variant };
}

function BloubSvg(props: { readonly variant: BloubVariant; readonly size: number }) {
  const { variant, size } = props;
  if (variant === "blob") {
    return (
      <svg className="mx-bloub-svg" viewBox="0 0 40 40" width={size} height={size} aria-hidden>
        <path
          d="M20 4.5 C27.5 4.5 34.5 9 35.5 17 C36.5 25 32 34.5 22 35.5 C12 36.5 5 29 5 20.5 C5 12 11.5 4.5 20 4.5 Z"
          fill="currentColor"
        />
        <g>
          <ellipse className="mx-bloub-eye" cx="16.5" cy="19.5" rx="1.65" ry="2.55" />
          <ellipse className="mx-bloub-eye" cx="23.2" cy="19.5" rx="1.65" ry="2.55" />
        </g>
      </svg>
    );
  }
  if (variant === "squircle") {
    return (
      <svg className="mx-bloub-svg" viewBox="0 0 40 40" width={size} height={size} aria-hidden>
        <path
          d="M16 5.5 L27 6.5 C32 7 35.5 11.5 35.5 17.5 L34.5 27 C34 32 29.5 35.5 23.5 35.5 L14 34.5 C8.5 34 5 29.5 5 23.5 L6 14.5 C6.5 9 10.5 5 16 5.5 Z"
          fill="currentColor"
        />
        <g>
          <ellipse className="mx-bloub-eye" cx="17.5" cy="18.2" rx="1.6" ry="2.4" />
          <ellipse className="mx-bloub-eye" cx="23.8" cy="17.6" rx="1.6" ry="2.4" />
        </g>
      </svg>
    );
  }
  if (variant === "capsule") {
    return (
      <svg className="mx-bloub-svg" viewBox="0 0 40 40" width={size} height={size} aria-hidden>
        <rect x="4.5" y="9.5" width="31" height="22" rx="11" fill="currentColor" />
        <g>
          <ellipse className="mx-bloub-eye" cx="16.5" cy="20.5" rx="1.6" ry="2.2" />
          <ellipse className="mx-bloub-eye" cx="23.5" cy="20.5" rx="1.6" ry="2.2" />
        </g>
      </svg>
    );
  }
  if (variant === "orb") {
    return (
      <svg className="mx-bloub-svg" viewBox="0 0 40 40" width={size} height={size} aria-hidden>
        <circle cx="20" cy="20.5" r="15" fill="currentColor" />
        <g>
          <ellipse className="mx-bloub-eye" cx="16.6" cy="20" rx="1.65" ry="2.25" />
          <ellipse className="mx-bloub-eye" cx="23.4" cy="20" rx="1.65" ry="2.25" />
        </g>
      </svg>
    );
  }
  return (
    <svg className="mx-bloub-svg" viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <rect x="6" y="7" width="28" height="26" rx="11" fill="currentColor" />
      <g>
        <ellipse className="mx-bloub-eye" cx="16.5" cy="19.5" rx="1.6" ry="2.2" />
        <ellipse className="mx-bloub-eye" cx="23.5" cy="19.5" rx="1.6" ry="2.2" />
      </g>
    </svg>
  );
}

/** OpenBot Bloub avatar: soft organic silhouette with expressive eyes, zero rAF overhead. */
export const BotFace = memo(function BotFace(props: {
  readonly seed: string;
  readonly ink?: string | undefined;
  readonly shape?: string | undefined;
  readonly size?: number;
  readonly state?: BotState;
  readonly animate?: boolean | undefined;
}) {
  const { seed, size = 32, state = "idle" } = props;
  const look = botLook(seed, props.ink, props.shape);
  return (
    <span
      className="mx-face-bot"
      data-state={state}
      style={{ width: size, height: size, color: look.ink }}
    >
      <BloubSvg variant={look.variant} size={size} />
    </span>
  );
});

/** An assistant's avatar. */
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

/**
 * A channel avatar:
 * - Lobby / multi-assistant hub ("大厅" / general): 2x2 mini Bloub cluster.
 * - Named project channels: colored rounded tile with the first character (e.g. "在", "F").
 * - Fallback: tinted `#` tile.
 */
export function RoomFace(props: {
  readonly size?: number;
  readonly room?: MxRoom | undefined;
  readonly assistants?: ReadonlyArray<MxAssistant> | undefined;
}) {
  const { size = 32, room, assistants } = props;

  const isLobby =
    room !== undefined &&
    (room.id === "general" || room.id === "ch-hall" || room.title.trim() === "大厅");

  if (isLobby && assistants && assistants.length > 0) {
    const memberAssistants = room.members
      .filter((id) => id !== "me")
      .map((id) => assistants.find((a) => a.id === id))
      .filter((a): a is MxAssistant => a !== undefined);
    const cluster = (memberAssistants.length >= 2 ? memberAssistants : assistants).slice(0, 4);
    const miniSize = Math.max(10, Math.floor((size - 2) / 2));
    return (
      <span
        className="mx-face mx-avatar-cluster"
        style={{ width: size, height: size }}
        aria-hidden
      >
        {cluster.map((assistant) => (
          <BotFace
            key={assistant.id}
            seed={assistant.id}
            ink={assistant.ink}
            shape={assistant.shape}
            size={miniSize}
          />
        ))}
      </span>
    );
  }

  if (room !== undefined && room.title.trim() !== "") {
    const firstChar = [...room.title.trim()][0]?.toUpperCase() ?? "#";
    const tone = CHANNEL_TONES[hashSeed(room.id || room.title) % CHANNEL_TONES.length]!;
    return (
      <span
        className="mx-face mx-channel-glyph"
        data-tone={tone}
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.28),
          fontSize: Math.round(size * 0.44),
        }}
      >
        {firstChar}
      </span>
    );
  }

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
