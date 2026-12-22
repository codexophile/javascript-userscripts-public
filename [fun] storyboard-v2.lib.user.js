/* global GM_addStyle, GM_getValue, GM_setValue, GM_setClipboard, GM_xmlhttpRequest, waitFor */

/**
 * @file Storyboard helper for userscripts.
 *
 * Turns video storyboard data (sprite sheets or WebVTT cues with optional
 * `#xywh` crops) into a clickable grid of thumbnail tiles that seek a `<video>` element.
 *
 * Usage (userscript metadata for the consuming script):
 *
 * ```js
 * // @require     file:///C:/path/to/storyboard.lib.js
 * // @grant       GM_addStyle
 * // @grant       GM_getValue
 * // @grant       GM_setValue
 * // @grant       GM_setClipboard
 * // @grant       GM_xmlhttpRequest
 * // @connect     *
 * ```
 *
 * Every GM function is optional: with `@grant none` the helper falls back to
 * plain DOM APIs (image loading then goes through `<img>` instead of
 * `GM_xmlhttpRequest`, so hotlink/CSP-restricted sheets may fail).
 * A selector supplied as `video` uses the shared `waitFor` helper.
 *
 * Public API (top-level, visible to the consuming script):
 * `storyboard`, `parseWebvtt`, `resolveStoryboardLayout`,
 * `formatStoryboardTime`. Everything prefixed `_sb` is private.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Options accepted by {@link storyboard}.
 *
 * @typedef {object} StoryboardOptions
 * @property {Element} parent Element that receives the generated storyboard root.
 * @property {HTMLVideoElement | string | null} [video] Video controlled by the
 *   storyboard, a CSS selector for a video that may be added later, or `null`
 *   for a storyboard without video controls. Selector-based storyboards render
 *   what they can immediately and wait for the video only when needed.
 * @property {readonly string[]} [imageUrls] Sprite-sheet URLs (relative URLs are
 *   resolved against `baseUrl`). Ignored when `webvtt` is given.
 * @property {string | null} [webvtt] WebVTT storyboard text. Cue payloads may
 *   look like `sheet.jpg#xywh=x,y,w,h` or `image.jpg`; without `#xywh`, the
 *   entire image is used. Takes precedence over `imageUrls`.
 * @property {string | null} [baseUrl] Base for relative image URLs. Ideally the
 *   URL the WebVTT file was fetched from. Defaults to `document.baseURI`.
 * @property {number | null} [columns] Columns per sprite sheet (inferred when possible).
 * @property {number | null} [rows] Rows per sprite sheet (inferred when possible).
 * @property {number | null} [interval] Seconds between samples (sprite mode).
 *   Inferred from `totalSlots` and the video duration when omitted.
 * @property {number | null} [totalSlots] Maximum number of tiles to render.
 *   Also used to infer `interval`, `columns` and `rows`.
 * @property {number} [indexOffset=0] Added to a sprite tile's index when computing
 *   its time (`(index + indexOffset) * interval`). Not applied to WebVTT cues.
 * @property {number | null} [tileWidth] Forces the tile width in CSS pixels
 *   (aspect ratio preserved). Default: native width, at least `minTileWidth`.
 * @property {number} [minTileWidth=200] Smallest default tile width in CSS pixels.
 * @property {string | null} [linkUrl] When set, each tile is an `<a>` pointing at
 *   `linkUrl#slot=<index>`. A plain click still seeks the local video (if any);
 *   Ctrl/Shift/Alt/Meta/middle clicks use the link natively.
 * @property {boolean} [controls=true] Render the collapsible control panel.
 * @property {boolean} [hashSeek=true] Seek to `#t=<seconds>` or `#slot=<n>` from
 *   the URL once the video metadata and storyboard layout are available.
 * @property {boolean} [urlTracking=true] Replace the current URL hash with the
 *   current timestamp and storyboard slot while the video plays.
 */

/**
 * A single rendered storyboard tile.
 *
 * @typedef {object} StoryboardTile
 * @property {number} index Global slot index (stable even if an earlier sheet failed).
 * @property {number | null} time Explicit start time in seconds (WebVTT), else `null`.
 * @property {HTMLDivElement} element The `.sb-tile` element.
 * @property {HTMLCanvasElement | null} canvas The thumbnail canvas (`null` while pending or failed).
 * @property {HTMLDivElement} label The timestamp label element.
 * @property {boolean} failed `true` when the tile is an "Image load error" placeholder.
 */

/**
 * Handle returned by {@link storyboard}.
 *
 * @typedef {object} StoryboardHandle
 * @property {HTMLDivElement} root Container holding the panel and the grid.
 * @property {HTMLDivElement} grid The tile grid.
 * @property {readonly StoryboardTile[]} tiles All tiles in slot order.
 * @property {(width: number) => void} setTileWidth Resize all tiles to a CSS pixel width.
 * @property {(factor: number) => void} setScale Resize all tiles to a factor of their native width.
 * @property {(index: number) => void} seekToSlot Seek the video to a slot and play.
 * @property {() => StoryboardTile | null} locateCurrent Scroll to and flash the tile at the current playback time.
 * @property {() => void} destroy Remove the storyboard and its listeners.
 */

/**
 * A parsed WebVTT storyboard cue.
 *
 * @typedef {object} WebvttCue
 * @property {number} startTime Cue start in seconds.
 * @property {number} endTime Cue end in seconds (informational).
 * @property {string} imageUrl Absolute image URL, with a `#xywh` crop fragment removed when present.
 * @property {number} x Crop left edge in image pixels.
 * @property {number} y Crop top edge in image pixels.
 * @property {number | null} width Crop width in image pixels, or `null` to use the full image width.
 * @property {number | null} height Crop height in image pixels, or `null` to use the full image height.
 */

/**
 * Normalized grid layout produced by {@link resolveStoryboardLayout}.
 *
 * @typedef {object} StoryboardLayout
 * @property {number} columns Columns per sprite sheet.
 * @property {number} rows Rows per sprite sheet.
 * @property {number | null} interval Seconds between samples, if known.
 * @property {number | null} totalSlots Total slot count, if known.
 */

/**
 * Raw (unnormalized) inputs for {@link resolveStoryboardLayout}.
 *
 * @typedef {object} StoryboardLayoutInput
 * @property {number | null} [columns] Columns per sheet.
 * @property {number | null} [rows] Rows per sheet.
 * @property {number | null} [interval] Seconds between samples.
 * @property {number | null} [totalSlots] Total slot count.
 * @property {number | null} [imageCount] Number of sprite sheets.
 * @property {number | null} [duration] Video duration in seconds.
 */

/**
 * A rectangle to crop out of a loaded image, plus the slot it represents.
 *
 * @typedef {object} StoryboardCrop
 * @property {number} index Global slot index.
 * @property {number | null} time Explicit time in seconds, or `null`.
 * @property {number} sx Source x.
 * @property {number} sy Source y.
 * @property {number} sw Source width.
 * @property {number} sh Source height.
 */

