import { QuoteIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  isSelectionRectVisible,
  observeSelectionActions,
  resolveSelectionActionPosition,
  type SelectionActionPoint,
} from "~/lib/selectionActions";
import { Button } from "../ui/button";

const MAX_QUOTE_LENGTH = 2_000;

/**
 * The Bot page draws messages directly instead of through the shared assistant
 * timeline, so its selections get this lighter toolbar that quotes plain text.
 */
export function BotSelectionToolbar({
  viewport,
  onQuote,
  onDismiss,
}: {
  viewport: HTMLElement | null;
  onQuote: (text: string) => boolean;
  onDismiss?: () => void;
}) {
  const [selection, setSelection] = useState<{
    text: string;
    tooLong: boolean;
    position: SelectionActionPoint;
  } | null>(null);
  const toolbarRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar || !selection) return;
    const rect = toolbar.getBoundingClientRect();
    toolbar.style.left = `${Math.max(8, Math.min(selection.position.x, window.innerWidth - rect.width - 8))}px`;
    toolbar.style.top = `${Math.max(8, Math.min(selection.position.y, window.innerHeight - rect.height - 8))}px`;
  }, [selection]);

  useEffect(() => {
    if (!viewport) return;
    const clear = () => {
      setSelection(null);
      onDismiss?.();
    };
    const update = (pointer: SelectionActionPoint | null) => {
      const nativeSelection = viewport.ownerDocument.getSelection();
      console.log("[debug] enter", pointer, nativeSelection?.rangeCount);
      if (!nativeSelection || nativeSelection.rangeCount === 0 || nativeSelection.isCollapsed) {
        console.log("[debug] clear collapsed");
        clear();
        return;
      }
      const range = nativeSelection.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const element =
        container.nodeType === Node.ELEMENT_NODE ? (container as Element) : container.parentElement;
      console.log("[debug] common is viewport", element === viewport, viewport.isConnected);
      console.log(
        "[debug] same doc:",
        element?.ownerDocument === viewport.ownerDocument,
        element?.getAttribute("style"),
        viewport.getAttribute("style"),
      );
      if (!element || !viewport.contains(element)) {
        console.log("[debug] clear outside");
        clear();
        return;
      }
      const viewportRect = viewport.getBoundingClientRect();
      const rects = Array.from(range.getClientRects());
      const last = rects.at(-1) ?? null;
      const rect = range.getBoundingClientRect();
      if (
        rects.length === 0 ||
        !rects.some((line) => isSelectionRectVisible(line, [viewportRect])) ||
        last === null
      ) {
        console.log("[debug] clear rects");
        clear();
        return;
      }
      const text = nativeSelection.toString().replace(/[ \t]+\n/g, "\n").trim();
      if (text.length === 0) {
        console.log("[debug] clear text");
        clear();
        return;
      }
      const tooLong = text.length > MAX_QUOTE_LENGTH;
      const pointerOnText =
        pointer !== null &&
        rects.some(
          (line) =>
            pointer.x >= line.left - 8 &&
            pointer.x <= line.right + 8 &&
            pointer.y >= line.top - 8 &&
            pointer.y <= line.bottom + 8,
        );
      console.log("[debug] show");
      setSelection({
        text,
        tooLong,
        position: resolveSelectionActionPosition({
          bounds: viewportRect,
          selectionRect: last,
          pointer: pointerOnText ? pointer : null,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        }),
      });
    };
    const actions = observeSelectionActions({
      element: viewport,
      getActionElement: () => toolbarRef.current,
      restoreAfterScroll: true,
      immediateMultiClick: true,
      onSelection: (pointer) => {
        console.log("[debug] observed selection", pointer);
        update(pointer);
      },
      onDismiss: clear,
    });
    document.addEventListener("selectionchange", actions.selectionChanged);
    return () => {
      document.removeEventListener("selectionchange", actions.selectionChanged);
      actions.dispose();
    };
  }, [onDismiss, viewport]);

  if (!selection) return null;
  const { tooLong } = selection;
  const dismiss = () => {
    setSelection(null);
  };
  const quote = () => {
    if (tooLong || !onQuote(selection.text)) return;
    viewport?.ownerDocument.getSelection()?.removeAllRanges();
    dismiss();
  };
  return createPortal(
    <Button
      ref={toolbarRef}
      type="button"
      size="xs"
      variant="glass"
      disabled={tooLong}
      title={tooLong ? "划线内容过长" : undefined}
      aria-label={tooLong ? "划线内容过长" : "引用划线内容"}
      className="mx-quote-select fixed z-50"
      style={{ left: selection.position.x, top: selection.position.y }}
      onPointerDown={(event) => event.preventDefault()}
      onClick={quote}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          dismiss();
        }
      }}
    >
      <QuoteIcon aria-hidden="true" className="size-3.5" />
      {tooLong ? "内容过长" : "引用"}
    </Button>,
    viewport.ownerDocument.body,
  );
}
