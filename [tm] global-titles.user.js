'use strict';

const titleEl = document.querySelector(`head title`);
if (!titleEl) {
  console.log('No title element found in', document, '. Exiting script.');
  return;
}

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
  main: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="#e3e3e3"><path d="M12,17h2V7H10V9h2v8ZM5,21q-0.83,0-1.41-0.59T3,19V5Q3,4.17 3.59,3.59T5,3H19q0.83,0 1.41,0.59T21,5V19q0,0.82-0.59,1.41T19,21H5Zm0-2H19V5H5V19ZM5,5V19V5Z"/></svg>',
  private:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="#e3e3e3"><path d="M9,17h6V15H11V13h2q0.83,0 1.41-0.59T15,11V9q0-0.83-0.59-1.41T13,7H9V9h4v2H11q-0.82,0-1.41,0.59Q9,12.18 9,13v4ZM5,21q-0.83,0-1.41-0.59T3,19V5Q3,4.17 3.59,3.59T5,3H19q0.83,0 1.41,0.59T21,5V19q0,0.82-0.59,1.41T19,21H5Zm0-2H19V5H5V19ZM5,5V19V5Z"/></svg>',
  firefox:
    '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><title>firefox</title><path fill="currentColor" d="M504.048 987.288c-215.78 0-386.89-126.3-465.782-306.357c-87.697-200.147-17.683-521.252 138.959-662.986l-6.097 156.546c8.164-9.882 67.73-12.561 77.453.105c31.885-61.772 136.332-108.113 220.25-109.595c-31.945 26.522-105.735 124.029-99.119 174.06c40.665 12.516 103.146 13.079 135.984 15.301c9.958 5.477 8.399 39.996-11.841 67.826c-26.407 36.313-97.068 49.037-97.068 49.037l8.255 105.653l-77.525-37.466c-25.128 63.237 35.209 119.914 97.917 109.186c68.926-11.793 93.463-56.786 141.913-53.975s67.447 29.354 61.052 54.574c-7.578 29.891-59.923 25.082-59.923 25.082c-43.82 69.865-102.32 100.261-197.361 92.19c144.26 119.076 338.109 10.923 387.239-86.49s6.431-241.501-43.041-282.588c58.224 24.922 98.508 50.963 119.421 107.063c11.498-124.9-46.205-266.608-148.991-349.612c193.178 56.003 311.039 205.701 314.342 444.666c3.304 238.964-211.469 487.779-496.037 487.779z"/></svg>',
  chrome:
    '<svg xmlns="http://www.w3.org/2000/svg" width="1792" height="1792" viewBox="0 0 1792 1792"><path fill="currentColor" d="M893 0q240-2 451 120q232 134 352 372l-742-39q-160-9-294 74.5T475 757L199 333Q327 174 510 87.5T893 0M146 405l337 663q72 143 211 217t293 45l-230 451q-212-33-385-157.5t-272.5-316T0 896q0-267 146-491m1586 169q58 150 59.5 310.5t-48.5 306t-153 272t-246 209.5q-230 133-498 119l405-623q88-131 82.5-290.5T1227 600zm-836 20q125 0 213.5 88.5T1198 896t-88.5 213.5T896 1198t-213.5-88.5T594 896t88.5-213.5T896 594"/></svg>',
  edge: '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><path fill="currentColor" d="M120.1 37.44C161.1 12.23 207.7-.775 255 .002C423 .002 512 123.8 512 219.5c-.1 32.7-13 63.9-35.9 87.2c-22.9 23.2-54 36.5-86.7 37c-75.2 0-91.5-23.1-91.5-32c0-3.8 1.2-6.2 4.8-9.4l1-1.2l.4-1.6c10.5-11.5 15.9-26.2 15.9-41.6c0-78.7-82.2-142.7-184-142.7c-37.54-.3-74.54 8.9-107.52 26.9c27-57.52 82.72-97.6 91.32-103.82c.8-.55.3-.84.3-.84m15.6 318.06c-1.4 30 4.6 60 16.4 87.2c13.6 26.4 32.7 51 56.5 69.3c-59.5-11.5-111.49-43.9-149.4-89.3C21.12 376.3 0 318.4 0 257.9c0-51.2 62.4-94.4 136-94.4c36.6-.6 72.4 10.9 101.8 32.7l-3.6 1.2c-51.5 17.6-98.5 90.7-98.5 158.1M469.8 400l-.7.1c-11.8 18.8-25.9 35.1-42.2 49.5c-30.8 28-68.1 45.5-108.8 49.9c-18.6.3-36.8-3.2-53.8-11.4c-25.6-10.3-47.1-30-61.6-53c-14.4-23.9-21.1-51.7-19-79.6c-.6-20.1 5.4-40.3 15-58.2c13.9 33.1 37.5 61.3 67.6 80.8s65.5 29.5 101.4 28.6c31 .3 62.1-6.7 90.2-20.5l1.9-.9c3.9-2.3 7.7-3.9 11.6 0c4.5 4.9 1.8 9.2-1.2 14c-.2.2-.3.5-.4.7"/></svg>',
  vivaldi:
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21.648 6.808q-3.702 6.421-7.408 12.836c-.397.777-1.366 1.301-2.24 1.356c-.962.102-1.7-.402-2.154-1.254c-1.563-2.684-3.106-5.374-4.66-8.064c-.943-1.633-1.891-3.266-2.83-4.905a2.47 2.47 0 0 1-.06-2.45A2.49 2.49 0 0 1 4.381 3.02a2.39 2.39 0 0 1 2.287 1.281c.697 1.19 2.043 3.83 2.55 4.682A3.92 3.92 0 0 0 12.5 11c2.126.133 3.974-.95 4.21-3.058c0-.164.228-3.178.846-3.962c.619-.784 1.64-1.155 2.606-.893a2.48 2.48 0 0 1 1.814 2.062a2.57 2.57 0 0 1-.343 1.674"/></svg>',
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