/**
 * One image to load and the tiles it produces.
 *
 * @typedef {object} StoryboardJob
 * @property {string} url Absolute image URL.
 * @property {Pick<StoryboardCrop, 'index' | 'time'>[]} slots All pre-rendered slots represented by this image.
 * @property {(image: StoryboardImage) => StoryboardCrop[]} crops Produces the crops for a loaded image.
 */

/**
 * A decoded image ready for `drawImage`.
 *
 * @typedef {object} StoryboardImage
 * @property {CanvasImageSource} source Drawable image.
 * @property {number} width Intrinsic width in pixels.
 * @property {number} height Intrinsic height in pixels.
 * @property {() => void} dispose Releases decoded pixel memory.
 */

/**
 * Control panel returned by {@link _sbCreatePanel}.
 *
 * @typedef {object} StoryboardPanel
 * @property {HTMLDetailsElement} element The panel element.
 * @property {(hidden: boolean) => void} setGridHidden Syncs the toggle button label.
 * @property {(available: boolean, squished: boolean) => void} setAspectRatio Syncs the aspect-ratio toggle.
 * @property {(stats: {tiles: number, ms: number, urls: readonly string[]}) => void} setStats Fills the info popover.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Default minimum tile width in CSS pixels.
 * @type {number}
 */
const STORYBOARD_MIN_TILE_WIDTH = 200;

/**
 * Maximum number of images downloaded in parallel.
 * @type {number}
 */
const STORYBOARD_MAX_CONCURRENT_LOADS = 4;

/**
 * Timeout for a single image download in milliseconds.
 * @type {number}
 */
const STORYBOARD_LOAD_TIMEOUT_MS = 30000;

/**
 * Keys used with `GM_getValue` / `GM_setValue` to persist UI state.
 * @type {Readonly<{panelOpen: string}>}
 */
const STORYBOARD_STORAGE_KEYS = Object.freeze({
  panelOpen: 'storyboard.panelOpen',
});

let _sbInfoPopoverSequence = 0;

/**
 * Stylesheet injected once per page. All selectors are prefixed with `sb-`.
 * Tile size is driven by the `--sb-w` / `--sb-h` custom properties on the grid.
 * @type {string}
 */
const STORYBOARD_CSS = `
.sb-root {
  position: relative;
  font: 13px/1.4 system-ui, sans-serif;
  color: #fff
}

.sb-panel {
  display: inline-block;
  margin: 4px;
  padding: 4px 8px;
  background: #111;
  border: 1px solid #444;
  border-radius: 6px
}

.sb-panel>summary {
  cursor: pointer;
  user-select: none
}

.sb-buttons {
  display: flex;
  gap: 4px;
  margin-top: 4px
}

.sb-buttons button {
  cursor: pointer;
  color: #fff;
  background: #222;
  border: 1px solid #555;
  border-radius: 4px;
  padding: 2px 8px;
  font: inherit
}

.sb-buttons button:hover {
  background: #333
}

.sb-info {
  position-area: bottom span-right;
  max-width: min(90vw, 520px);
  max-height: 50vh;
  overflow: auto;
  margin: 4px 0 0;
  padding: 8px;
  background: #111;
  border: 1px solid #555;
  border-radius: 6px
}

.sb-info:popover-open {
  display: block
}

.sb-info::backdrop {
  background: rgba(0, 0, 0, 0.2)
}

.sb-info a {
  display: block;
  color: #8cf;
  word-break: break-all
}

.sb-grid[hidden] {
  display: none
}

.sb-grid {
  display: flex;
  flex-wrap: balance;
  justify-content: space-around;
  gap: 2px;
  padding: 2px
}

.sb-load-status {
  display: flex;
  flex: 0 0 100%;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 18px;
  color: #aaa;
  font-size: 11px
}

.sb-load-status.sb-complete {
  color: #8f8
}

.sb-load-status.sb-failed {
  color: #f88
}

.sb-spinner {
  width: 11px;
  height: 11px;
  border: 2px solid #555;
  border-top-color: #fff;
  border-radius: 50%;
  animation: sb-spin .7s linear infinite
}

@keyframes sb-spin {
  to {
    transform: rotate(360deg)
  }
}

.sb-tile {
  position: relative;
  flex: none;
  box-sizing: content-box;
  width: var(--sb-w, 200px);
  height: var(--sb-h, 113px);
  background: #000;
  border: 1px solid #fff;
  cursor: pointer;
  content-visibility: auto
}

.sb-tile.sb-played {
  border-color: #777;
  filter: saturate(.55);
  opacity: .62
}

.sb-tile.sb-current {
  border-color: #0ff;
  box-shadow: 0 0 0 2px #0ff, 0 0 12px #0ff;
  filter: none;
  opacity: 1;
  z-index: 1
}

.sb-tile canvas,
.sb-tile a {
  display: block;
  width: 100%;
  height: 100%
}

.sb-time {
  position: absolute;
  top: 2px;
  left: 2px;
  padding: 0 4px;
  background: #000;
  color: #fff;
  font: 11px/1.4 system-ui, sans-serif;
  pointer-events: none
}

.sb-time:empty {
  display: none
}

.sb-error {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #f44;
  text-align: center
}

.sb-blink {
  animation: sb-blink .3s ease-in-out 6
}

@keyframes sb-blink {
  50% {
    outline: 4px solid #f5a623;
    outline-offset: -4px
  }
}
`;

/**
 * Whether {@link STORYBOARD_CSS} has already been injected in this page.
 * @type {boolean}
 */
let _sbStylesInjected = false;

/**
 * Thin wrappers around the optional GM APIs with plain-DOM fallbacks.
 * Each member works whether or not the matching `@grant` is present.
 */
const _sbGM = Object.freeze({
  /**
   * Injects a stylesheet.
   * @param {string} css Stylesheet text.
   * @returns {void}
   */
  addStyle(css) {
    if (typeof GM_addStyle === 'function') {
      GmAddStyle(css);
      return;
    }
    const style = document.createElement('style');
    style.textContent = css;
    (document.head || document.documentElement).append(style);
  },

  /**
   * Reads a persisted value.
   * @template T
   * @param {string} key Storage key.
   * @param {T} fallback Value returned when the key is unset or GM is unavailable.
   * @returns {T} The stored value or `fallback`.
   */
  getValue(key, fallback) {
    try {
      return typeof GM_getValue === 'function'
        ? GM_getValue(key, fallback)
        : fallback;
    } catch {
      return fallback;
    }
  },

  /**
   * Persists a value (no-op without `GM_setValue`).
   * @param {string} key Storage key.
   * @param {unknown} value JSON-serializable value.
   * @returns {void}
   */
  setValue(key, value) {
    try {
      if (typeof GM_setValue === 'function') GM_setValue(key, value);
    } catch {
      /* storage is best-effort */
    }
  },

  /**
   * Copies text to the clipboard.
   * @param {string} text Text to copy.
   * @returns {Promise<void>} Resolves once the copy was attempted.
   */
  async copy(text) {
    if (typeof GM_setClipboard === 'function') {
      GM_setClipboard(text, 'text');
      return;
    }
    await navigator.clipboard.writeText(text);
  },

  /**
   * Downloads a URL as a Blob, bypassing CORS/CSP/hotlink restrictions.
   * @param {string} url Absolute URL.
   * @returns {Promise<Blob>} The response body.
   * @throws {Error} When `GM_xmlhttpRequest` is unavailable, the request fails, times out or returns a non-2xx status.
   */
  fetchBlob(url) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('GM_xmlhttpRequest is not granted'));
        return;
      }
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        responseType: 'blob',
        timeout: STORYBOARD_LOAD_TIMEOUT_MS,
        onload: res =>
          res.status >= 200 && res.status < 300
            ? resolve(res.response)
            : reject(new Error(`HTTP ${res.status} for ${url}`)),
        onerror: () => reject(new Error(`Network error for ${url}`)),
        ontimeout: () => reject(new Error(`Timeout for ${url}`)),
      });
    });
  },
});

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

