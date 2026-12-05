import { useNavigate } from "@tanstack/react-router";
import type { OrchestrationV2BotOrigin } from "@t3tools/contracts";

/**
 * On a thread the Mira Bot layer owns: which space it answers in, and the way back there. The
 * link sits on the left, clear of the thread details card, which floats over this row's right.
 */
export function BotOriginBanner(props: { readonly origin: OrchestrationV2BotOrigin }) {
  const navigate = useNavigate();
  const { origin } = props;
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border/70 bg-muted/30 px-4 py-1.5 text-xs text-muted-foreground">
      <span>
        {origin.kind === "task" ? "助手任务会话 · 结果会自动回到空间话题" : "助手频道会话"}
      </span>
      <button
        type="button"
        className="cursor-pointer font-medium text-foreground hover:underline"
        onClick={() =>
          void navigate({
            to: "/space",
            search: {
              channel: origin.channelId,
              ...(origin.recordSeq !== undefined ? { thread: origin.recordSeq } : {}),
            },
          })
        }
      >
        回到空间 ›
      </button>
    </div>
  );
}
