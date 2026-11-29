// ClientRouter 会在悬停 / 按下站内链接时,用 <link rel="prefetch"> 预取目标页。
// 如果预取还没完成就点击,这次低优先级的预取会拖住导航:文章页要等预取下载完才打开。
// 所以在按下 / 点击链接时,先把对应的 prefetch link 摘掉:
// - 预取仍在进行 → 请求被取消,导航立即按自己的优先级重新发起;
// - 预取已经完成 → 缓存条目仍然有效,点击依旧直接命中(实测不受影响)。
const PREFETCH_LINK = 'link[rel="prefetch"]';
const EVENTS = ["pointerdown", "touchstart", "mousedown", "click"] as const;

function urlWithoutHash(href: string) {
  return new URL(href, location.href).href.replace(/#.*$/, "");
}

function cancelPrefetch(url: string) {
  for (const link of document.head.querySelectorAll<HTMLLinkElement>(
    PREFETCH_LINK,
  )) {
    if (link.href === url) link.remove();
  }
}

function cancelForAnchor(anchor: HTMLAnchorElement) {
  const url = urlWithoutHash(anchor.href);
  cancelPrefetch(url);
  // 按下时 Astro 的 tap 预取策略可能刚插入 link,等这轮事件派发完再摘一次。
  window.setTimeout(() => cancelPrefetch(url), 0);
}

for (const type of EVENTS) {
  document.addEventListener(
    type,
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || (anchor.target && anchor.target !== "_self")) return;
      if (new URL(anchor.href, location.href).origin !== location.origin)
        return;

      cancelForAnchor(anchor);
    },
    { capture: true, passive: true },
  );
}
