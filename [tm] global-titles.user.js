'use strict';

const titleEl = document.querySelector(`title`);

const LENGTH_VAL = '10px';
const BTN_LENGTH_VAL = '30px';
const SMALL_BTN_LENGTH_VAL = '10px';
const FONT_SIZE = '12px';
const LINE_CLAMP_N = 3;
const graphics = {
  expand:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="#e3e3e3"><path d="M5,19V13H7v4h4v2H5Zm12-8V7H13V5h6v6H17Z"/></svg>',
  collapse:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="#e3e3e3"><path d="M11,13v6H9V15H5V13h6Zm4-8V9h4v2H13V5h2Z"/></svg>',
  title:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="#e3e3e3"><path d="M8.6,17.75V8.6h-3V7h7.7V8.6h-3v9.15H8.6ZM17.2,18q-1.1,0-1.72-0.64T14.85,15.6V11.55H13.5V10.1h1.35V7.93H16.5V10.1h1.85v1.45H16.5v3.7q0,0.57 0.26,0.9q0.26,0.33 0.71,0.33q0.22,0 0.46-0.09t0.46-0.24v1.63q-0.25,0.13-0.55,0.18T17.2,18Z"/></svg>',
  url: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="#e3e3e3"><path d="M11,17H7q-2.07,0-3.54-1.46T2,12Q2,9.92 3.46,8.46T7,7h4V9H7Q5.75,9 4.88,9.88T4,12t0.88,2.13T7,15h4v2ZM8,13V11h8v2H8Zm5,4V15h4q1.25,0 2.13-0.88T20,12T19.13,9.88T17,9H13V7h4q2.07,0 3.54,1.46T22,12t-1.46,3.54T17,17H13Z"/></svg>',
  openInNew:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="#e3e3e3"><path d="M8,18q-0.82,0-1.41-0.59T6,16V4Q6,3.17 6.59,2.59T8,2H20q0.83,0 1.41,0.59T22,4V16q0,0.82-0.59,1.41T20,18H8Zm0-2H20V8H13V4H8V16ZM8,4V16V4ZM6,22V20H8v2H6ZM4,6H2Q2,5.18 2.59,4.59T4,4V6Zm6,16V20h2v2H10Zm4,0V20h2v2H14ZM4,20v2q-0.82,0-1.41-0.59T2,20H4ZM2,18V16H4v2H2Zm0-4V12H4v2H2Zm0-4V8H4v2H2ZM18,20h2q0,0.82-0.59,1.41T18,22V20Z"/></svg>',
  browsers:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="#e3e3e3"><path d="M4 3h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6v2h3v2H7v-2h3v-2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 2v12h16V5H4Zm2 2h12v2H6V7Z"/></svg>',
};

const CONTENT_LINE_CLAMP_CSS =
  LINE_CLAMP_N > 0
    ? `
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: ${LINE_CLAMP_N};
        line-clamp: ${LINE_CLAMP_N};
      `
    : `
        display: block;
      `;

function colorToRgbValues(color) {
  const value = (color || '').trim();

  if (!value) {
    return { r: 120, g: 144, b: 255 };
  }

  const rgbMatch = value.match(/\d+/g);
  if (rgbMatch && rgbMatch.length >= 3) {
    return {
      r: Number(rgbMatch[0]),
      g: Number(rgbMatch[1]),
      b: Number(rgbMatch[2]),
    };
  }

  // Support hex colors such as #RGB, #RRGGBB, #RGBA, #RRGGBBAA.
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    const hexToNum = pair => Number.parseInt(pair, 16);

    if (hex.length === 3 || hex.length === 4) {
      return {
        r: hexToNum(hex[0] + hex[0]),
        g: hexToNum(hex[1] + hex[1]),
        b: hexToNum(hex[2] + hex[2]),
      };
    }

    if (hex.length === 6 || hex.length === 8) {
      return {
        r: hexToNum(hex.slice(0, 2)),
        g: hexToNum(hex.slice(2, 4)),
        b: hexToNum(hex.slice(4, 6)),
      };
    }
  }

  return { r: 120, g: 144, b: 255 };
}

