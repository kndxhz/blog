type JinrishiciResult = {
  data?: {
    content?: string;
    origin?: {
      dynasty?: string;
      author?: string;
      title?: string;
      content?: string[];
      translate?: string[];
    };
  };
};

type JinrishiciApi = {
  load: (
    onSuccess: (result: JinrishiciResult) => void,
    onError?: () => void,
  ) => void;
};

declare global {
  interface Window {
    jinrishici?: JinrishiciApi;
  }
}

function readText<T extends Element>(selector: string) {
  return document.querySelector<T>(selector);
}

function loadHomeHitokoto() {
  const content = readText<HTMLElement>("#hitokoto-content");
  const source = readText<HTMLElement>("#hitokoto-source");
  const detailOrigin = readText<HTMLElement>("#hitokoto-detail-origin");
  const detailContent = readText<HTMLPreElement>("#hitokoto-detail-content");
  const detailTranslate = readText<HTMLElement>("#hitokoto-detail-translate");

  if (!content || !source || !window.jinrishici) return;

  window.jinrishici.load(
    (result) => {
      const data = result.data;
      const origin = data?.origin;
      if (!data || !origin?.title || !origin?.author || !origin?.dynasty)
        return;

      content.textContent = data.content ?? "";
      source.textContent = `【${origin.dynasty}】${origin.author}《${origin.title}》`;
      if (detailOrigin) {
        detailOrigin.textContent = `【${origin.dynasty}】${origin.author}《${origin.title}》`;
      }
      if (detailContent) {
        detailContent.textContent =
          origin.content?.join("\n") ?? data.content ?? "";
      }
      if (detailTranslate) {
        detailTranslate.textContent = origin.translate?.length
          ? origin.translate.join("\n")
          : "暂无译文";
      }
    },
    () => {
      source.textContent = "今日诗词暂时不可用";
    },
  );
}

// 展开面板与触发按钮之间的间距,和样式里的 top 偏移保持一致。
const PANEL_GAP = 12;
// 按钮右侧与面板之间的间距,和样式里的 left 偏移保持一致。
const PANEL_SIDE_GAP = 16;
const PANEL_MIN_HEIGHT = 96;
const PANEL_MAX_HEIGHT = 384;
const PANEL_CLOSE_DELAY = 240;
const PHONE_QUERY = "(max-width: 720px)";

// 决定面板展开方向与高度:按钮右侧空间足够时贴在右边展开(与最初布局一致),
// 否则改为从按钮下方展开;两种方向都把高度限制在视口剩余空间内,
// 这样非 16:9、窗口很矮时也不会溢出视口,长诗词改为面板内滚动。
// 窄屏(≤720px)改用样式里的底部浮层,不依赖这里的计算。
function syncPanelPlacement(wrap: HTMLElement, detail: HTMLElement) {
  if (window.matchMedia(PHONE_QUERY).matches) {
    delete detail.dataset.side;
    detail.style.removeProperty("--hitokoto-panel-max");
    return;
  }

  const wrapRect = wrap.getBoundingClientRect();
  const fitsRight =
    window.innerWidth - wrapRect.right - PANEL_SIDE_GAP >= detail.offsetWidth;
  const available = fitsRight
    ? window.innerHeight - wrapRect.top - PANEL_GAP
    : window.innerHeight - wrapRect.bottom - PANEL_GAP;

  detail.dataset.side = fitsRight ? "right" : "below";
  detail.style.setProperty(
    "--hitokoto-panel-max",
    `${Math.max(
      PANEL_MIN_HEIGHT,
      Math.round(Math.min(PANEL_MAX_HEIGHT, available)),
    )}px`,
  );
}

function initHitokotoDetail() {
  const trigger = document.querySelector<HTMLButtonElement>(".home-hitokoto");
  const detail = document.querySelector<HTMLElement>("#hitokoto-detail");
  const wrap = trigger?.parentElement;
  if (!trigger || !detail || !wrap || trigger.dataset.detailReady === "true")
    return;

  trigger.dataset.detailReady = "true";

  const controller = new AbortController();
  const { signal } = controller;
  let closeTimer = 0;

  detail.hidden = true;
  detail.removeAttribute("data-state");
  detail.setAttribute("aria-hidden", "true");

  const openDetail = () => {
    window.clearTimeout(closeTimer);
    detail.hidden = false;
    syncPanelPlacement(wrap, detail);
    detail.scrollTop = 0;
    detail.setAttribute("aria-hidden", "false");
    trigger.setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => {
      detail.dataset.state = "open";
    });
  };

  const closeDetail = (restoreFocus = false) => {
    const focusInside = detail.contains(document.activeElement);
    window.clearTimeout(closeTimer);
    trigger.setAttribute("aria-expanded", "false");
    detail.dataset.state = "closing";
    detail.setAttribute("aria-hidden", "true");
    closeTimer = window.setTimeout(() => {
      detail.hidden = true;
      detail.removeAttribute("data-state");
    }, PANEL_CLOSE_DELAY);
    if (restoreFocus || focusInside) trigger.focus();
  };

  trigger.addEventListener(
    "click",
    () => {
      if (trigger.getAttribute("aria-expanded") === "true") {
        closeDetail();
        return;
      }
      openDetail();
    },
    { signal },
  );

  // 手机上浮层可能盖住触发按钮,面板内的关闭按钮保证随时可收起。
  detail
    .querySelector<HTMLButtonElement>("[data-hitokoto-close]")
    ?.addEventListener("click", () => closeDetail(true), { signal });

  // 点击面板外部收起,手机上尤其需要:面板盖住文章列表时点一下即可关闭。
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!detail.isConnected) return;
      if (trigger.getAttribute("aria-expanded") !== "true") return;
      const target = event.target as Node | null;
      if (!target || detail.contains(target) || trigger.contains(target))
        return;
      closeDetail();
    },
    { signal },
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      if (trigger.getAttribute("aria-expanded") !== "true") return;
      closeDetail(true);
    },
    { signal },
  );

  // 旋转屏幕、缩放窗口后重新计算展开方向与可用高度。
  const onViewportChange = () => {
    if (trigger.getAttribute("aria-expanded") !== "true") return;
    syncPanelPlacement(wrap, detail);
  };
  window.addEventListener("resize", onViewportChange, { signal });
  window.visualViewport?.addEventListener("resize", onViewportChange, {
    signal,
  });

  document.addEventListener("astro:before-swap", () => controller.abort(), {
    signal,
  });
}

export function initHomePage() {
  const boot = () => {
    if (window.jinrishici) {
      loadHomeHitokoto();
    } else {
      window.setTimeout(boot, 120);
      return;
    }

    initHitokotoDetail();
  };

  boot();
}

if (typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHomePage, { once: true });
  } else {
    initHomePage();
  }

  document.addEventListener("astro:page-load", initHomePage);
}
