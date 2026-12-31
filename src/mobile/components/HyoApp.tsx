import React, { useState, useEffect, useRef } from "react";
import { mainChatOn } from "../../main-chat";
import type { App } from "obsidian";
import type HyoPlugin from "../../main";
import { ChatPanel } from "./ChatPanel";
import { useSessionManager } from "../hooks/useSessionManager";
import { keepAboveKeyboard } from "../keyboard-avoidance";

interface HyoAppProps {
  app: App;
  plugin: HyoPlugin;
  /** Whether the panel can be seen right now (HyoView), for unread replies. */
  isShown?: () => boolean;
}

export function HyoApp({ app, plugin, isShown }: HyoAppProps) {
  const [settingsVersion, setSettingsVersion] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = () => setSettingsVersion((v) => v + 1);
    window.addEventListener("hyo-settings-changed", handler);
    return () => window.removeEventListener("hyo-settings-changed", handler);
  }, []);

  // Keep the message box on top of the on-screen keyboard.
  useEffect(() => (rootRef.current ? keepAboveKeyboard(rootRef.current) : undefined), []);

  // There's no local CLI to detect on mobile — the gateway (running on the
  // Mac) owns the Claude process. Connection health is surfaced inline in
  // the status bar rather than gating the whole panel behind an
  // install-Claude-Code onboarding screen, which doesn't apply here.
  // The main chat's conversation id is kept in the synced settings, so the
  // phone and the computer carry on the same one.
  const onMainChatSession = React.useCallback(
    (sessionId: string) => {
      if (plugin.settings.mainChatSessionId === sessionId) return;
      plugin.settings.mainChatSessionId = sessionId;
      void plugin.saveSettings();
    },
    [plugin]
  );
  const sessionManager = useSessionManager({
    gatewayUrl: plugin.settings.gatewayUrl,
    model: plugin.settings.model,
    agent: plugin.settings.defaultAgent,
    autoGenerateTitles: plugin.settings.autoGenerateTitles,
    askFirst: plugin.settings.askFirst,
    permissionMode: plugin.settings.permissionMode,
    settingsVersion,
    mainChat: mainChatOn(plugin.settings),
    mainChatSessionId: plugin.settings.mainChatSessionId || "",
    onMainChatSession,
  });

  return (
    <div className="hyo-app" ref={rootRef}>
      <ChatPanel sessionManager={sessionManager} plugin={plugin} app={app} isShown={isShown} />
    </div>
  );
}