function applyAccentColor(color) {
  const { r, g, b } = colorToRgbValues(color);
  const contrast = r * 0.299 + g * 0.587 + b * 0.114;

  document.documentElement.style.setProperty(
    '--global-title-accent-rgb',
    `${r}, ${g}, ${b}`,
  );
  document.documentElement.style.setProperty(
    '--global-title-accent-color',
    `rgb(${r}, ${g}, ${b})`,
  );
  document.documentElement.style.setProperty(
    '--global-title-accent-soft',
    `rgba(${r}, ${g}, ${b}, 0.2)`,
  );
  document.documentElement.style.setProperty(
    '--global-title-accent-strong',
    `rgba(${r}, ${g}, ${b}, 0.9)`,
  );
  document.documentElement.style.setProperty(
    '--global-title-accent-ink',
    contrast > 176 ? '#0d1117' : '#f6f8ff',
  );
}

function isUsableAccentColor(color) {
  if (!color) return false;

  const normalized = color.toLowerCase().replace(/\s+/g, '');
  return normalized !== '#000000' && normalized !== 'rgb(0,0,0)';
}

async function resolveAccentColor() {
  try {
    const faviconColor = await getAccentColorFromFavicon();
    if (isUsableAccentColor(faviconColor)) {
      return faviconColor;
    }
  } catch (error) {
    console.warn('Failed to read favicon accent color:', error);
  }

  try {
    const pageAccentColor = getAccentColor();
    if (isUsableAccentColor(pageAccentColor)) {
      return pageAccentColor;
    }
  } catch (error) {
    console.warn('Failed to infer accent color from page styles:', error);
  }

  return '#7588ff';
}

const accentColor = await resolveAccentColor();

applyAccentColor(accentColor);

