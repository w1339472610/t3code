import type {
  BotAssistant,
  BotAssistantId,
  BotFeishuConnectionStatus,
  BotFeishuService,
  BotFeishuState,
} from "@t3tools/contracts";
import { ArrowRightLeftIcon, RefreshCwIcon, SaveIcon, UnlinkIcon } from "lucide-react";
import { useState } from "react";

import { useFlash } from "./messengerContext";
import type { BotSpaceConnection } from "./useBotSpace";

const STATUS_LABEL: Record<BotFeishuConnectionStatus, string> = {
  idle: "未连接",
  connecting: "连接中…",
  connected: "已连接",
  reconnecting: "重连中…",
  conflict: "已在其他设备连接",
  error: "连接失败",
};

export function feishuStatusSummary(feishu: BotFeishuState | undefined): string {
  if (!feishu || !feishu.configured) return "未配置";
  return STATUS_LABEL[feishu.status];
}

export function FeishuBotPanel(props: {
  readonly botSpace: BotSpaceConnection;
  readonly assistantId: BotAssistantId;
  readonly assistants: ReadonlyArray<BotAssistant>;
  readonly feishu: BotFeishuState | undefined;
}) {
  const { feishu, assistantId, assistants } = props;
  const flash = useFlash();
  const [service, setService] = useState<BotFeishuService>(feishu?.service ?? "feishu");
  const [appId, setAppId] = useState<string>(feishu?.appId ?? "");
  const [appSecret, setAppSecret] = useState<string>("");
  const [busy, setBusy] = useState(false);

  const configured = feishu?.configured === true;
  const boundHere = configured && feishu.assistantId === assistantId;
  const boundOther = configured && feishu.assistantId !== assistantId;
  const boundOtherName = boundOther
    ? (assistants.find((a) => a.id === feishu.assistantId)?.name ?? feishu.assistantId)
    : null;
  const canConnect = appId.trim() !== "" && appSecret.trim() !== "";

  const handleConnect = async () => {
    setBusy(true);
    const err = await props.botSpace.command({
      type: "feishuConnect",
      service,
      appId: appId.trim(),
      appSecret: appSecret.trim(),
      assistantId,
    });
    setBusy(false);
    if (err !== null) {
      flash(`连接失败：${err}`);
      return;
    }
    setAppSecret("");
    flash("已保存凭证并启动飞书长连接");
  };

  const handleReconnect = async () => {
    setBusy(true);
    const err = await props.botSpace.command({ type: "feishuReconnect" });
    setBusy(false);
    if (err !== null) {
      flash(`重连失败：${err}`);
      return;
    }
    flash("正在重新连接飞书…");
  };

  const handleDisconnect = async () => {
    setBusy(true);
    const err = await props.botSpace.command({ type: "feishuDisconnect" });
    setBusy(false);
    if (err !== null) {
      flash(`解绑失败：${err}`);
      return;
    }
    setAppId("");
    setAppSecret("");
    flash("已解绑飞书机器人");
  };

  const handleSwitchHere = async () => {
    setBusy(true);
    const err = await props.botSpace.command({
      type: "feishuSetAssistant",
      assistantId,
    });
    setBusy(false);
    if (err !== null) {
      flash(`切换失败：${err}`);
      return;
    }
    flash("已将飞书机器人切换到当前助手");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
      <div className="mx-section">飞书 / Lark 机器人</div>

      {boundOther ? (
        <div className="rounded-md border border-border bg-background/60 p-3 text-xs">
          <div className="text-muted-foreground">
            当前飞书机器人已绑定到「{boundOtherName}」（{feishuStatusSummary(feishu)}）。
          </div>
          <div className="mt-2">
            <button
              type="button"
              className="mx-head-btn"
              disabled={busy}
              onClick={() => void handleSwitchHere()}
            >
              <ArrowRightLeftIcon style={{ width: 13, height: 13 }} />
              切换到当前助手
            </button>
          </div>
        </div>
      ) : boundHere ? (
        <>
          <div className="rounded-md border border-border bg-background/60 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">连接状态</span>
              <span className="text-muted-foreground">{feishuStatusSummary(feishu)}</span>
            </div>
            <div className="mt-2 flex flex-col gap-1 text-muted-foreground">
              <div>
                平台：{feishu.service === "lark" ? "Lark" : "飞书"} · App ID：
                <span className="font-mono">{feishu.appId}</span>
              </div>
              <div>
                主人绑定：
                {feishu.ownerOpenId ? (
                  <span className="font-mono">...{feishu.ownerOpenId.slice(-8)}</span>
                ) : (
                  <span>等待首次私聊认主（请在飞书给机器人发一条私聊消息）</span>
                )}
              </div>
            </div>
            {feishu.error && (
              <div className="mt-2 rounded bg-destructive/10 px-2 py-1.5 text-destructive">
                {feishu.error}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="mx-head-btn"
              data-on
              disabled={busy}
              onClick={() => void handleReconnect()}
            >
              <RefreshCwIcon style={{ width: 13, height: 13 }} />
              重新连接
            </button>
            <button
              type="button"
              className="mx-head-btn"
              disabled={busy}
              onClick={() => void handleDisconnect()}
            >
              <UnlinkIcon style={{ width: 13, height: 13 }} />
              解绑机器人
            </button>
          </div>
        </>
      ) : (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label className="text-xs text-muted-foreground">服务区域</label>
            <select
              className="h-8 rounded-md border border-border bg-background px-2 text-xs"
              value={service}
              onChange={(event) => setService(event.target.value as BotFeishuService)}
            >
              <option value="feishu">飞书（Feishu）</option>
              <option value="lark">Lark（国际版）</option>
            </select>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label className="text-xs text-muted-foreground">App ID</label>
            <input
              className="h-8 rounded-md border border-border bg-background px-2.5 font-mono text-xs"
              value={appId}
              placeholder="cli_xxxxxxxxxxxxxxxx"
              onChange={(event) => setAppId(event.target.value)}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label className="text-xs text-muted-foreground">App Secret</label>
            <input
              type="password"
              className="h-8 rounded-md border border-border bg-background px-2.5 font-mono text-xs"
              value={appSecret}
              placeholder="输入应用 App Secret"
              onChange={(event) => setAppSecret(event.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="mx-head-btn"
              data-on
              disabled={!canConnect || busy}
              onClick={() => void handleConnect()}
            >
              <SaveIcon style={{ width: 13, height: 13 }} />
              {busy ? "连接中…" : "保存并连接"}
            </button>
          </div>
          <div className="rounded-md border border-border/70 bg-muted/30 p-2.5 text-xs leading-relaxed text-muted-foreground">
            在飞书开放平台创建企业自建应用 →
            开启「机器人」→「事件与回调」选择「使用长连接接收事件」并订阅{" "}
            <span className="font-mono">im.message.receive_v1</span> →
            发布版本。连接后第一个发私聊的人自动成为主人，发 !stop 可停止当前轮次。
          </div>
        </>
      )}
    </div>
  );
}