/**
 * Coerces a value to a positive finite number.
 *
 * @param {unknown} value Candidate value (number or numeric string).
 * @returns {number | null} The number, or `null` when missing, zero, negative or non-finite.
 */
function _sbPositive(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Formats seconds as `M:SS` or `H:MM:SS` (fractions are floored).
 *
 * @param {number} seconds Time in seconds.
 * @returns {string} Human-readable timestamp.
 */
function formatStoryboardTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * Parses a WebVTT timestamp (`MM:SS.mmm` or `HH:MM:SS.mmm`, comma allowed),
 * including storyboard timestamps with a redundant trailing `.000` component.
 *
 * @param {string} text Timestamp text.
 * @returns {number | null} Seconds, or `null` when malformed.
 */
function _sbParseTimestamp(text) {
  const timestamp = text.trim().replace(/([.,]\d{3})\.000$/, '$1');
  const parts = timestamp.replace(',', '.').split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map(p => (/^\d+(\.\d+)?$/.test(p) ? Number(p) : NaN));
  if (nums.some(n => !Number.isFinite(n))) return null;
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}

/**
 * Parses WebVTT storyboard cues followed by an image URL, optionally with a
 * `#xywh=x,y,width,height` crop fragment. URLs without that fragment use the
 * full image; its intrinsic dimensions are applied after the image is loaded.
 *
 * Tolerates a BOM, CRLF line endings, cue identifiers and cue settings.
 * Malformed cues and cues with an invalid `xywh` fragment are skipped.
 *
 * @param {string} text Raw WebVTT content.
 * @param {string} [baseUrl] Base for relative image URLs. Defaults to `document.baseURI`.
 * @returns {WebvttCue[]} Parsed cues in source order.
 * @throws {Error} `No valid WebVTT storyboard cues found.` when nothing usable remains.
 * @example
 * ```js
 * const cues = parseWebvtt(
 *   'WEBVTT\n\n00:00:00.000 --> 00:00:10.000\nimage.jpg',
 *   'https://example.com/storyboard.vtt',
 * );
 * // Its crop uses the image's intrinsic dimensions when rendered.
 * ```
 */
function parseWebvtt(text, baseUrl = document.baseURI) {
  const lines = String(text)
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  /** @type {WebvttCue[]} */
  const cues = [];

  for (let i = 0; i < lines.length - 1; i++) {
    const timing = /^\s*(\S+)\s+-->\s+(\S+)/.exec(lines[i]);
    if (!timing) continue;

    const startTime = _sbParseTimestamp(timing[1]);
    const endTime = _sbParseTimestamp(timing[2]);
    const payload = lines[i + 1].trim();
    const hash = payload.indexOf('#');
    if (startTime === null || endTime === null) continue;

    const fragment = hash < 0 ? '' : payload.slice(hash + 1);
    const fragmentParams = new URLSearchParams(fragment);
    const xywh = fragmentParams.get('xywh');
    const hasXywh = xywh !== null;
    const [x, y, width, height] =
      xywh === null
        ? [0, 0, null, null]
        : xywh
            .replace(/^pixel:/, '')
            .split(',')
            .map(Number);
    if (
      xywh !== null &&
      (![x, y, width, height].every(Number.isFinite) ||
        x < 0 ||
        y < 0 ||
        width <= 0 ||
        height <= 0)
    )
      continue;
    try {
      cues.push({
        startTime,
        endTime,
        imageUrl: new URL(hasXywh ? payload.slice(0, hash) : payload, baseUrl)
          .href,
        x,
        y,
        width,
        height,
      });
    } catch {
      /* unresolvable URL: skip the cue */
    }
  }

  if (!cues.length) throw new Error('No valid WebVTT storyboard cues found.');
  return cues;
}

/**
 * Normalizes and completes sprite-sheet layout information.
 *
 * Invalid, zero, negative or non-finite inputs are treated as missing.
 * Derivations: `totalSlots = ceil(duration / interval)`,
 * `interval = duration / totalSlots`, and the missing grid dimension from
 * `ceil(totalSlots / imageCount / otherDimension)`.
 *
 * @param {StoryboardLayoutInput} input Known layout facts.
 * @returns {StoryboardLayout} Completed layout.
 * @throws {Error} When the grid dimensions cannot be determined.
 */
function resolveStoryboardLayout(input) {
  let columns = _sbPositive(input.columns);
  let rows = _sbPositive(input.rows);
  let interval = _sbPositive(input.interval);
  let totalSlots = _sbPositive(input.totalSlots);
  const duration = _sbPositive(input.duration);
  const imageCount = _sbPositive(input.imageCount);

  if (!totalSlots && interval && duration)
    totalSlots = Math.ceil(duration / interval);
  if (!interval && totalSlots && duration) interval = duration / totalSlots;

  const perSheet =
    totalSlots && imageCount ? Math.ceil(totalSlots / imageCount) : null;

  if (!columns && !rows)
    throw new Error('Storyboard needs `columns` and/or `rows`.');
  if (!columns) {
    if (!perSheet)
      throw new Error('Cannot infer `columns`: total slot count is unknown.');
    columns = Math.ceil(perSheet / /** @type {number} */ (rows));
  } else if (!rows) {
    if (!perSheet)
      throw new Error('Cannot infer `rows`: total slot count is unknown.');
    rows = Math.ceil(perSheet / columns);
  }

  return { columns, rows: /** @type {number} */ (rows), interval, totalSlots };
}

/**
 * Splits a loaded sprite sheet into grid cells.
 *
 * @param {StoryboardImage} image Loaded sprite sheet.
 * @param {StoryboardLayout} layout Grid layout.
 * @param {number} firstIndex Global slot index of the sheet's first cell.
 * @param {number | null} limit Exclusive upper bound for slot indexes (`null` = unlimited).
 * @returns {StoryboardCrop[]} Crops in row-major order.
 */
function _sbGridCrops(image, layout, firstIndex, limit) {
  const cw = image.width / layout.columns;
  const ch = image.height / layout.rows;
  /** @type {StoryboardCrop[]} */
  const crops = [];
  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.columns; c++) {
      const index = firstIndex + r * layout.columns + c;
      if (limit && index >= limit) return crops;
      crops.push({ index, time: null, sx: c * cw, sy: r * ch, sw: cw, sh: ch });
    }
  }
  return crops;
}

