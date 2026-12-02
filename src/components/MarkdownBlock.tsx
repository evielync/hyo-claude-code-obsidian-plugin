import React, { useRef, useEffect } from "react";
import { MarkdownRenderer, Component, type App } from "obsidian";
import { openChatLink } from "../open-chat-link";
import { transformScreenBlocks } from "../voice/voice-persona";

interface MarkdownBlockProps {
  app: App;
  content: string;
  sourcePath?: string;
}

// Claude 4.7's adaptive thinking sometimes emits <thinking>...</thinking>
// tags inline in text responses instead of using extended thinking blocks.
// Strip them so they don't leak into the rendered message.
export function stripInlineThinkingTags(text: string): string {
  return text
    .replace(/<thinking>[\s\S]*?<\/thinking>\s*/g, "")
    .replace(/<thinking>[\s\S]*$/, "");
}

export function MarkdownBlock({ app, content, sourcePath = "" }: MarkdownBlockProps) {
  const ref = useRef<HTMLDivElement>(null);
  const componentRef = useRef<Component | null>(null);

  useEffect(() => {
    componentRef.current = new Component();
    componentRef.current.load();
    return () => {
      componentRef.current?.unload();
    };
  }, []);

  useEffect(() => {
    if (ref.current && content && componentRef.current) {
      ref.current.empty();
      MarkdownRenderer.render(
        app,
        transformScreenBlocks(stripInlineThinkingTags(content)),
        ref.current,
        sourcePath,
        componentRef.current
      ).catch((err: unknown) => {
        console.error("[hyo] Couldn't render markdown", err);
      });
    }
  }, [app, content, sourcePath]);

  // MarkdownRenderer produces link elements but doesn't wire up navigation:
  // inside a custom view Obsidian won't handle the click for us. Catch clicks
  // on links and open the note or web page ourselves.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const handleClick = (evt: MouseEvent) => {
      // Clicks land on elements; check it all the same before reaching in.
      const target = evt.target as Node | null;
      if (!target?.instanceOf(Element)) return;
      const externalLink = target.closest<HTMLElement>("a.external-link");
      if (externalLink) {
        evt.preventDefault();
        openChatLink(externalLink.getAttribute("href") ?? "");
        return;
      }

      const link = target.closest<HTMLElement>("a.internal-link");
      if (!link) return;

      evt.preventDefault();
      const linktext =
        link.getAttribute("data-href") ?? link.getAttribute("href") ?? "";
      if (!linktext) return;

      const newLeaf = evt.metaKey || evt.ctrlKey;
      app.workspace.openLinkText(linktext, sourcePath, newLeaf).catch((err: unknown) => {
        console.error("[hyo] Couldn't open link", linktext, err);
      });
    };

    el.addEventListener("click", handleClick);
    return () => el.removeEventListener("click", handleClick);
  }, [app, sourcePath]);

  return <div ref={ref} className="hyo-markdown-body" />;
}
