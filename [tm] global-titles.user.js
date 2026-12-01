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

const mainCntEl = generateElements(
  `
    <div id="cdx-main-cnt" aria-live="polite">
      <div id="btns-cnt">
        <button id="btn-copy-title" class="button" type="button" aria-label="Copy page title">T</button>
        <button id="btn-copy-url" class="button" type="button" aria-label="Copy page URL">U</button>
        <button id="btn-open-in-new" class="button" type="button" aria-label="Open page in new tab">↗</button>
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

addButton()

const toggleBtn = addButton(
  graphics.collapse,
  'btn-toggle',
  'Collapse title panel',
  () => {
    setCollapseState(!mainCntEl.classList.contains('is-collapsed'));
  },
);

const titleCntEl = mainCntEl.querySelector('#title');
const urlCntEl = mainCntEl.querySelector('#url');
const copyTitleBtn = mainCntEl.querySelector('#btn-copy-title');
const copyUrlBtn = mainCntEl.querySelector('#btn-copy-url');

const setCollapseState = isCollapsed => {
  mainCntEl.classList.toggle('is-collapsed', isCollapsed);
  toggleBtn.replaceChildren();
  generateElements(
    isCollapsed ? graphics.expand : graphics.collapse,
    toggleBtn,
  );
  toggleBtn.title = isCollapsed ? 'Expand title panel' : 'Collapse title panel';
};

toggleBtn.addEventListener('click', () => {});

const copyText = async value => {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch (error) {
    try {
      GM_setClipboard(value);
      return true;
    } catch (clipboardError) {
      console.warn('Failed to copy text:', clipboardError);
      return false;
    }
  }
};

copyTitleBtn.addEventListener('click', async () => {
  const copied = await copyText(document.title);
  if (copied) {
    copyTitleBtn.textContent = '✓';
    setTimeout(() => {
      copyTitleBtn.textContent = 'T';
    }, 900);
  }
});

copyUrlBtn.addEventListener('click', async () => {
  const copied = await copyText(window.location.href);
  if (copied) {
    copyUrlBtn.textContent = '✓';
    setTimeout(() => {
      copyUrlBtn.textContent = 'U';
    }, 900);
  }
});

mainCntEl.querySelector('#btn-open-in-new').addEventListener('click', () => {
  window.open(window.location.href, '_blank', 'noopener,noreferrer');
});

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
