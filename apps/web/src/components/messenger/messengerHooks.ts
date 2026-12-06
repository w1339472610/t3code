import { useEffect, useRef, useState } from "react";

import { observeResize } from "~/lib/observeResize";

/**
 * Keeps a scrolling list at its newest content: it opens at the bottom, follows growth while
 * the reader is there, and stops following once they scroll up. Key the list by what it shows,
 * so a new conversation opens at its end.
 */
export function useAutoScroll(): {
  readonly attach: (element: HTMLDivElement | null) => void;
  readonly isAway: boolean;
  readonly scrollToBottom: () => void;
} {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [isAway, setIsAway] = useState(false);
  const pin = useRef<() => void>(() => {});
  // Whether the list is held at its end, and where it was last left.
  const atEnd = useRef(true);
  const leftAt = useRef(0);

  const attach = (node: HTMLDivElement | null) => {
    setElement(node);
    if (node !== null) {
      setIsAway(false);
    }
  };

  const scrollToBottom = () => {
    if (element === null) return;
    atEnd.current = true;
    setIsAway(false);
    leftAt.current = element.scrollTop;
    element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- wires the scroll listener and size observers of the list (a DOM node) once it mounts
  useEffect(() => {
    if (element === null) return;
    const toEnd = (node: HTMLDivElement) => {
      node.scrollTo({ top: node.scrollHeight });
      leftAt.current = node.scrollTop;
    };
    // Opens at the end.
    atEnd.current = true;
    toEnd(element);
    const onScroll = () => {
      // Only a move up counts as leaving the bottom: content growing under a pinned list
      // also scrolls it, and that must not unpin it.
      const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
      if (distance < 80) {
        atEnd.current = true;
        setIsAway(false);
      } else if (element.scrollTop < leftAt.current - 2) {
        atEnd.current = false;
        if (distance >= 120) setIsAway(true);
      }
      leftAt.current = element.scrollTop;
    };
    pin.current = () => {
      if (atEnd.current) {
        toEnd(element);
      } else {
        const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
        setIsAway(distance >= 120);
      }
    };
    // The inner wrapper grows with every message and with whatever one of them expands.
    const inner = element.firstElementChild;
    const unobserve = inner === null ? () => {} : observeResize(inner, pin.current);
    element.addEventListener("scroll", onScroll);
    return () => {
      element.removeEventListener("scroll", onScroll);
      unobserve();
      pin.current = () => {};
    };
  }, [element]);

  return { attach, isAway, scrollToBottom };
}

/** `now`, as the page loaded, advanced once a second while something is in flight. */
export function useNow(loadedAt: number, ticking: boolean): number {
  const [offset, setOffset] = useState(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- interval timer that advances `now` once a second while something is in flight
  useEffect(() => {
    if (!ticking) return;
    const started = performance.now();
    const timer = setInterval(() => setOffset(performance.now() - started), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  return loadedAt + offset;
}
