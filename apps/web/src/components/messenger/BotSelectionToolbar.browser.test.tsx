import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { useState } from "react";

import { render } from "../../../test/render";
import { BotSelectionToolbar } from "./BotSelectionToolbar";

function Fixture(props: {
  readonly onQuote: (text: string) => boolean;
  readonly onDismiss?: () => void;
}) {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  return (
    <div className="mx-root">
      <div ref={setViewport} style={{ height: 120, overflow: "auto" }}>
        <p>划线引用这段话</p>
      </div>
      <p>视口外的落款</p>
      <BotSelectionToolbar viewport={viewport} onQuote={props.onQuote} onDismiss={props.onDismiss} />
    </div>
  );
}

it("quotes a selection made inside the viewport", async () => {
  const onQuote = vi.fn(() => true);
  const onDismiss = vi.fn();
  await using screen = await render(
    <Fixture onQuote={onQuote} onDismiss={onDismiss} />,
    { router: false },
  );
  const paragraph = screen.getByText("划线引用这段话").element();

  await userEvent.tripleClick(paragraph);
  console.log(
    "selection before rAF:",
    window.getSelection()?.toString(),
    "collapsed:",
    window.getSelection()?.isCollapsed,
  );
  console.log(
    "before rAF start html:",
    window.getSelection()!.getRangeAt(0).startContainer.parentElement?.outerHTML,
    "before rAF end html:",
    window.getSelection()!.getRangeAt(0).endContainer.parentElement?.outerHTML?.slice(0, 80),
  );
  console.log(
    "before rAF end is viewport:",
    window.getSelection()!.getRangeAt(0).endContainer.parentElement ===
      screen.container.querySelector(".mx-root > div"),
    "before rAF end children:",
    window.getSelection()!.getRangeAt(0).endContainer.parentElement?.children.length,
  );
  console.log(
    "before rAF end offset:",
    window.getSelection()!.getRangeAt(0).endOffset,
    "end node type:",
    window.getSelection()!.getRangeAt(0).endContainer.nodeType,
  );
  console.log(
    "start doc:",
    window.getSelection()!.getRangeAt(0).startContainer.ownerDocument === document,
    "end doc:",
    window.getSelection()!.getRangeAt(0).endContainer.ownerDocument === document,
  );
  console.log(
    "end is root child:",
    window.getSelection()!.getRangeAt(0).endContainer.parentElement?.className,
    Array.from(window.getSelection()!.getRangeAt(0).endContainer.parentElement!.attributes)
      .map((attr) => attr.name)
      .join(","),
  );
  console.log(
    "contains end parent:",
    screen.container.contains(window.getSelection()!.getRangeAt(0).endContainer.parentElement),
    "container childNodes:",
    screen.container.childNodes.length,
    "container parent:",
    screen.container.parentElement?.tagName,
  );
  await new Promise((resolve) => requestAnimationFrame(resolve));
  console.log("rAF ok, selection:", window.getSelection()?.toString());
  console.log(
    "contains:",
    screen.container.querySelector(".mx-root > div")!.contains(
      window.getSelection()!.getRangeAt(0).commonAncestorContainer.parentElement,
    ),
    "p is same node:",
    window.getSelection()!.getRangeAt(0).commonAncestorContainer.parentElement ===
      screen.container.querySelector("p"),
    "contains direct:",
    screen.container.querySelector("p")!.contains(
      window.getSelection()!.getRangeAt(0).startContainer.parentElement,
    ),
    "common node:",
    String(window.getSelection()!.getRangeAt(0).commonAncestorContainer.nodeName),
    "common parent class:",
    String(
      window.getSelection()!.getRangeAt(0).commonAncestorContainer.parentElement?.className,
    ),
    "common outerHTML:",
    window.getSelection()!.getRangeAt(0).commonAncestorContainer.parentElement?.outerHTML.slice(
      0,
      120,
    ),
    "viewport ref connected:",
    screen.container.querySelector(".mx-root > div")?.isConnected,
    "viewport ref:",
    screen.container.querySelector(".mx-root > div")?.className,
    "style attr of div:",
    screen.container.querySelector(".mx-root > div")?.getAttribute("style"),
    "container html:",
    screen.container.innerHTML.slice(0, 220),
  );
  console.log("buttons in doc:", document.querySelectorAll("button").length);
  document.dispatchEvent(new Event("selectionchange"));
  await new Promise((resolve) => setTimeout(resolve, 20));
  console.log("doc buttons now:", document.querySelectorAll("button").length);
  console.log("screen container still mounted:", screen.container.isConnected);
  console.log(
    "style attr NOW:",
    screen.container.querySelector(".mx-root > div")?.getAttribute("style"),
    "mx-root children NOW:",
    Array.from(screen.container.querySelector(".mx-root")!.children)
      .map((child) => `${child.tagName}:${child.getAttribute("style")}`)
      .join(" | "),
  );
  console.log(
    "mx roots:",
    document.querySelectorAll(".mx-root").length,
    "mx root is container child:",
    document.querySelector(".mx-root") === screen.container.querySelector(".mx-root"),
    "container owner doc:",
    screen.container.ownerDocument === document,
    "styled divs:",
    document.querySelectorAll("div[style]").length,
    "viewport matches styled:",
    document.querySelector("div[style]") === screen.container.querySelector(".mx-root > div"),
    "selection node in doc:",
    document.contains(window.getSelection()!.getRangeAt(0).startContainer.parentElement),
    "selection node class:",
    window.getSelection()!.getRangeAt(0).startContainer.parentElement?.className,
    "selection node style:",
    window.getSelection()!.getRangeAt(0).startContainer.parentElement?.getAttribute("style"),
    "selection node html:",
    window.getSelection()!.getRangeAt(0).startContainer.parentElement?.outerHTML.slice(0, 90),
  );
  console.log("after selectionchange, dismissed:", onDismiss.mock.calls.length);
  console.log("dismissed after triple click:", onDismiss.mock.calls);
  console.log(
    "computed user-select:",
    getComputedStyle(paragraph).userSelect,
    "parent:",
    getComputedStyle(paragraph.parentElement!).userSelect,
  );

  const quoteButton = page.getByRole("button", { name: "引用划线内容" });
  await expect.element(quoteButton).toBeVisible();
  await userEvent.click(quoteButton);

  expect(onQuote).toHaveBeenCalledExactlyOnceWith("划线引用这段话");
  await expect.element(quoteButton).not.toBeInTheDocument();
});

it("stays hidden for a selection outside the viewport", async () => {
  const onQuote = vi.fn(() => true);
  await using screen = await render(<Fixture onQuote={onQuote} />, { router: false });

  await userEvent.tripleClick(screen.getByText("视口外的落款").element());

  expect(page.getByRole("button", { name: "引用划线内容" }).element()).toBeUndefined();
  expect(onQuote).not.toHaveBeenCalled();
});