GM_addStyle(/* css */ `
    :root {
      --global-title-accent-rgb: 118, 136, 255;
      --global-title-accent-color: rgb(var(--global-title-accent-rgb));
      --global-title-accent-soft: rgba(var(--global-title-accent-rgb), 0.2);
      --global-title-accent-strong: rgba(var(--global-title-accent-rgb), 0.9);
      --global-title-accent-ink: #edf3ff;
    }

    #cdx-main-cnt {
      --shadow-1: rgba(0, 0, 0, 0.32);
      --shadow-2: rgba(var(--global-title-accent-rgb), 0.28);

      z-index: 2147483647;
      position: fixed;
      right: ${LENGTH_VAL};
      bottom: ${LENGTH_VAL};
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 4px;
      border-radius: 16px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: linear-gradient(
        135deg,
        rgba(12, 15, 22, 0.82) 0%,
        rgba(20, 22, 30, 0.9) 100%
      );
      box-shadow:
        0 16px 40px var(--shadow-1),
        0 0 0 1px rgba(255, 255, 255, 0.06) inset,
        0 0 24px var(--shadow-2);
      backdrop-filter: blur(16px) saturate(1.2);
      -webkit-backdrop-filter: blur(16px) saturate(1.2);
      font-family:
        -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu,
        Cantarell, sans-serif;
      transition:
        transform 180ms ease,
        box-shadow 180ms ease,
        opacity 180ms ease;
      user-select: none;

      &:hover {
        box-shadow:
          0 18px 42px var(--shadow-1),
          0 0 0 1px rgba(255, 255, 255, 0.08) inset,
          0 0 28px var(--shadow-2);
        transform: translateY(-1px);
      }

      &.is-collapsed {
        .button {
          width: ${SMALL_BTN_LENGTH_VAL};
          height: ${SMALL_BTN_LENGTH_VAL};
        }
        #cdx-content, .button:not(#btn-toggle) {
          display: none;
          max-width: 0;
          opacity: 0;
          padding-left: 0;
          padding-right: 0;
          margin-right: -2px;
        }
      }

      #cdx-content, #cdx-content > * {
        min-width: 0;
        max-width: min(34vw, 420px);
        padding: 3px 6px 3px 2px;
        color: rgba(255, 255, 255, 0.92);
        font-size: ${FONT_SIZE};
        font-weight: 600;
        letter-spacing: 0.12px;
        line-height: 1.3;
        white-space: normal;
        word-break: break-word;
        overflow: hidden;
        text-overflow: ellipsis;
        ${CONTENT_LINE_CLAMP_CSS}
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.28);
        transition:
          max-width 180ms ease,
          opacity 180ms ease,
          padding 180ms ease;

        &.is-updating {
          animation: content-refresh 240ms ease;
        }
      }

      #btns-cnt {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }

      .button {
        width: ${BTN_LENGTH_VAL};
        height: ${BTN_LENGTH_VAL};
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        padding: 0;
        background: linear-gradient(
          135deg,
          rgba(var(--global-title-accent-rgb), 0.92) 0%,
          rgba(var(--global-title-accent-rgb), 0.7) 100%
        );
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.18),
          0 6px 16px rgba(var(--global-title-accent-rgb), 0.25);
        color: var(--global-title-accent-ink);
        font-weight: 700;
        font-size: ${FONT_SIZE};
        line-height: 1;
        cursor: pointer;
        transition:
          transform 160ms ease,
          box-shadow 160ms ease,
          filter 160ms ease;

        &:hover {
          transform: translateY(-1px) scale(1.02);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.22),
            0 10px 18px rgba(var(--global-title-accent-rgb), 0.32);
          filter: brightness(1.05);
        }

        &:active {
          transform: translateY(0) scale(0.98);
        }

        &:focus-visible {
          outline: 2px solid rgba(var(--global-title-accent-rgb), 0.9);
          outline-offset: 2px;
        }
      }

      #btn-toggle {
        background: linear-gradient(
          135deg,
          rgba(120, 128, 144, 0.96) 0%,
          rgba(86, 92, 107, 0.9) 100%
        );
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.14),
          0 6px 16px rgba(0, 0, 0, 0.2);
        color: rgba(255, 255, 255, 0.94);
      }

      .browser-popover {
        position: absolute;
        right: 0;
        bottom: calc(100% + 10px);
        max-height: min(70vh, 480px);
        overflow-y: auto;
        box-sizing: border-box;
        padding: 12px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 14px;
        background: rgba(16, 19, 27, 0.97);
        box-shadow:
          0 16px 40px rgba(0, 0, 0, 0.38),
          0 0 24px var(--shadow-2);
        color: rgba(255, 255, 255, 0.92);
        font-size: ${FONT_SIZE};
        user-select: text;

        &[hidden] {
          display: none;
        }

        h2 {
          margin: 0 0 7px;
          color: rgba(255, 255, 255, 0.72);
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.06em;
          text-transform: uppercase;
        }

        .browser-popover__section + .browser-popover__section {
          margin-top: 12px;
        }

        .browser-popover__actions {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
        }

        .browser-popover__action {
          max-width: fit-content;
          width: 100%;
          min-height: 34px;
          height: auto;
          justify-content: flex-start;
          padding: 7px 9px;
          border-radius: 8px;
          text-align: left;
        }

        .browser-popover__hint {
          margin: 10px 0 0;
          color: rgba(255, 255, 255, 0.62);
          font-size: 11px;
          line-height: 1.4;
        }
      }

      @media (max-width: 640px) {
        max-width: calc(100vw - 16px);

        #cdx-content {
          max-width: min(52vw, 260px);
        }
      }
    }

    @keyframes content-refresh {
      0% {
        opacity: 0.45;
        transform: translateY(2px);
      }

      100% {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `);

// #region Main ui and its Buttons

const mainCntEl = generateElements(
  `
    <div id="cdx-main-cnt" aria-live="polite">
      <div id="btns-cnt">
      </div>
      <div id="cdx-content">
        <div id="title"></div>
        <a id="url"></a>
      </div>
    </div>
  `,
  document.documentElement,
);

function addButton(graphic, id, ariaLabel, onClick) {
  const btnsCntEl = mainCntEl.querySelector('#btns-cnt');
  const newBtn = generateElements(
    `<button
      id="${id}"
      class="button"
      type="button"
      aria-label="${ariaLabel}"
    >
      ${graphic}
    </button>`,
    btnsCntEl,
  );
  newBtn.addEventListener('click', onClick);
  return newBtn;
}