/**
 * Reads a timestamp and/or storyboard slot from a URL hash or query string.
 *
 * @param {string} [urlString] URL string. Defaults to the current URL.
 * @returns {{time: number | null, slot: number | null}} Parsed seek state.
 * @example
 * const state = _sbSeekState('https://example.test/video#t=12.5&slot=3');
 */
function _sbSeekState(urlString = location.href) {
  const url = new URL(urlString, document.baseURI);
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
  const params = new URLSearchParams(url.search);
  const get = (...names) => {
    for (const name of names) {
      const value = hashParams.get(name) ?? params.get(name);
      if (value !== null) return value;
    }
    return null;
  };
  const timeRaw = get('t', 'time', 'timestamp');
  const slotRaw = get('slot', 'sb-grid', 'sb_grid', 'sbGrid');
  const timeValue = timeRaw === null ? NaN : Number(timeRaw);
  const slotValue = slotRaw === null ? NaN : Number(slotRaw);
  return {
    time: Number.isFinite(timeValue) && timeValue >= 0 ? timeValue : null,
    slot: Number.isInteger(slotValue) && slotValue >= 0 ? slotValue : null,
  };
}

/**
 * Updates selected hash values while preserving all other raw hash segments.
 * Existing hash tokens are kept byte-for-byte, including bare tokens such as
 * `#allow-play`.
 *
 * @param {URL} url URL whose hash should be updated.
 * @param {Map<string, string>} values Hash values to add or replace.
 * @returns {void}
 */
