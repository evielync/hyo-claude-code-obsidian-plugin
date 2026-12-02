import { Notice, Platform } from "obsidian";
import { chatLinkTarget } from "./chat-link-target";
import { electron } from "./platform/node";

/** Open a web or HTML link from a chat message in the person's browser. */
export function openChatLink(href: string): void {
  const url = chatLinkTarget(href, Platform.isDesktopApp);
  if (!url) {
    new Notice("Hyo can't open this link on this device.");
    return;
  }
  const fallback = () => {
    window.open(url, "_blank");
  };
  if (!Platform.isDesktopApp) {
    fallback();
    return;
  }
  try {
    electron().shell.openExternal(url).catch(fallback);
  } catch {
    fallback();
  }
}
