/**
 * Decide whether a link in a chat message can be opened, and return the URL
 * to open. Agents write these links, so only safe kinds are handed to the
 * system: a file:// URL is limited to HTML pages because the system would
 * otherwise launch whatever the path points at, including an application.
 */
export function chatLinkTarget(href: string, isDesktop: boolean): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") {
    return url.href;
  }
  if (url.protocol === "file:" && isDesktop && /\.html?$/i.test(url.pathname)) {
    return url.href;
  }
  return null;
}
