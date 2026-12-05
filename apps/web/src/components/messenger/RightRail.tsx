import { BellIcon, BotIcon, GaugeIcon, GlobeIcon, Settings2Icon } from "lucide-react";

import { useFlash } from "./messengerContext";

/** The rail on the right: ways out of the conversation, counts on the ones with something waiting. */
export function RightRail(props: {
  readonly tasksOpen: boolean;
  readonly onTasks: () => void;
  readonly settingsOpen: boolean;
  readonly onSettings: () => void;
  /** Reports waiting for the person to say whether to archive. */
  readonly waiting: number;
}) {
  const flash = useFlash();
  return (
    <nav className="mx-srail" aria-label="空间">
      <div className="mx-srail-doors">
        <button
          type="button"
          className="mx-door"
          data-on={props.tasksOpen || undefined}
          aria-label="助手任务"
          data-tip="助手任务"
          data-tip-pos="below"
          onClick={props.onTasks}
        >
          <BotIcon />
          {props.waiting > 0 && <span className="mx-door-count">{props.waiting}</span>}
        </button>
        <button
          type="button"
          className="mx-door"
          aria-label="组网"
          data-tip="组网"
          data-tip-pos="below"
          onClick={() => flash("演示：组网在下一阶段")}
        >
          <GlobeIcon />
          <span className="mx-door-count" data-quiet>
            2
          </span>
        </button>
      </div>
      <div className="mx-srail-foot">
        <span className="mx-srail-rule" />
        <button
          type="button"
          className="mx-door"
          aria-label="用量"
          data-tip="用量"
          data-tip-pos="below"
          onClick={() => flash("演示：用量在下一阶段")}
        >
          <GaugeIcon />
        </button>
        <button
          type="button"
          className="mx-door"
          aria-label="通知"
          data-tip="通知"
          data-tip-pos="below"
          onClick={() => flash("演示：通知在下一阶段")}
        >
          <BellIcon />
        </button>
        <button
          type="button"
          className="mx-door"
          data-on={props.settingsOpen || undefined}
          aria-label="助手设置"
          data-tip="助手设置"
          data-tip-pos="below"
          onClick={props.onSettings}
        >
          <Settings2Icon />
        </button>
      </div>
    </nav>
  );
}
