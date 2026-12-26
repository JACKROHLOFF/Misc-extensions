(() => {
  const STORAGE_KEY = "displayMode";
  const DEFAULT_MODE = "always";
  const ROOT_ATTR = "data-gdfn-mode";
  const TITLE_ATTR = "data-gdfn-title";
  const ROW_HEIGHT_ATTR = "data-gdfn-row-height";
  const MENU_POSITION_ATTR = "data-gdfn-menu-position";
  const WRAP_CLASS = "gdfn-wrap";
  const CARD_CLASS = "gdfn-card";

  const DOCS_CARD = "docs-homescreen-grid-item";
  const DOCS_TITLE = "docs-homescreen-grid-item-title";
  const DOCS_META = "docs-homescreen-grid-item-metadata-container";

  let displayMode = DEFAULT_MODE;
  let scanTimer = 0;
  let alignmentTimer = 0;
  let activeHoverCard = null;
  let cleanedOnce = false;

  const { calculateMenuPosition, groupItemsIntoRows } = globalThis.GDFNLayout || {};

  function setRootMode(mode) {
    document.documentElement.setAttribute(ROOT_ATTR, mode);
  }

  function isInTemplates(el) {
    return Boolean(
      el.closest(".docs-homescreen-templates") ||
        el.closest(".docs-hs-tmp") ||
        el.closest(".docs-homescreen-templates-templateview")
    );
  }

  function cleanName(raw) {
    if (!raw) return "";
    let name = String(raw).replace(/\s+/g, " ").trim();
    // aria-label is often "Filename Google Docs" or "Filename.docx Word".
    name = name
      .replace(
        /\s+(?:(?:Google|Microsoft)\s+)?(?:Docs?|Sheets?|Slides?|Forms?|Drawings?|Drive|Word|Excel|PowerPoint)\s*$/i,
        ""
      )
      .replace(/\s*[·•|]\s*(Modified|Opened|Google).*$/i, "")
      .replace(/\s+(Modified|Opened)\s+.*$/i, "")
      .trim();
    return name;
  }

  function resolveFullName(el) {
    const sources = [
      el.getAttribute("title"),
      el.getAttribute("aria-label"),
      el.getAttribute("data-tooltip"),
      el.getAttribute("data-name"),
      el.textContent,
    ];
    let fallback = "";
    for (const raw of sources) {
      const name = cleanName(raw);
      if (!name) continue;
      if (!/(?:…|\.\.\.)$/.test(name)) return name;
      if (name.length > fallback.length) fallback = name;
    }
    return fallback;
  }

  function ensureFullText(titleEl) {
    const full = resolveFullName(titleEl);
    if (!full) return;
    const visible = (titleEl.textContent || "").replace(/\s+/g, " ").trim();
    if (visible === full) return;

    if (titleEl.childElementCount === 0) {
      titleEl.textContent = full;
      return;
    }
    const textNode = [...titleEl.childNodes].find(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent && n.textContent.trim()
    );
    if (textNode) textNode.textContent = full;
    else titleEl.textContent = full;
  }

  function clearManagedStyles(el, includePositioning = false) {
    const props = [
      "height",
      "min-height",
      "max-height",
      "display",
      "flex",
      "flex-direction",
      "align-items",
      "align-self",
      "box-sizing",
      "white-space",
      "overflow",
      "text-overflow",
      "overflow-wrap",
      "word-break",
      "max-width",
      "-webkit-line-clamp",
      "line-clamp",
      "width",
      "margin-top",
      "padding-top",
      "padding-bottom",
    ];
    if (includePositioning) {
      props.push("position", "top", "bottom", "left", "right", "transform");
    }
    props.forEach((prop) => el.style.removeProperty(prop));
  }

  function clearRowHeights() {
    document.querySelectorAll(`[${ROW_HEIGHT_ATTR}]`).forEach((meta) => {
      if (!(meta instanceof HTMLElement)) return;
      meta.style.removeProperty("height");
      meta.removeAttribute(ROW_HEIGHT_ATTR);
    });
  }

  function clearMenuPositions() {
    document.querySelectorAll(`[${MENU_POSITION_ATTR}]`).forEach((menu) => {
      if (!(menu instanceof HTMLElement)) return;
      menu.style.removeProperty("top");
      menu.style.removeProperty("bottom");
      menu.style.removeProperty("left");
      menu.style.removeProperty("right");
      menu.removeAttribute(MENU_POSITION_ATTR);
    });
  }

  /** Strip leftover hacks from older builds so wrapped titles are not clipped. */
  function cleanupLegacyArtifacts() {
    const legacyAttrs =
      "[data-gdfn-footer], [data-gdfn-overflow], [data-gdfn-title-reserve], [data-gdfn-time], [data-gdfn-meta-row], [data-gdfn-stretch]";

    document.querySelectorAll(legacyAttrs).forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      clearManagedStyles(el, true);
      el.removeAttribute("data-gdfn-footer");
      el.removeAttribute("data-gdfn-overflow");
      el.removeAttribute("data-gdfn-title-reserve");
      el.removeAttribute("data-gdfn-time");
      el.removeAttribute("data-gdfn-meta-row");
      el.removeAttribute("data-gdfn-stretch");
    });

    // Older builds left height locks on metadata strips without attrs.
    document.querySelectorAll(`.${DOCS_META}`).forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      el.style.removeProperty("height");
      el.style.removeProperty("min-height");
      el.style.removeProperty("max-height");
      el.style.removeProperty("overflow");
      el.style.removeProperty("display");
      el.style.removeProperty("flex");
      el.style.removeProperty("flex-direction");
      el.style.removeProperty("align-items");
    });

    clearRowHeights();
    clearMenuPositions();

    document
      .querySelectorAll(".docs-homescreen-grid-metadata-row > .docs-homescreen-item-overflow")
      .forEach((overflow) => {
        const meta = overflow.closest(`.${DOCS_META}`);
        if (meta) meta.appendChild(overflow);
      });

    document.querySelectorAll(".gdfn-equalized").forEach((el) => {
      el.classList.remove("gdfn-equalized");
      if (el instanceof HTMLElement) {
        el.style.removeProperty("min-height");
        el.style.removeProperty("height");
        el.style.removeProperty("display");
      }
    });

    // Clear wrap marks on every template descendant an older build may have tagged.
    document
      .querySelectorAll(`[${TITLE_ATTR}], .${WRAP_CLASS}, .gdfn-title, .${CARD_CLASS}`)
      .forEach((el) => {
        if (!(el instanceof HTMLElement) || !isInTemplates(el)) return;
        clearManagedStyles(el, true);
        el.removeAttribute(TITLE_ATTR);
        el.classList.remove(WRAP_CLASS, "gdfn-title", CARD_CLASS);
      });
  }

  function cardForTitle(titleEl) {
    const docsCard = titleEl.closest(`.${DOCS_CARD}`);
    if (docsCard) return docsCard;
    if (!location.hostname.includes("drive.google.com")) return null;
    return titleEl.closest('[role="option"], [role="listitem"]');
  }

  function findTitleElements() {
    const results = [];

    document.querySelectorAll(`.${DOCS_CARD} .${DOCS_TITLE}`).forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      if (isInTemplates(el)) return;
      results.push(el);
    });

    // Drive home / search cards when not on Docs grid.
    if (location.hostname.includes("drive.google.com")) {
      document.querySelectorAll('[role="option"] span, [role="listitem"] span').forEach((el) => {
        if (!(el instanceof HTMLElement)) return;
        if (isInTemplates(el)) return;
        if (el.classList.contains(DOCS_TITLE) || el.closest(`.${DOCS_CARD}`)) return;
        if (el.childElementCount > 0) return;
        if (el.hasAttribute(TITLE_ATTR)) {
          results.push(el);
          return;
        }
        const style = window.getComputedStyle(el);
        const truncated =
          style.textOverflow === "ellipsis" ||
          (style.whiteSpace === "nowrap" &&
            (style.overflow === "hidden" || style.overflowX === "hidden")) ||
          el.scrollWidth > el.clientWidth + 1;
        if (!truncated) return;
        const text = (el.textContent || "").trim();
        if (text.length < 2 || text.length > 220) return;
        results.push(el);
      });
    }

    return results;
  }

  function applyWrapStyles(el, on) {
    if (!(el instanceof HTMLElement)) return;
    const props = [
      ["white-space", "normal"],
      ["overflow", "visible"],
      ["text-overflow", "clip"],
      ["overflow-wrap", "anywhere"],
      ["word-break", "break-word"],
      ["max-width", "100%"],
      ["height", "auto"],
      ["max-height", "none"],
      ["display", "block"],
      ["-webkit-line-clamp", "unset"],
      ["line-clamp", "unset"],
    ];
    for (const [prop, value] of props) {
      if (on) el.style.setProperty(prop, value, "important");
      else el.style.removeProperty(prop);
    }
  }

  function loosenMetaClip(titleEl, on) {
    const meta = titleEl.closest(`.${DOCS_META}`);
    if (!(meta instanceof HTMLElement)) return;
    if (on) {
      // Let the strip reveal the title before its row receives a shared height.
      meta.style.setProperty("overflow", "visible", "important");
      meta.style.setProperty("max-height", "none", "important");
      meta.style.removeProperty("min-height");
    } else {
      meta.style.removeProperty("overflow");
      meta.style.removeProperty("max-height");
    }
  }

  function setWrapped(titleEl, on) {
    if (isInTemplates(titleEl)) {
      applyWrapStyles(titleEl, false);
      loosenMetaClip(titleEl, false);
      titleEl.classList.remove(WRAP_CLASS, "gdfn-title");
      titleEl.removeAttribute(TITLE_ATTR);
      return;
    }

    titleEl.classList.toggle(WRAP_CLASS, on);
    titleEl.classList.add("gdfn-title");
    applyWrapStyles(titleEl, on);
    loosenMetaClip(titleEl, on);

    const card = cardForTitle(titleEl);
    if (card) {
      card.classList.add(CARD_CLASS);
      card.classList.toggle(WRAP_CLASS, on);
    }
  }

  function clearAllWraps() {
    document.querySelectorAll(`[${TITLE_ATTR}]`).forEach((el) => {
      if (el instanceof HTMLElement) setWrapped(el, false);
    });
    document.querySelectorAll(`.${CARD_CLASS}`).forEach((card) => {
      card.classList.remove(WRAP_CLASS, CARD_CLASS);
    });
    clearRowHeights();
    clearMenuPositions();
    activeHoverCard = null;
  }

  function docsCardGroups() {
    const groups = new Map();

    document.querySelectorAll(`.${DOCS_CARD}`).forEach((card) => {
      if (!(card instanceof HTMLElement) || isInTemplates(card)) return;
      const title = card.querySelector(`.${DOCS_TITLE}[${TITLE_ATTR}]`);
      const meta = card.querySelector(`.${DOCS_META}`);
      if (!(title instanceof HTMLElement) || !(meta instanceof HTMLElement)) return;

      const rect = card.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const section = card.closest(".docs-homescreen-item-section") || card.parentElement;
      if (!section) return;
      if (!groups.has(section)) groups.set(section, []);
      groups.get(section).push({ card, meta, left: rect.left });
    });

    return groups.values();
  }

  function equalizeDocsRows() {
    clearRowHeights();
    clearMenuPositions();
    if (typeof groupItemsIntoRows !== "function") return;
    if (displayMode === "hover" && !activeHoverCard) return;

    for (const cards of docsCardGroups()) {
      const rows = groupItemsIntoRows(cards, (item) => item.left);

      for (const row of rows) {
        if (
          displayMode === "hover" &&
          !row.some(({ card }) => card === activeHoverCard)
        ) {
          continue;
        }
        if (row.length < 2) continue;
        const sharedHeight = Math.ceil(
          Math.max(...row.map(({ meta }) => meta.getBoundingClientRect().height))
        );
        if (!Number.isFinite(sharedHeight) || sharedHeight <= 0) continue;

        row.forEach(({ meta }) => {
          meta.setAttribute(ROW_HEIGHT_ATTR, "1");
          meta.style.setProperty("height", `${sharedHeight}px`, "important");
        });
      }
    }

    positionDocsMenus();
  }

  function visibleDateRight(row) {
    const date = row.querySelector(".docs-homescreen-grid-item-time");
    if (date instanceof HTMLElement) {
      const rect = date.getBoundingClientRect();
      if (rect.width > 0) return rect.right;
    }

    const time = row.querySelector(".docs-homescreen-grid-item-time-container");
    if (!(time instanceof HTMLElement)) return row.getBoundingClientRect().right;

    const range = document.createRange();
    range.selectNodeContents(time);
    const rect = range.getBoundingClientRect();
    range.detach?.();
    return rect.width > 0 ? rect.right : time.getBoundingClientRect().right;
  }

  function positionDocsMenus() {
    if (typeof calculateMenuPosition !== "function") return;

    document.querySelectorAll(`.${DOCS_CARD}`).forEach((card) => {
      if (!(card instanceof HTMLElement) || isInTemplates(card)) return;
      const meta = card.querySelector(`.${DOCS_META}`);
      const row = card.querySelector(".docs-homescreen-grid-metadata-row");
      const menu = card.querySelector(".docs-homescreen-item-overflow");
      if (
        !(meta instanceof HTMLElement) ||
        !(row instanceof HTMLElement) ||
        !(menu instanceof HTMLElement)
      ) {
        return;
      }

      const shouldPosition =
        displayMode === "always" ||
        card === activeHoverCard ||
        meta.hasAttribute(ROW_HEIGHT_ATTR);
      if (!shouldPosition) return;

      const metaRect = meta.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      if (metaRect.width <= 0 || rowRect.height <= 0) return;

      const position = calculateMenuPosition({
        metaLeft: metaRect.left,
        metaTop: metaRect.top,
        metaWidth: metaRect.width,
        anchorRight: visibleDateRight(row),
        rowTop: rowRect.top,
        rowHeight: rowRect.height,
        menuWidth: menuRect.width || 28,
        menuHeight: menuRect.height || 28,
      });

      menu.setAttribute(MENU_POSITION_ATTR, "1");
      menu.style.setProperty("top", `${position.top}px`, "important");
      menu.style.setProperty("bottom", "auto", "important");
      menu.style.setProperty("left", `${position.left}px`, "important");
      menu.style.setProperty("right", "auto", "important");
    });
  }

  function scheduleAlignment() {
    window.clearTimeout(alignmentTimer);
    alignmentTimer = window.setTimeout(equalizeDocsRows, 0);
  }

  function processTitles() {
    if (!cleanedOnce) {
      cleanupLegacyArtifacts();
      cleanedOnce = true;
    }

    const titles = findTitleElements();
    const currentTitles = new Set(titles);
    document.querySelectorAll(`[${TITLE_ATTR}]`).forEach((titleEl) => {
      if (!(titleEl instanceof HTMLElement) || currentTitles.has(titleEl)) return;
      const card = cardForTitle(titleEl);
      setWrapped(titleEl, false);
      titleEl.removeAttribute(TITLE_ATTR);
      titleEl.classList.remove("gdfn-title", WRAP_CLASS);
      if (card && !card.querySelector(`[${TITLE_ATTR}]`)) {
        card.classList.remove(CARD_CLASS, WRAP_CLASS);
      }
    });

    for (const titleEl of titles) {
      titleEl.setAttribute(TITLE_ATTR, "1");
      ensureFullText(titleEl);

      const card = cardForTitle(titleEl);
      if (card) card.classList.add(CARD_CLASS);

      if (displayMode === "always") {
        setWrapped(titleEl, true);
      } else if (card && card.classList.contains(WRAP_CLASS)) {
        setWrapped(titleEl, true);
      } else {
        setWrapped(titleEl, false);
      }
    }
    scheduleAlignment();
  }

  function scheduleScan() {
    window.clearTimeout(scanTimer);
    scanTimer = window.setTimeout(() => processTitles(), 120);
  }

  function applyMode(mode) {
    displayMode = mode === "hover" ? "hover" : "always";
    setRootMode(displayMode);
    clearAllWraps();
    cleanupLegacyArtifacts();
    cleanedOnce = true;
    processTitles();
  }

  function cardFromEventTarget(target) {
    if (!(target instanceof Element)) return null;
    if (isInTemplates(target)) return null;
    const titled = target.closest(`[${TITLE_ATTR}], .${DOCS_TITLE}`);
    if (titled) return titled.closest(`.${DOCS_CARD}, .${CARD_CLASS}`);
    return target.closest(`.${DOCS_CARD}, .${CARD_CLASS}`);
  }

  function onPointerOver(event) {
    if (displayMode !== "hover") return;
    const card = cardFromEventTarget(event.target);
    if (!card || card === activeHoverCard) return;

    if (activeHoverCard) {
      activeHoverCard.classList.remove(WRAP_CLASS);
      activeHoverCard.querySelectorAll(`[${TITLE_ATTR}]`).forEach((t) => setWrapped(t, false));
    }

    activeHoverCard = card;
    card.classList.add(WRAP_CLASS);
    card.querySelectorAll(`[${TITLE_ATTR}]`).forEach((t) => setWrapped(t, true));
    scheduleAlignment();
  }

  function onPointerOut(event) {
    if (displayMode !== "hover" || !activeHoverCard) return;
    const related = event.relatedTarget;
    if (related instanceof Node && activeHoverCard.contains(related)) return;

    activeHoverCard.classList.remove(WRAP_CLASS);
    activeHoverCard.querySelectorAll(`[${TITLE_ATTR}]`).forEach((t) => setWrapped(t, false));
    activeHoverCard = null;
    scheduleAlignment();
  }

  function loadSettings() {
    try {
      chrome.storage.sync.get({ [STORAGE_KEY]: DEFAULT_MODE }, (result) => {
        if (chrome.runtime.lastError) {
          applyMode(DEFAULT_MODE);
          return;
        }
        applyMode(result[STORAGE_KEY] || DEFAULT_MODE);
      });
    } catch {
      applyMode(DEFAULT_MODE);
    }
  }

  function watchStorage() {
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "sync" || !changes[STORAGE_KEY]) return;
        applyMode(changes[STORAGE_KEY].newValue || DEFAULT_MODE);
      });
    } catch {
      // ignore
    }
  }

  function watchDom() {
    const observer = new MutationObserver(() => scheduleScan());
    observer.observe(document.documentElement, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["title", "aria-label"],
    });
  }

  function watchPageWidth() {
    if (typeof ResizeObserver !== "function") return;
    let lastWidth = Math.round(document.documentElement.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect?.width || 0);
      if (!width || width === lastWidth) return;
      lastWidth = width;
      scheduleScan();
    });
    observer.observe(document.documentElement);
  }

  setRootMode(DEFAULT_MODE);
  document.addEventListener("mouseover", onPointerOver, true);
  document.addEventListener("mouseout", onPointerOut, true);
  loadSettings();
  watchStorage();
  watchDom();
  watchPageWidth();
  window.addEventListener("resize", scheduleScan, { passive: true });
  if (document.fonts?.ready) document.fonts.ready.then(scheduleScan);
  scheduleScan();
})();
