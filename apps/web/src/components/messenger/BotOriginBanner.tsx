import { useNavigate } from "@tanstack/react-router";
import type { OrchestrationV2BotOrigin } from "@t3tools/contracts";
import { ArrowLeftIcon } from "lucide-react";

import { setLastBotReturn, triggerModeSlide, useMessengerUiState } from "./messengerUiStore";

/**
 * On a thread the Mira Bot layer owns: which space it answers in, and the way back there.
 */
export function BotOriginBanner(props: { readonly origin: OrchestrationV2BotOrigin }) {
  const navigate = useNavigate();
  const { origin } = props;
  const { lastBotReturn } = useMessengerUiState();
  const targetChannel = lastBotReturn?.roomId ?? origin.channelId;
  const targetThread = lastBotReturn?.threadSeq ?? origin.recordSeq;
  const returnLabel = lastBotReturn?.roomTitle
    ? `返回「${lastBotReturn.roomTitle}」`
    : "返回 Mira Bot";

  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-muted/30 px-4 py-1.5 text-xs text-muted-foreground">
      <button
        type="button"
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-0.5 font-medium text-foreground transition-colors hover:bg-accent"
        onClick={() => {
          setLastBotReturn(null);
          triggerModeSlide("to-bot");
          void navigate({
            to: "/space",
            search: {
              channel: targetChannel,
              ...(targetThread !== undefined ? { thread: targetThread } : {}),
            },
          });
        }}
      >
        <ArrowLeftIcon className="size-3.5" />
        <span>{returnLabel}</span>
      </button>
      <span className="truncate text-muted-foreground/80">
        {origin.kind === "task" ? "助手任务会话 · 结果会自动回到空间话题" : "助手频道会话"}
      </span>
    </div>
  );
}