function _sbUpdateHashValues(url, values) {
  const hash = url.hash.replace(/^#/, '');
  const parts = hash ? hash.split('&') : [];
  const updated = [];
  const seen = new Set();
  for (const part of parts) {
    const key = part.split('=', 1)[0];
    if (!values.has(key)) {
      updated.push(part);
      continue;
    }
    if (!seen.has(key)) updated.push(`${key}=${values.get(key)}`);
    seen.add(key);
  }
  for (const [key, value] of values) {
    if (!seen.has(key)) updated.push(`${key}=${value}`);
  }
  url.hash = updated.join('&');
}

/**
 * Writes playback position into the current URL without adding a history entry.
 *
 * @param {number} time Current playback time in seconds.
 * @param {number | null} slot Current storyboard slot, when known.
 * @returns {void}
 */
function _sbUpdateSeekUrl(time, slot) {
  if (!Number.isFinite(time) || time < 0) return;
  const url = new URL(location.href);
  const values = new Map([['t', String(Math.round(time * 10) / 10)]]);
  if (slot !== null) values.set('slot', String(slot));
  _sbUpdateHashValues(url, values);
  history.replaceState(history.state, '', url.href);
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

/**
 * Creates a concurrency limiter for async tasks.
 *
 * @param {number} max Maximum simultaneously running tasks.
 * @returns {<T>(task: () => Promise<T>) => Promise<T>} Function that schedules a task.
 */
function _sbCreateLimiter(max) {
  let active = 0;
  /** @type {Array<() => void>} */
  const queue = [];

  /**
   * Starts queued tasks while capacity remains.
   * @returns {void}
   */
  const pump = () => {
    while (active < max && queue.length) {
      active++;
      /** @type {() => void} */ (queue.shift())();
    }
  };

  return task =>
    new Promise((resolve, reject) => {
      queue.push(() => {
        task()
          .then(resolve, reject)
          .finally(() => {
            active--;
            pump();
          });
      });
      pump();
    });
}

/**
 * Loads an image. Prefers `GM_xmlhttpRequest` + `createImageBitmap` (works across
 * origins, ignores page CSP and hotlink checks) and falls back to `<img>`.
 *
 * @param {string} url Absolute image URL.
 * @returns {Promise<StoryboardImage>} Decoded image.
 * @throws {Error} When both strategies fail.
 */
async function _sbLoadImage(url) {
  if (typeof GM_xmlhttpRequest === 'function') {
    try {
      const bitmap = await createImageBitmap(await _sbGM.fetchBlob(url));
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        dispose: () => bitmap.close(),
      };
    } catch {
      /* fall through to <img> */
    }
  }
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.decoding = 'async';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Image load error: ${url}`));
    el.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    dispose() {},
  };
}

/**
 * Resolves once the video has metadata (duration), immediately if it already does.
 * Never rejects; stays pending if the video never loads.
 *
 * @param {HTMLVideoElement} video Video element.
 * @returns {Promise<void>} Resolves when `readyState >= 1`.
 */
function _sbWhenMetadata(video) {
  return video.readyState >= 1
    ? Promise.resolve()
    : new Promise(resolve =>
        video.addEventListener('loadedmetadata', () => resolve(), {
          once: true,
        }),
      );
}

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------

/**
 * Creates an element with an optional class and text.
 *
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag Tag name.
 * @param {string} [className] Space-separated class names.
 * @param {string} [text] Text content (never parsed as HTML).
 * @returns {HTMLElementTagNameMap[K]} The new element.
 */
function _sbEl(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

/**
 * Creates a tile shell before its image is available.
 *
 * @param {Pick<StoryboardCrop, 'index' | 'time'>} slot Slot represented by the tile.
 * @param {string | null} linkUrl Optional link target base.
 * @returns {StoryboardTile} The pending tile.
 * @example
 * ```js
 * const tile = _sbCreatePendingTile({ index: 0, time: 0 }, null);
 * ```
 */
function _sbCreatePendingTile(slot, linkUrl) {
  const element = _sbEl('div', 'sb-tile sb-pending');
  element.dataset.sbIndex = String(slot.index);
  element.setAttribute('aria-busy', 'true');
  const label = _sbEl('div', 'sb-time');

  if (linkUrl) {
    const url = new URL(linkUrl, document.baseURI);
    _sbUpdateHashValues(url, new Map([['slot', String(slot.index)]]));
    const a = _sbEl('a');
    a.href = url.href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.append(label);
    element.append(a);
  } else {
    element.append(label);
  }

  return {
    index: slot.index,
    time: slot.time,
    element,
    canvas: null,
    label,
    failed: false,
  };
}

/**
 * Draws a loaded crop into an existing tile without replacing its element.
 *
 * @param {StoryboardTile} tile Pending tile to populate.
 * @param {StoryboardCrop} crop Region and slot.
 * @param {StoryboardImage} image Loaded source image.
 * @returns {void}
 * @throws {Error} When no 2D context is available or drawing fails.
 * @example
 * ```js
 * _sbRenderTile(tile, crop, image);
 * ```
 */
function _sbRenderTile(tile, crop, image) {
  const canvas = _sbEl('canvas');
  canvas.width = Math.round(crop.sw);
  canvas.height = Math.round(crop.sh);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.drawImage(
    image.source,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  tile.element.classList.remove('sb-pending', 'sb-error');
  tile.element.removeAttribute('aria-busy');
  const link = tile.element.querySelector('a');
  if (link) link.prepend(canvas);
  else tile.element.prepend(canvas);
  tile.canvas = canvas;
  tile.failed = false;
}

/**
 * Replaces a pending tile's contents with the image-load error message.
 *
 * @param {StoryboardTile} tile Pending tile to mark as failed.
 * @returns {void}
 * @example
 * ```js
 * _sbSetTileError(tile);
 * ```
 */
function _sbSetTileError(tile) {
  tile.element.classList.remove('sb-pending');
  tile.element.classList.add('sb-error');
  tile.element.removeAttribute('aria-busy');
  tile.element.replaceChildren(
    document.createTextNode('Image load error'),
    tile.label,
  );
  tile.canvas = null;
  tile.failed = true;
}

/**
 * Builds the collapsible control panel. Its open state is persisted via GM storage.
 *
 * @param {object} config Panel configuration.
 * @param {(() => void) | null} config.onLocate Locate handler, or `null` to omit the button.
 * @param {() => void} config.onToggleGrid Called when the grid toggle is pressed.
 * @param {() => void} config.onToggleAspect Called when the aspect-ratio toggle is pressed.
 * @param {boolean} config.aspectAvailable Whether the video has a portrait aspect ratio.
 * @param {boolean} config.gridHidden Initial grid visibility state.
 * @returns {StoryboardPanel} The panel and its update hooks.
 */
function _sbCreatePanel({
  onLocate,
  onToggleGrid,
  onToggleAspect,
  aspectAvailable,
  gridHidden,
}) {
  const element = _sbEl('div', 'sb-panel');
  element.open = Boolean(
    _sbGM.getValue(STORYBOARD_STORAGE_KEYS.panelOpen, true),
  );
  element.addEventListener('toggle', () =>
    _sbGM.setValue(STORYBOARD_STORAGE_KEYS.panelOpen, element.open),
  );
  // element.append(_sbEl('summary', '', 'Storyboard'));

  const buttons = _sbEl('div', 'sb-buttons');
  const info = _sbEl('div', 'sb-info');
  info.setAttribute('popover', '');
  let infoId;
  do {
    infoId = `sb-info-${++_sbInfoPopoverSequence}`;
  } while (document.getElementById(infoId));
  info.id = infoId;

  /**
   * Adds a button to the panel.
   * @param {string} text Button label.
   * @param {string} title Tooltip.
   * @param {(() => void) | null} handler Click handler, or `null` for a native control.
   * @returns {HTMLButtonElement} The button.
   */
  const addButton = (text, title, handler) => {
    const b = _sbEl('button', '', text);
    b.type = 'button';
    b.title = title;
    if (handler) b.addEventListener('click', handler);
    buttons.append(b);
    return b;
  };

  if (onLocate)
    addButton('◎', 'Jump to the tile at the current playback time', onLocate);
  const toggle = addButton('', 'Show or hide the thumbnails', onToggleGrid);
  const aspectToggle = addButton('', '', onToggleAspect);
  const infoButton = addButton('ⓘ', 'Source images and render stats', null);
  infoButton.setAttribute('popovertarget', info.id);
  element.append(buttons, info);

  /**
   * Syncs the toggle button label with the grid state.
   * @param {boolean} hidden Whether the grid is hidden.
   * @returns {void}
   */
  const setGridHidden = hidden => {
    toggle.textContent = hidden ? '■' : '▢';
  };
  setGridHidden(gridHidden);

  /**
   * Syncs the aspect-ratio button with the video orientation and grid state.
   * @param {boolean} available Whether the video has a portrait aspect ratio.
   * @param {boolean} squished Whether the grid is currently using that ratio.
   * @returns {void}
   */
  const setAspectRatio = (available, squished) => {
    aspectToggle.disabled = !available;
    aspectToggle.textContent = squished ? '↭' : '↝•↜';
    aspectToggle.title = available
      ? squished
        ? 'Restore the default storyboard aspect ratio'
        : 'Squish thumbnails to match the portrait video aspect ratio'
      : 'Available for portrait videos after video metadata loads';
    aspectToggle.setAttribute('aria-pressed', String(squished));
  };
  setAspectRatio(aspectAvailable, false);

  /**
   * Fills the info popover.
   * @param {{tiles: number, ms: number, urls: readonly string[]}} stats Render statistics.
   * @returns {void}
   */
  const setStats = ({ tiles, ms, urls }) => {
    info.replaceChildren(
      _sbEl(
        'div',
        '',
        `${tiles} tiles · ${urls.length} image(s) · ${Math.round(ms)} ms`,
      ),
    );
    const copy = _sbEl('button', '', 'Copy URLs');
    copy.type = 'button';
    copy.addEventListener('click', () => {
      _sbGM.copy(urls.join('\n')).then(
        () => (copy.textContent = 'Copied ✓'),
        () => (copy.textContent = 'Copy failed'),
      );
    });
    info.append(copy);
    for (const url of urls) {
      const a = _sbEl('a', '', url);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      info.append(a);
    }
  };

  return { element, setGridHidden, setAspectRatio, setStats };
}

/**
 * Injects {@link STORYBOARD_CSS} once per page.
 *
 * @returns {void}
 */
function _sbEnsureStyles() {
  if (_sbStylesInjected) return;
  _sbGM.addStyle(STORYBOARD_CSS);
  _sbStylesInjected = true;
}

// ---------------------------------------------------------------------------
//  MARK: 🔥 Main entry point
// ---------------------------------------------------------------------------

/**
 * Renders a storyboard grid into `options.parent` and resolves once all
 * images have settled. The grid and all slot tiles appear immediately in slot
 * order; each tile is populated or marked as failed when its image settles.
 *
 * Both input modes (sprite sheets, WebVTT cues) go through the same pipeline:
 * build jobs, load each image once (shared sheets are cached and released after
 * their last use), and crop tiles in place. Image failures never reject; they
 * produce red placeholders in every slot for that image, keeping later tiles'
 * indexes stable so they still seek correctly.
 *
 * If a sprite-sheet layout cannot be resolved without the duration, this waits
 * for the selected video's `loadedmetadata` event before building tiles. When
 * `video` is a selector, the storyboard renders using available information
 * first and waits for the video before enabling video-specific behavior.
 *
 * @param {StoryboardOptions} options Storyboard configuration.
 * @returns {Promise<StoryboardHandle>} Handle for resizing, seeking and cleanup.
 * @throws {TypeError} When `options.parent` is not an Element or `video` is not
 *   an HTMLVideoElement, selector, or `null`.
 * @throws {Error} For unresolvable layouts, missing sources or malformed WebVTT.
 *
 * @example
 * const sb = await storyboard({
 *   parent: document.querySelector('#below-player'),
 *   video: 'video',
 *   imageUrls: ['https://cdn.example/sb0.jpg', 'https://cdn.example/sb1.jpg'],
 *   columns: 5,
 *   rows: 5,
 *   interval: 10,
 * });
 * sb.setScale(1.5);
 */
async function storyboardV2(options) {
  const startedAt = performance.now();
  const {
    parent,
    video: videoOption = null,
    imageUrls = [],
    webvtt = null,
    baseUrl = null,
    columns = null,
    rows = null,
    interval: intervalOption = null,
    totalSlots = null,
    indexOffset = 0,
    tileWidth = null,
    minTileWidth = STORYBOARD_MIN_TILE_WIDTH,
    linkUrl = null,
    controls = { enabled: false, attachTo: null, pauseOnLocate: false },
    hashSeek = true,
    urlTracking = true,
  } = options ?? {};
  console.log(parent);
  if (!(parent instanceof Element))
    throw new TypeError('storyboard: `parent` must be an Element');
  let video = null;
  const videoSelector = typeof videoOption === 'string' ? videoOption : null;
  if (videoOption instanceof HTMLVideoElement) {
    video = videoOption;
  } else if (videoOption !== null && typeof videoOption !== 'string') {
    throw new TypeError(
      'storyboard: `video` must be an HTMLVideoElement, CSS selector, or null',
    );
  }

  /**
   * Resolves the video selector once video-specific work is needed.
   * @returns {Promise<HTMLVideoElement | null>} The video, or `null` when omitted.
   */
  const resolveVideo = async () => {
    if (video || !videoSelector) return video;
    console.log('Waiting for video element: ' + videoSelector);
    const element = await waitFor(videoSelector);
    if (!(element instanceof HTMLVideoElement))
      throw new TypeError(
        `storyboard: \`video\` selector must match an HTMLVideoElement: ${videoSelector}`,
      );
    video = element;
    return video;
  };

  _sbEnsureStyles();
  const abort = new AbortController();
  const { signal } = abort;
  const offset = Number(indexOffset) || 0;
  const base = baseUrl || document.baseURI;

  const root = _sbEl('div', 'sb-root');
  const grid = _sbEl('div', 'sb-grid');
  root.append(grid);
  parent.append(root);
  const initialSeekState =
    (video || videoSelector) && hashSeek
      ? _sbSeekState()
      : { time: null, slot: null };
  let initialSeekPending =
    initialSeekState.time !== null || initialSeekState.slot !== null;
  let lastUrlUpdateAt = -Infinity;

  try {
    // ---- 1. Build jobs from whichever source was supplied ----------------
    /** @type {StoryboardJob[]} */
    let jobs;
    /** @type {StoryboardLayout | null} */
    let layout = null;

    if (webvtt) {
      jobs = parseWebvtt(webvtt, base).map((cue, index) => {
        const slot = { index, time: cue.startTime };
        return {
          url: cue.imageUrl,
          slots: [slot],
          crops: image => [
            {
              index,
              time: cue.startTime,
              sx: cue.x,
              sy: cue.y,
              sw: cue.width ?? image.width,
              sh: cue.height ?? image.height,
            },
          ],
        };
      });
    } else {
      const urls = imageUrls.map(u => new URL(u, base).href);
      if (!urls.length)
        throw new Error('storyboard: provide `webvtt` or `imageUrls`');

      /**
       * Resolves the layout from current inputs and the video duration.
       * @returns {StoryboardLayout} Completed layout.
       */
      const resolve = () =>
        resolveStoryboardLayout({
          columns,
          rows,
          interval: intervalOption,
          totalSlots,
          imageCount: urls.length,
          duration: video?.duration,
        });

      try {
        layout = resolve();
      } catch (error) {
        if (!video && videoSelector) await resolveVideo();
        if (!video || video.readyState > 0) throw error;
        await _sbWhenMetadata(video);
        layout = resolve();
      }

      const resolved = layout;
      const perSheet = resolved.columns * resolved.rows;
      const slotLimit = resolved.totalSlots ?? _sbPositive(totalSlots);
      jobs = urls.map((url, sheet) => {
        const firstIndex = sheet * perSheet;
        const slotCount =
          slotLimit === null
            ? perSheet
            : Math.max(0, Math.min(perSheet, slotLimit - firstIndex));
        const slots = Array.from({ length: slotCount }, (_, offset) => ({
          index: firstIndex + offset,
          time: null,
        }));
        return {
          url,
          slots,
          crops: image => _sbGridCrops(image, resolved, firstIndex, limit()),
        };
      });
    }

    /**
     * Exclusive upper bound for slot indexes.
     * @returns {number | null} The limit, or `null` when unlimited.
     */
    function limit() {
      return layout?.totalSlots ?? _sbPositive(totalSlots);
    }

    const max = limit();
    jobs = jobs.filter(
      job => job.slots.length > 0 && (!max || job.slots[0].index < max),
    );

    const loadStatus = _sbEl('div', 'sb-load-status');
    const spinner = _sbEl('span', 'sb-spinner');
    spinner.setAttribute('aria-hidden', 'true');
    const loadText = _sbEl('span');
    loadStatus.append(spinner, loadText);
    grid.append(loadStatus);
    let completedJobs = 0;
    let failedJobs = 0;

    /**
     * Updates the progress indicator at the end of the grid.
     * @returns {void}
     */
    const updateLoadStatus = () => {
      const totalJobs = jobs.length;
      const complete = completedJobs >= totalJobs;
      loadStatus.classList.toggle('sb-complete', complete && !failedJobs);
      loadStatus.classList.toggle('sb-failed', complete && Boolean(failedJobs));
      spinner.hidden = complete;
      loadText.textContent = complete
        ? failedJobs
          ? `Loaded ${completedJobs}/${totalJobs} · ${failedJobs} failed`
          : `All loaded · ${completedJobs}/${totalJobs}`
        : `Loading ${completedJobs}/${totalJobs}`;
    };
    updateLoadStatus();

    // ---- 2. Image cache with reference counting --------------------------
    /** @type {Map<string, Promise<StoryboardImage>>} */
    const cache = new Map();
    /** @type {Map<string, number>} */
    const refs = new Map();
    for (const job of jobs) refs.set(job.url, (refs.get(job.url) ?? 0) + 1);
    const schedule = _sbCreateLimiter(STORYBOARD_MAX_CONCURRENT_LOADS);

    /**
     * Returns the (shared) load promise for an image, starting it if needed.
     * @param {string} url Absolute image URL.
     * @returns {Promise<StoryboardImage>} The decoded image.
     */
    const getImage = url => {
      let promise = cache.get(url);
      if (!promise) {
        promise = schedule(() => _sbLoadImage(url));
        promise.catch(() => {}); // failures are handled where awaited
        cache.set(url, promise);
      }
      return promise;
    };

    /**
     * Drops one reference to an image and frees it after the last use.
     * @param {string} url Absolute image URL.
     * @returns {void}
     */
    const release = url => {
      const left = (refs.get(url) ?? 1) - 1;
      refs.set(url, left);
      if (left > 0) return;
      const promise = cache.get(url);
      cache.delete(url);
      promise?.then(
        img => img.dispose(),
        () => {},
      );
    };

    // ---- 3. Timing, labels, sizing ---------------------------------------
    /** @type {StoryboardTile[]} */
    const tiles = [];
    /** @type {Map<number, StoryboardTile>} */
    const byIndex = new Map();
    /** @type {WeakMap<Element, StoryboardTile>} */
    const byElement = new WeakMap();
    let interval = layout?.interval ?? _sbPositive(intervalOption);
    /** @type {{width: number, height: number} | null} */
    let nativeSize = null;
    let requestedTileWidth = null;
    let squished = false;
    let aspectManuallyToggled = false;

    /**
     * Completes `interval` from the video duration when still unknown.
     * @returns {void}
     */
    const updateInterval = () => {
      const duration = video?.duration;
      const count = layout?.totalSlots ?? tiles.length;
      if (!interval && duration && Number.isFinite(duration) && count)
        interval = duration / count;
    };

    /**
     * Start time of a tile in seconds.
     * @param {StoryboardTile} tile Tile to resolve.
     * @returns {number | null} Seconds, or `null` when not yet known.
     */
    const slotTime = tile =>
      tile.time ?? (interval ? (tile.index + offset) * interval : null);

    /**
     * Refreshes the timestamp label of one tile.
     * @param {StoryboardTile} tile Tile to label.
     * @returns {void}
     */
    const labelTile = tile => {
      const time = slotTime(tile);
      tile.label.textContent = time === null ? '' : formatStoryboardTime(time);
    };

    /**
     * Recomputes the interval and relabels every tile.
     * @returns {void}
     */
    const refreshLabels = () => {
      updateInterval();
      tiles.forEach(labelTile);
    };

    for (const job of jobs) {
      for (const slot of job.slots) {
        const tile = _sbCreatePendingTile(slot, linkUrl);
        tiles.push(tile);
        byIndex.set(tile.index, tile);
        byElement.set(tile.element, tile);
        grid.insertBefore(tile.element, loadStatus);
      }
    }
    updateInterval();
    tiles.forEach(labelTile);

    /**
     * Whether the resolved video has portrait dimensions available.
     * @returns {boolean} `true` when the video is portrait.
     */
    const canSquish = () =>
      Boolean(video?.videoWidth && video.videoHeight > video.videoWidth);

    /**
     * Recalculates tile dimensions while preserving the requested default width.
     * @returns {void}
     */
    const applyTileSize = () => {
      if (!nativeSize || !requestedTileWidth) return;
      const height =
        (requestedTileWidth * nativeSize.height) / nativeSize.width;
      const width =
        squished && video?.videoWidth && video.videoHeight
          ? (height * video.videoWidth) / video.videoHeight
          : requestedTileWidth;
      grid.style.setProperty('--sb-w', `${width}px`);
      grid.style.setProperty('--sb-h', `${height}px`);
    };

    /**
     * Sets the tile width in CSS pixels, preserving the native aspect ratio
     * unless the portrait aspect-ratio toggle is active.
     * @param {number} width Width in CSS pixels.
     * @returns {void}
     */
    const setTileWidth = width => {
      if (!nativeSize || !(width > 0)) return;
      requestedTileWidth = width;
      applyTileSize();
    };

    /**
     * Sets the tile size as a multiple of the native size.
     * @param {number} factor Scale factor (1 = native).
     * @returns {void}
     */
    const setScale = factor => {
      if (nativeSize) setTileWidth(nativeSize.width * factor);
    };

    /**
     * Toggles between the default tile ratio and the portrait video ratio.
     * @param {boolean} enabled Whether to use the portrait video ratio.
     * @returns {void}
     */
    const setSquished = enabled => {
      if (enabled && !canSquish()) return;
      aspectManuallyToggled = true;
      squished = enabled;
      applyTileSize();
      panel?.setAspectRatio(canSquish(), squished);
    };

    /**
     * Detects a wider storyboard cell for a portrait video and syncs the control.
     * @returns {void}
     */
    const syncAspectRatio = () => {
      const available = canSquish();
      if (aspectManuallyToggled) {
        if (!available) squished = false;
      } else {
        squished = Boolean(
          nativeSize &&
          available &&
          nativeSize.width / nativeSize.height >
            video.videoWidth / video.videoHeight,
        );
      }
      applyTileSize();
      panel?.setAspectRatio(available, squished);
    };

    // ---- 4. Seeking and locating -----------------------------------------
    /**
     * Seeks the video, starts playback and scrolls it into view.
     * @param {number | null} time Target time in seconds.
     * @returns {void}
     */
    const seekTo = time => {
      if (!video || time === null || !Number.isFinite(time)) return;
      video.scrollIntoView({ behavior: 'instant', block: 'center' });
      video.currentTime = Math.max(0, time);
      video.play()?.catch(() => {});
    };

    /**
     * Seeks the video to a slot index.
     * @param {number} index Global slot index.
     * @returns {void}
     */
    const seekToSlot = index => {
      const tile = byIndex.get(index);
      seekTo(
        tile ? slotTime(tile) : interval ? (index + offset) * interval : null,
      );
    };

    /**
     * Finds the tile whose start time is at or immediately before playback.
     * @returns {StoryboardTile | null} The current tile, or `null` when no tile has a known time.
     * @example
     * const tile = currentTile();
     */
    const currentTile = () => {
      if (!video) return null;
      const now = video.currentTime;
      /** @type {StoryboardTile | null} */
      let current = null;
      let currentTime = -Infinity;
      for (const tile of tiles) {
        const time = slotTime(tile);
        if (time !== null && time <= now && time >= currentTime) {
          current = tile;
          currentTime = time;
        }
      }
      return current;
    };

    /**
     * Updates played and current classes from the video's playback position.
     * The current tile is excluded from `sb-played` so the two visual states
     * remain distinct while the video is playing.
     * @param {boolean} [writeUrl=false] Persist the current position in the URL.
     * @returns {void}
     * @example
     * video.addEventListener('timeupdate', updatePlaybackState);
     */
    const updatePlaybackState = (writeUrl = false) => {
      if (!video) return;
      const now = video.currentTime;
      const current = currentTile();
      for (const tile of tiles) {
        const time = slotTime(tile);
        tile.element.classList.toggle(
          'sb-played',
          time !== null && time < now && tile !== current,
        );
        tile.element.classList.toggle('sb-current', tile === current);
      }
      if (
        urlTracking &&
        writeUrl &&
        !initialSeekPending &&
        performance.now() - lastUrlUpdateAt >= 10_000
      ) {
        _sbUpdateSeekUrl(now, current?.index ?? null);
        lastUrlUpdateAt = performance.now();
      }
    };

    /**
     * Connects storyboard updates to the resolved video.
     * @returns {void}
     */
    const attachVideoListeners = async () => {
      if (!video) {
        video = await resolveVideo();
      }
      if (!video) return;
      video.addEventListener('loadedmetadata', refreshLabels, { signal });
      video.addEventListener('durationchange', refreshLabels, { signal });
      video.addEventListener('loadedmetadata', updatePlaybackState, { signal });
      video.addEventListener('durationchange', updatePlaybackState, { signal });
      video.addEventListener('loadedmetadata', syncAspectRatio, { signal });
      video.addEventListener('resize', syncAspectRatio, { signal });
      video.addEventListener('timeupdate', () => updatePlaybackState(true), {
        signal,
      });
      video.addEventListener('seeking', () => updatePlaybackState(true), {
        signal,
      });
      refreshLabels();
      updatePlaybackState();
      syncAspectRatio();
    };

    let gridHidden = false;
    grid.hidden = gridHidden;

    /** @type {StoryboardPanel | null} */
    let panel = null;

    /**
     * Shows or hides the grid and persists the choice.
     * @param {boolean} hidden Desired state.
     * @returns {void}
     */
    const setGridHidden = hidden => {
      gridHidden = hidden;
      grid.hidden = hidden;
      panel?.setGridHidden(hidden);
    };

    /**
     * Scrolls to and flashes the tile at (or just before) the current playback time.
     * @returns {StoryboardTile | null} The located tile, or `null` when none has a known time.
     * @example
     * const tile = locateCurrent();
     */
    const locateCurrent = () => {
      const target = currentTile();
      if (!target) {
        if (!video) return null;
        const earliest = tiles
          .map(tile => ({ tile, time: slotTime(tile) }))
          .filter(item => item.time !== null)
          .sort((a, b) => a.time - b.time)[0];
        if (!earliest) return null;
        return locateTile(earliest.tile);
      }
      return locateTile(target);
    };

    /**
     * Scrolls to and flashes a storyboard tile.
     * @param {StoryboardTile} target Tile to locate.
     * @returns {StoryboardTile} The located tile.
     * @example
     * locateTile(tile);
     */
    const locateTile = target => {
      if (gridHidden) setGridHidden(false);
      const el = target.element;
      el.classList.remove('sb-blink');
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      void el.offsetWidth; // restart the CSS animation
      el.classList.add('sb-blink');
      el.addEventListener(
        'animationend',
        () => el.classList.remove('sb-blink'),
        { once: true },
      );
      return target;
    };

    // ---- 5. Events --------------------------------------------------------
    grid.addEventListener(
      'click',
      event => {
        const el = /** @type {Element} */ (event.target).closest('.sb-tile');
        const tile = el && byElement.get(el);
        if (!tile || !video) return;
        const modified =
          event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
        if (modified && el.querySelector('a')) return; // let the browser open the link
        event.preventDefault();
        seekTo(slotTime(tile));
        video.focus();
      },
      { signal },
    );

    attachVideoListeners();

    if (controls?.enabled) {
      panel = _sbCreatePanel({
        onLocate:
          video || videoSelector
            ? () => {
                if (video && controls.pauseOnLocate) {
                  video.pause();
                }
                locateCurrent();
              }
            : null,
        onToggleGrid: () => setGridHidden(!gridHidden),
        onToggleAspect: () => setSquished(!squished),
        aspectAvailable: canSquish(),
        gridHidden,
      });
      if (controls.attachTo) controls.attachTo.prepend(panel.element);
      else {
        const { collapsibleContent } = await Collapsible();
        collapsibleContent.prepend(panel.element);
      }
    }

    // ---- 6. Fill the prerendered slots as images settle --------------------
    updatePlaybackState();

    jobs.forEach(job => getImage(job.url)); // start prefetching (limited concurrency)

    await Promise.all(
      jobs.map(async job => {
        let jobFailed = false;
        try {
          const image = await getImage(job.url);
          if (signal.aborted) return;
          /** @type {Set<number>} */
          const rendered = new Set();
          for (const crop of job.crops(image)) {
            const tile = byIndex.get(crop.index);
            if (!tile) continue;
            try {
              _sbRenderTile(tile, crop, image);
              rendered.add(crop.index);
            } catch (error) {
              console.warn('[storyboard] tile failed', error);
              jobFailed = true;
              _sbSetTileError(tile);
            }
          }
          for (const slot of job.slots) {
            if (rendered.has(slot.index)) continue;
            const tile = byIndex.get(slot.index);
            if (tile && !tile.failed) {
              _sbSetTileError(tile);
              jobFailed = true;
            }
          }
        } catch (error) {
          if (signal.aborted) return;
          console.warn('[storyboard] image failed', job.url, error);
          job.slots.forEach(slot => {
            const tile = byIndex.get(slot.index);
            if (tile) _sbSetTileError(tile);
          });
          jobFailed = true;
        } finally {
          release(job.url);
        }

        if (signal.aborted) return;
        if (!nativeSize) {
          for (const tile of tiles) {
            if (tile.canvas) {
              nativeSize = {
                width: tile.canvas.width,
                height: tile.canvas.height,
              };
              setTileWidth(
                _sbPositive(tileWidth) ??
                  Math.max(nativeSize.width, minTileWidth),
              );
              syncAspectRatio();
              break;
            }
            if (!tile.failed) break;
          }
        }
        if (jobFailed) failedJobs++;
        completedJobs++;
        grid.append(loadStatus);
        updateLoadStatus();
        updateInterval();
        job.slots.forEach(slot => {
          const tile = byIndex.get(slot.index);
          if (tile) labelTile(tile);
        });
        updatePlaybackState();
      }),
    );

    // ---- 7. Finish ---------------------------------------------------------
    if (videoSelector && !video) {
      await resolveVideo();
      attachVideoListeners();
    }

    panel?.setStats({
      tiles: tiles.length,
      ms: performance.now() - startedAt,
      urls: [...new Set(jobs.map(j => j.url))],
    });

    if (video && hashSeek) {
      if (initialSeekPending) {
        _sbWhenMetadata(video).then(() => {
          if (signal.aborted) return;
          initialSeekPending = false;
          if (initialSeekState.time !== null) seekTo(initialSeekState.time);
          else if (initialSeekState.slot !== null)
            seekToSlot(initialSeekState.slot);
        });
      }
    }

    return {
      root,
      grid,
      tiles,
      setTileWidth,
      setScale,
      seekToSlot,
      locateCurrent,
      destroy() {
        abort.abort();
        root.remove();
      },
    };
  } catch (error) {
    abort.abort();
    root.remove();
    throw error;
  }
}