const toggleBtn = addButton(
  graphics.collapse,
  'btn-toggle',
  'Collapse title panel',
  () => {
    setCollapseState(!mainCntEl.classList.contains('is-collapsed'));
  },
);
addButton(graphics.url, 'btn-copy-url', 'Copy page URL', async () => {
  GM_setClipboard(window.location.href);
});
addButton(graphics.title, 'btn-copy-title', 'Copy page title', () => {
  GM_setClipboard(document.title);
});
addButton(graphics.openInNew, 'btn-open-in-new', 'Open page in new tab', () => {
  window.open(window.location.href, '_blank', 'noopener,noreferrer');
});
const browserPopoverBtn = addButton(
  graphics.browsers,
  'btn-browser-options',
  'Open browser options',
  () => setBrowserPopoverState(browserPopoverEl.hidden),
);
browserPopoverBtn.setAttribute('aria-controls', 'browser-options-popover');
browserPopoverBtn.setAttribute('aria-expanded', 'false');
browserPopoverBtn.title = 'Open in another browser or profile';

const titleCntEl = mainCntEl.querySelector('#title');
const urlCntEl = mainCntEl.querySelector('#url');
const copyTitleBtn = mainCntEl.querySelector('#btn-copy-title');

//#endregion

// #region popover ui and its buttons

const browserPopoverEl = generateElements(
  `
    <div
      id="browser-options-popover"
      class="browser-popover"
      role="group"
      aria-label="Open this page in another browser or profile"
      hidden
    >
      <section class="browser-popover__section" aria-labelledby="profile-options-heading">
        <h2 id="profile-options-heading">Browser profiles</h2>
        <div class="browser-popover__actions">
          <button class="button browser-popover__action" type="button" data-target-profile="profile-1" title="Connect this button to a browser profile">Profile 1</button>
          <button class="button browser-popover__action" type="button" data-target-profile="profile-2" title="Connect this button to a browser profile">Profile 2</button>
        </div>
      </section>
      <section class="browser-popover__section" aria-labelledby="other-browsers-heading">
        <h2 id="other-browsers-heading">Other browsers</h2>
        <div class="browser-popover__actions">
          <button class="button browser-popover__action" type="button" data-target-browser="chrome" title="Connect this button to Chrome">Chrome</button>
          <button class="button browser-popover__action" type="button" data-target-browser="firefox" title="Connect this button to Firefox">Firefox</button>
          <button class="button browser-popover__action" type="button" data-target-browser="edge" title="Connect this button to Microsoft Edge">Microsoft Edge</button>
          <button class="button browser-popover__action" type="button" data-target-browser="brave" title="Connect this button to Brave">Brave</button>
          <button class="button browser-popover__action" type="button" data-target-browser="safari" title="Connect this button to Safari">Safari</button>
        </div>
      </section>
    </div>
  `,
  mainCntEl,
);

function addPopoverButton() {}

/**
 * Shows or hides the browser options popover and updates its trigger state.
 *
 * @param {boolean} isOpen - Whether the popover should be visible.
 * @returns {void}
 * @example
 * ```js
 * setBrowserPopoverState(true);
 * ```
 */
const setBrowserPopoverState = isOpen => {
  browserPopoverEl.hidden = !isOpen;
  browserPopoverBtn.setAttribute('aria-expanded', String(isOpen));
};

document.addEventListener('click', event => {
  if (!mainCntEl.contains(event.target)) setBrowserPopoverState(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !browserPopoverEl.hidden) {
    setBrowserPopoverState(false);
    browserPopoverBtn.focus();
  }
});

//#endregion

const setCollapseState = isCollapsed => {
  mainCntEl.classList.toggle('is-collapsed', isCollapsed);
  if (isCollapsed) setBrowserPopoverState(false);
  toggleBtn.replaceChildren();
  generateElements(
    isCollapsed ? graphics.expand : graphics.collapse,
    toggleBtn,
  );
  toggleBtn.title = isCollapsed ? 'Expand title panel' : 'Collapse title panel';
};

setCollapseState(false);

const triggerContentUpdateAnimation = () => {
  titleCntEl.classList.remove('is-updating');
  // Force a reflow so the animation reliably re-triggers on rapid updates.
  void titleCntEl.offsetWidth;
  titleCntEl.classList.add('is-updating');
};

let observer = new MutationObserver(main);
observer.observe(titleEl, { childList: true, subtree: true });
window.addEventListener('urlchange', main);
main();

function main() {
  const title = document.title;
  if (!titleCntEl) return;
  titleCntEl.textContent = title;
  titleCntEl.title = title;
  urlCntEl.textContent = window.location.href;
  urlCntEl.title = window.location.href;
  urlCntEl.href = window.location.href;
  triggerContentUpdateAnimation();
}
