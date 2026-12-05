import { useNavigate } from "@tanstack/react-router";
import {
  CircleHelpIcon,
  FileTextIcon,
  LayoutGridIcon,
  ListChecksIcon,
  MessageCircleIcon,
  MonitorIcon,
  PuzzleIcon,
  UsersIcon,
  WorkflowIcon,
  ZapIcon,
} from "lucide-react";
import type { ComponentType } from "react";

export type AppMode = "messages" | "sessions";

/** What the space has besides conversations with assistants; each opens in a later stage. */
const LATER: Array<{ name: string; icon: ComponentType }> = [
  { name: "事项", icon: ListChecksIcon },
  { name: "文件", icon: FileTextIcon },
  { name: "工作区", icon: LayoutGridIcon },
  { name: "成员", icon: UsersIcon },
  { name: "自动化", icon: WorkflowIcon },
  { name: "插件", icon: PuzzleIcon },
];

/**
 * The rail on the far left, as Mira has it: the space, then 消息 and 会话 as the two ways to
 * look at the app, then the rest of the space, which opens later.
 */
export function AppRail(props: { readonly mode: AppMode; readonly nativeLights: boolean }) {
  const navigate = useNavigate();
  const go = (mode: AppMode) => () => {
    void navigate({ to: mode === "messages" ? "/space" : "/" });
  };
  return (
    <nav className="mx-rail" data-native-lights={props.nativeLights || undefined} aria-label="应用">
      <div className="mx-rail-air" />
      <div className="mx-rail-space">
        <button type="button" className="mx-rail-place" data-tip="切换空间">
          <span className="mx-rail-mark">
            <MonitorIcon />
          </span>
        </button>
      </div>
      <div className="mx-rail-places">
        <button
          type="button"
          className="mx-rail-place"
          data-on={props.mode === "messages" || undefined}
          data-tip="消息"
          aria-current={props.mode === "messages" ? "page" : undefined}
          onClick={go("messages")}
        >
          <span className="mx-rail-mark">
            <MessageCircleIcon />
          </span>
        </button>
        <button
          type="button"
          className="mx-rail-place"
          data-on={props.mode === "sessions" || undefined}
          data-tip="会话"
          aria-current={props.mode === "sessions" ? "page" : undefined}
          onClick={go("sessions")}
        >
          <span className="mx-rail-mark">
            <ZapIcon />
          </span>
        </button>
      </div>
      <div className="mx-rail-places">
        {LATER.map(({ name, icon: Icon }) => (
          <button
            type="button"
            key={name}
            className="mx-rail-place"
            data-off
            data-tip={`${name} · 下一阶段`}
          >
            <span className="mx-rail-mark">
              <Icon />
            </span>
          </button>
        ))}
      </div>
      <div className="mx-rail-run" />
      <div className="mx-rail-foot">
        <button type="button" className="mx-rail-place" data-tip="反馈">
          <span className="mx-rail-mark">
            <CircleHelpIcon />
          </span>
        </button>
        <span className="mx-rail-me" data-tip="chunlin">
          C
        </span>
      </div>
    </nav>
  );
}
