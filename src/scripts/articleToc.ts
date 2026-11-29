const STORAGE_KEY = "toc-collapsed";
const HEADING_SELECTOR = ".prose h2, .prose h3";
const NARROW_QUERY = "(max-width: 1535px)";
const MOBILE_QUERY = "(max-width: 720px)";

// 标题里带了分段链接的 # 号,生成目录文字时要先去掉。
function headingText(heading: HTMLElement) {
  const clone = heading.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(".heading-anchor")
    .forEach((anchor) => anchor.remove());
  return clone.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

// 与分段链接保持一致:地址里的分段去掉末尾斜杠,如 /slug#标题。
function sectionUrl(heading: HTMLElement) {
  const { origin, pathname } = window.location;
  const path = pathname === "/" ? pathname : pathname.replace(/\/+$/, "");
  return `${origin}${path}#${heading.id}`;
}

function initArticleToc() {
  const root = document.querySelector<HTMLElement>("[data-post-toc]");
  const nav = document.querySelector<HTMLElement>("[data-post-toc-nav]");
  const toggle = document.querySelector<HTMLButtonElement>(
    "[data-post-toc-toggle]",
  );
  if (!root || !nav || !toggle || root.dataset.tocReady === "true") return;

  root.dataset.tocReady = "true";

  const headings = Array.from(
    document.querySelectorAll<HTMLElement>(HEADING_SELECTOR),
  ).filter(
    (heading) =>
      heading.id !== "" &&
      !heading.closest(".post-comments, .post-license, .post-toc"),
  );

  // 目录状态要跨页面保留,但空目录不能留下一列空白。
  document.documentElement.classList.remove("toc-empty");
  if (headings.length < 2) {
    root.hidden = true;
    document.documentElement.classList.add("toc-empty");
    return;
  }
  root.hidden = false;

  const controller = new AbortController();
  const { signal } = controller;
  const links = new Map<HTMLElement, HTMLAnchorElement>();
  const list = document.createElement("ol");
  list.className = "post-toc-list";
  nav.append(list);

  // 目录按标题层级排成树:h2 是一级节点,h3 挂在最近的一级节点下面。
  let group: HTMLLIElement | null = null;
  let branch: HTMLOListElement | null = null;

  for (const heading of headings) {
    const isH3 = heading.tagName === "H3";
    const nested = isH3 && group !== null;
    const item = document.createElement("li");
    item.className = `post-toc-item post-toc-item-h${nested ? 3 : 2}`;

    const link = document.createElement("a");
    link.href = `#${encodeURIComponent(heading.id)}`;
    link.textContent = headingText(heading);
    link.addEventListener(
      "click",
      (event) => {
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
        goToHeading(heading);
      },
      { signal },
    );
    links.set(heading, link);
    item.append(link);

    if (nested) {
      if (!branch) {
        branch = document.createElement("ol");
        branch.className = "post-toc-sublist";
        group?.append(branch);
      }
      branch.append(item);
    } else {
      group = item;
      branch = null;
      list.append(item);
    }
  }

  const setCollapsed = (collapsed: boolean, persist = true) => {
    document.documentElement.classList.toggle("toc-collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.setAttribute("aria-label", collapsed ? "展开目录" : "收起目录");
    toggle.title = collapsed ? "展开目录" : "收起目录";
    if (persist) {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    }
  };

  function goToHeading(heading: HTMLElement) {
    const narrow = window.matchMedia(NARROW_QUERY).matches;
    // 窄屏目录在正文上方,跳转前先收起,避免内容被目录顶下去。
    if (
      narrow &&
      !document.documentElement.classList.contains("toc-collapsed")
    ) {
      setCollapsed(true, false);
    }
    const url = sectionUrl(heading);
    if (url !== window.location.href) {
      window.history.replaceState(window.history.state, "", url);
    }
    heading.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    });
  }

  let activeHeading: HTMLElement | null = null;

  const setActive = (heading: HTMLElement | null) => {
    if (heading === activeHeading) return;
    if (activeHeading) {
      links.get(activeHeading)?.removeAttribute("aria-current");
    }
    activeHeading = heading;
    const link = heading ? links.get(heading) : undefined;
    if (!link) return;

    link.setAttribute("aria-current", "true");
    if (nav.scrollHeight <= nav.clientHeight) return;

    const navRect = nav.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    if (linkRect.top < navRect.top) {
      nav.scrollTop -= navRect.top - linkRect.top + 8;
    } else if (linkRect.bottom > navRect.bottom) {
      nav.scrollTop += linkRect.bottom - navRect.bottom + 8;
    }
  };

  const computeActive = () => {
    const offset = window.matchMedia(MOBILE_QUERY).matches ? 76 : 24;
    let current: HTMLElement | null = null;
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top - offset <= 0) {
        current = heading;
      } else {
        break;
      }
    }

    const atBottom =
      window.innerHeight + window.scrollY >=
      document.documentElement.scrollHeight - 4;
    setActive(atBottom ? headings[headings.length - 1] : current);
  };

  let frame = 0;
  const onScroll = () => {
    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      computeActive();
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true, signal });
  window.addEventListener("resize", onScroll, { passive: true, signal });

  toggle.addEventListener("click", () => {
    setCollapsed(!document.documentElement.classList.contains("toc-collapsed"));
  });

  const stored = window.localStorage.getItem(STORAGE_KEY);
  setCollapsed(
    stored === null ? window.matchMedia(NARROW_QUERY).matches : stored === "1",
    false,
  );

  computeActive();

  document.addEventListener("astro:before-swap", () => controller.abort(), {
    signal,
  });
}

if (typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initArticleToc, {
      once: true,
    });
  } else {
    initArticleToc();
  }

  document.addEventListener("astro:page-load", initArticleToc);
}