GmAddStyle(/* css */ `
    :root {
      --global-title-accent-rgb: 118, 136, 255;
      --global-title-accent-color: rgb(var(--global-title-accent-rgb));
      --global-title-accent-soft: rgba(var(--global-title-accent-rgb), 0.2);
      --global-title-accent-strong: rgba(var(--global-title-accent-rgb), 0.9);
      --global-title-accent-ink: #edf3ff;
    }

    #cdx-main-cnt {
      anchor-name: --cdx-main-toolbar;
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

      svg {
        width: 100%;
        height: 100%;
      }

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

        width: fit-content;
        min-width: 180px;
        max-height: 80vh; /* Limits height to 80% of the viewport */
        overflow-y: auto;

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

        .browser-popover__actions {
          display: flex;
          flex-wrap: balance;
          gap: 5px;
        }

        .browser-popover__action {
          max-width: ${BTN_LENGTH_VAL};
          max-height: ${BTN_LENGTH_VAL};
          width: 100%;
          min-height: 34px;
          height: auto;
          justify-content: flex-start;
          padding: 2px;
          border-radius: 8px;
          text-align: left;
        }
        .browser-popover__heading {
          display: none;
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

    @supports (position-area: block-start) {
      #cdx-main-cnt .browser-popover {

        display: flex;
        gap: 5px;

        position-anchor: --cdx-main-toolbar;
        position-area: block-start;
        align-self: end;
        left: 0;
        justify-self: start;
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
        <h2 id="profile-options-heading" class="browser-popover__heading">Browser profiles</h2>
        <div id="profile-options-actions" class="browser-popover__actions"></div>
      </section>
      <section class="browser-popover__section" aria-labelledby="other-browsers-heading">
        <h2 id="other-browsers-heading" class="browser-popover__heading">Other browsers</h2>
        <div id="other-browsers-actions" class="browser-popover__actions"></div>
      </section>
    </div>
  `,
  mainCntEl,
);

/**
 * Adds a profile or browser option button to the popover.
 *
 * @param {HTMLElement} parentEl - The action container for the button.
 * @param {string} graphic - The button's visible graphic.
 * @param {'profile'|'browser'} targetType - The target category for the data attribute.
 * @param {string} targetName - The target identifier stored on the button.
 * @returns {HTMLButtonElement} The created button.
 * @example
 * ```js
 * addPopoverButton(profileActionsEl, 'Profile 1', 'profile', 'profile-1');
 * ```
 */
function addPopoverButton(parentEl, graphic, targetType, targetName) {
  const newBtn = generateElements(
    `<button class="button browser-popover__action" type="button">
      ${graphic}
    </button>`,
    parentEl,
  );
  newBtn.setAttribute(`data-target-${targetType}`, targetName);
  newBtn.title =
    targetType === 'profile'
      ? 'Connect this button to a browser profile'
      : `Connect this button to ___`;
  newBtn.addEventListener('click', async () => {
    let browserName;
    const params = new URLSearchParams();
    if (targetType === 'profile') {
      browserName = await detectBrowserName();
      params.set('profile', targetName);
    }
    if (targetType === 'browser') {
      browserName = targetName;
    }

    params.set('url', window.location.href);
    // URLSearchParams encodes spaces as "+", but the AHK decoder expects %20
    const query = params.toString().replace(/\+/g, '%20');
    const final = `cdx-ahk-protocol://${browserName}/?${query}`;
    location.replace(final);

    const closeAfter = closeAfterCheckEl.checked;
    console.log(closeAfter);
    if (closeAfter) {
      window.close();
    }
    return;
    const targetAttr = `data-target-${targetType}`;
    const targetValue = newBtn.getAttribute(targetAttr);
    if (!targetValue) return;
  });
  return newBtn;
}

closeAfterCheckEl = generateElements(
  `
  <input
    id="close-tab-checkbox" type="checkbox" value="yes"
    title="Close current tab after opening in another browser"
  >
  `,
  browserPopoverEl,
);
const profileActionsEl = browserPopoverEl.querySelector(
  '#profile-options-actions',
);
addPopoverButton(profileActionsEl, graphics.main, 'profile', 'Default');
addPopoverButton(profileActionsEl, graphics.private, 'profile', 'Profile 1');

const otherBrowserActionsEl = browserPopoverEl.querySelector(
  '#other-browsers-actions',
);
addPopoverButton(otherBrowserActionsEl, graphics.chrome, 'browser', 'chrome');
addPopoverButton(otherBrowserActionsEl, graphics.firefox, 'browser', 'firefox');
addPopoverButton(otherBrowserActionsEl, graphics.edge, 'browser', 'edge');
addPopoverButton(otherBrowserActionsEl, graphics.vivaldi, 'browser', 'vivaldi');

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

setCollapseState(isInIframe() ? true : false);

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
