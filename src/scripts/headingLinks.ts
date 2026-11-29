import { copyText } from "./clipboard";

const RESET_DELAY = 1600;
const HEADING_SELECTOR =
  ".prose h2, .prose h3, .prose h4, .prose h5, .prose h6";

function sectionUrl(heading: HTMLElement) {
  const { origin, pathname } = window.location;
  // 站点以 /slug/ 形式发布,分段链接去掉末尾斜杠,变成 /slug#标题。
  const path = pathname === "/" ? pathname : pathname.replace(/\/+$/, "");
  return `${origin}${path}#${heading.id}`;
}

function setCopied(link: HTMLAnchorElement, copied: boolean) {
  link.dataset.copied = String(copied);
  link.setAttribute("aria-label", copied ? "本节链接已复制" : "复制本节链接");
  link.setAttribute("title", copied ? "已复制" : "复制本节链接");
}

async function copySectionUrl(link: HTMLAnchorElement, url: string) {
  try {
    await copyText(url);
    setCopied(link, true);
  } catch {
    link.setAttribute("title", "复制失败");
    window.setTimeout(() => setCopied(link, false), RESET_DELAY);
    return;
  }

  window.setTimeout(() => setCopied(link, false), RESET_DELAY);
}

function goToSection(heading: HTMLElement, link: HTMLAnchorElement) {
  const url = sectionUrl(heading);
  window.history.replaceState(window.history.state, "", url);
  heading.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
    block: "start",
  });
  void copySectionUrl(link, url);
}

function createHeadingLink(heading: HTMLElement) {
  const text = heading.textContent?.trim() ?? "";
  const link = document.createElement("a");

  link.className = "heading-anchor";
  link.href = `#${encodeURIComponent(heading.id)}`;
  link.textContent = "#";
  link.setAttribute(
    "aria-label",
    text ? `复制「${text}」的链接` : "复制本节链接",
  );
  link.title = "复制本节链接";

  link.addEventListener("click", (event) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    goToSection(heading, link);
  });

  return link;
}

function normalizeSectionHash() {
  const hash = window.location.hash.slice(1);
  if (!hash) return;

  let id = hash;
  try {
    id = decodeURIComponent(hash);
  } catch {
    // 保持原始 hash,下面按原样查找标题。
  }

  const heading = document.getElementById(id);
  if (!heading?.matches(HEADING_SELECTOR)) return;

  const url = sectionUrl(heading);
  if (url !== window.location.href) {
    window.history.replaceState(window.history.state, "", url);
  }
}

export function initHeadingLinks() {
  document
    .querySelectorAll<HTMLElement>(HEADING_SELECTOR)
    .forEach((heading) => {
      if (!heading.id || heading.dataset.headingLink === "true") return;

      heading.dataset.headingLink = "true";
      heading.append(createHeadingLink(heading));
    });

  normalizeSectionHash();
}

if (typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHeadingLinks, {
      once: true,
    });
  } else {
    initHeadingLinks();
  }

  document.addEventListener("astro:page-load", initHeadingLinks);
}
