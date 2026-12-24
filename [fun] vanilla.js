// Temporarily disabling video duration and thumbnail functionalities
// function getVideoDuration(videoElement) { ... }
// function getVideoThumbnail(videoElement) { ... }

//  MARK: Wrappers for GM_ functions

function GmAddStyle(cssText) {
  const styleEl = GM_addStyle(cssText);
  styleEl.setAttribute('data-origin', GM_info.script.name);
  return styleEl;
}

async function getVideoFileSize(videoUrl) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.src = videoUrl;

    video.onloadedmetadata = () => {
      const fileSize = video.videoWidth * video.videoHeight; // Example calculation
      resolve(fileSize);
    };

    video.onerror = error => {
      reject('Error loading video metadata: ' + error);
    };
  });
}
//  MARK: Advanced

/**
 * Identifies which kind of debugging obstruction was blocked.
 *
 * @typedef {'window.close' | 'console.clear' | 'navigation'} BlockedObstructionKind
 */

/**
 * Details about a single blocked obstruction, passed to the report listener.
 *
 * @typedef {Object} BlockedObstructionReport
 * @property {BlockedObstructionKind} obstructionKind - Which API call was blocked.
 * @property {string} [attemptedDestinationUrl] - For `'navigation'` reports, the
 *   URL the page tried to navigate to (absent when the fallback strategy is used).
 * @property {string} [navigationType] - For `'navigation'` reports, the Navigation
 *   API type: `'push'`, `'replace'`, or `'reload'`.
 */

/**
 * Callback invoked each time a blocked obstruction is attempted.
 *
 * @callback BlockedObstructionListener
 * @param {BlockedObstructionReport} blockedObstructionReport - What was blocked.
 * @returns {void}
 */

/**
 * Configuration options for {@link disableDebuggingObstructions}.
 *
 * @typedef {Object} DisableDebuggingObstructionsOptions
 * @property {Window} [targetWindow=window] - The window to protect. In a userscript
 *   with `@grant` set, pass `unsafeWindow` so the page's own scripts are affected.
 * @property {boolean} [shouldBlockWindowClose=true] - Neutralize `window.close()`.
 * @property {boolean} [shouldBlockConsoleClear=true] - Neutralize `console.clear()`.
 * @property {boolean} [shouldBlockScriptedNavigation=true] - Cancel navigations that
 *   the page starts by itself (`location.href = ...`, `location.replace()`,
 *   `location.assign()`, `location.reload()`, `form.submit()`, etc.). Navigations
 *   you start yourself (link clicks, the address bar) are not blocked.
 * @property {BlockedObstructionListener} [onObstructionBlocked] - Optional listener
 *   fired for every blocked attempt, useful for logging.
 */

/**
 * Replaces a member of an object with a blocked implementation exposed through an
 * accessor property, so later reassignment attempts (`obj.member = ...`) are
 * silently ignored instead of throwing in strict mode.
 *
 * @param {object} targetObject - The object that owns the member (e.g. `window`, `console`).
 * @param {string} memberName - Name of the member to replace (e.g. `'close'`).
 * @param {Function} blockedImplementation - Function to expose in place of the original.
 * @returns {() => void} A function that restores the original member.
 */
function replaceMemberWithBlockedImplementation(
  targetObject,
  memberName,
  blockedImplementation,
) {
  /** Descriptor of the original own property, or `undefined` if it was inherited. */
  const originalPropertyDescriptor = Object.getOwnPropertyDescriptor(
    targetObject,
    memberName,
  );

  Object.defineProperty(targetObject, memberName, {
    configurable: true,
    enumerable: originalPropertyDescriptor
      ? originalPropertyDescriptor.enumerable
      : true,
    get: () => blockedImplementation,
    set: () => {
      // Intentionally ignore attempts to reassign the member.
    },
  });

  /**
   * Restores the member to its original state.
   *
   * @returns {void}
   */
  function restoreOriginalMember() {
    if (originalPropertyDescriptor) {
      Object.defineProperty(
        targetObject,
        memberName,
        originalPropertyDescriptor,
      );
    } else {
      delete targetObject[memberName];
    }
  }

  return restoreOriginalMember;
}

/**
 * Blocks scripted navigations using the Navigation API (Chromium browsers).
 * Same-document navigations (hash changes, `history.pushState`), downloads, and
 * user-initiated navigations are allowed through so SPAs and normal browsing
 * keep working.
 *
 * @param {Window & { navigation: any }} targetWindow - Window exposing `navigation`.
 * @param {BlockedObstructionListener} reportBlockedObstruction - Report callback.
 * @returns {() => void} A function that removes the navigation blocker.
 */
function blockScriptedNavigationWithNavigationApi(
  targetWindow,
  reportBlockedObstruction,
) {
  /**
   * Cancels the navigation if it was started by page script and leaves the document.
   *
   * @param {any} navigateEvent - The Navigation API `navigate` event.
   * @returns {void}
   */
  function handleNavigateEvent(navigateEvent) {
    const isLeavingCurrentDocument = !navigateEvent.destination.sameDocument;
    const isStartedByPageScript = !navigateEvent.userInitiated;
    const isDownload = navigateEvent.downloadRequest !== null;

    if (!isLeavingCurrentDocument || !isStartedByPageScript || isDownload)
      return;
    if (!navigateEvent.cancelable) return;

    navigateEvent.preventDefault();
    reportBlockedObstruction({
      obstructionKind: 'navigation',
      attemptedDestinationUrl: navigateEvent.destination.url,
      navigationType: navigateEvent.navigationType,
    });
  }

  targetWindow.navigation.addEventListener('navigate', handleNavigateEvent);

  return function removeNavigationBlocker() {
    targetWindow.navigation.removeEventListener(
      'navigate',
      handleNavigateEvent,
    );
  };
}

/**
 * Fallback for browsers without the Navigation API: asks the browser to show its
 * "Leave site?" prompt before the page unloads. Weaker than the Navigation API
 * approach: browsers only show the prompt after the user has interacted with the
 * page, and you must click "Stay" yourself.
 *
 * @param {Window} targetWindow - The window to guard.
 * @param {BlockedObstructionListener} reportBlockedObstruction - Report callback.
 * @returns {() => void} A function that removes the fallback handler.
 */
function blockScriptedNavigationWithBeforeUnloadPrompt(
  targetWindow,
  reportBlockedObstruction,
) {
  /**
   * Requests the "Leave site?" confirmation dialog.
   *
   * @param {BeforeUnloadEvent} beforeUnloadEvent - The unload event.
   * @returns {void}
   */
  function handleBeforeUnloadEvent(beforeUnloadEvent) {
    beforeUnloadEvent.preventDefault();
    beforeUnloadEvent.returnValue = '';
    reportBlockedObstruction({ obstructionKind: 'navigation' });
  }

  targetWindow.addEventListener('beforeunload', handleBeforeUnloadEvent);

  return function removeBeforeUnloadFallback() {
    targetWindow.removeEventListener('beforeunload', handleBeforeUnloadEvent);
  };
}

/**
 * Neutralizes common page behaviors that get in the way of debugging:
 * `window.close()`, `console.clear()`, and scripted navigation
 * (`location.href = ...`, `location.replace()`, `location.assign()`,
 * `location.reload()`).
 *
 * `location.href`, `location.replace`, and friends are unforgeable in browsers and
 * cannot be overridden, so navigation is handled by cancelling the navigation
 * itself via the Navigation API (with a `beforeunload` prompt fallback).
 *
 * Limitations:
 * - Run as early as possible (`@run-at document-start` in a userscript), since
 *   references captured before this runs (`const c = console.clear`) keep the real function.
 * - Only the given window is affected; call it separately for other frames.
 * - Does not stop `debugger;` statements, `<meta http-equiv="refresh">`, or
 *   `window.open()`.
 *
 * @param {DisableDebuggingObstructionsOptions} [options={}] - Optional configuration.
 * @returns {() => void} A function that undoes everything this call installed.
 *
 * @example
 * // Block everything and log each attempt
 * const restoreDebuggingObstructions = disableDebuggingObstructions({
 *   onObstructionBlocked: (report) => console.warn('Blocked:', report),
 * });
 *
 * // Later, to restore original behavior:
 * restoreDebuggingObstructions();
 *
 * @example
 * // Userscript usage (requires `@grant unsafeWindow` and `@run-at document-start`)
 * disableDebuggingObstructions({
 *   targetWindow: unsafeWindow,
 *   shouldBlockScriptedNavigation: false, // keep redirects working, e.g. for logins
 * });
 */
function disableDebuggingObstructions(options = {}) {
  const {
    targetWindow = window,
    shouldBlockWindowClose = true,
    shouldBlockConsoleClear = true,
    shouldBlockScriptedNavigation = true,
    onObstructionBlocked,
  } = options;

  /** Collected undo functions, executed together by the returned restore function. */
  const restoreActions = [];

  /**
   * Forwards a blocked-obstruction report to the optional user listener.
   *
   * @param {BlockedObstructionReport} blockedObstructionReport - What was blocked.
   * @returns {void}
   */
  function reportBlockedObstruction(blockedObstructionReport) {
    if (typeof onObstructionBlocked === 'function') {
      onObstructionBlocked(blockedObstructionReport);
    }
  }

  if (shouldBlockWindowClose) {
    restoreActions.push(
      replaceMemberWithBlockedImplementation(
        targetWindow,
        'close',
        function blockedWindowClose() {
          reportBlockedObstruction({ obstructionKind: 'window.close' });
        },
      ),
    );
  }

  if (shouldBlockConsoleClear) {
    restoreActions.push(
      replaceMemberWithBlockedImplementation(
        targetWindow.console,
        'clear',
        function blockedConsoleClear() {
          reportBlockedObstruction({ obstructionKind: 'console.clear' });
        },
      ),
    );
  }

  if (shouldBlockScriptedNavigation) {
    const hasNavigationApi =
      typeof targetWindow.navigation?.addEventListener === 'function';
    restoreActions.push(
      hasNavigationApi
        ? blockScriptedNavigationWithNavigationApi(
            targetWindow,
            reportBlockedObstruction,
          )
        : blockScriptedNavigationWithBeforeUnloadPrompt(
            targetWindow,
            reportBlockedObstruction,
          ),
    );
  }

  /**
   * Undoes every change made by this call.
   *
   * @returns {void}
   */
  function restoreDebuggingObstructions() {
    while (restoreActions.length > 0) {
      restoreActions.pop()();
    }
  }

  return restoreDebuggingObstructions;
}

function repeat(times, repeatWhat) {
  for (let index = 0; index < times; index++) {
    repeatWhat(index);
  }
}

async function asyncRepeat(times, repeatWhat) {
  for (let index = 0; index < times; index++) {
    await repeatWhat(index);
  }
}

function throttle(func, limit) {
  let inThrottle = false;
  let lastArgs = null;
  let lastThis = null;
  let timeoutId = null;

  return function throttled(...args) {
    // Save the context and arguments for potential delayed execution
    lastArgs = args;
    lastThis = this;

    // If we're not currently throttled, execute the function immediately
    if (!inThrottle) {
      func.apply(lastThis, lastArgs);
      inThrottle = true;

      // Set up the throttle period
      setTimeout(() => {
        inThrottle = false;

        // If there were calls during the throttle period, execute one last time
        if (lastArgs) {
          throttled.apply(lastThis, lastArgs);
          lastArgs = null;
          lastThis = null;
        }
      }, limit);
    }
  };
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

function pipeline(input, ...functions) {
  return functions.reduce((accumulator, currentFn) => {
    return currentFn(accumulator);
  }, input);
}

/**
 * Per-call shared state. `common` writes to it; later handlers read from it.
 * @typedef {Record<string, any>} Context
 */

/**
 * A sync or async function executed for a matched value.
 * @template V
 * @callback Handler
 * @param {V} value - The value that matched.
 * @param {Context} ctx - Per-call state shared by `common` and every handler.
 * @returns {void | Promise<void>}
 */

/**
 * Per-call shared state. `common` writes to it; later handlers read from it.
 * @typedef {Record<string, any>} Context
 */

/**
 * A sync or async function executed for a matched value.
 * @template V
 * @callback Handler
 * @param {V} value - The value that matched.
 * @param {Context} ctx - Per-call state shared by `common` and every handler.
 * @returns {void | Promise<void>}
 */

/**
 * Builds an async dispatcher that replaces a `switch` statement.
 *
 * Order for a matching value: `common` (unless the value is listed in
 * `skipCommon`), then every handler from every rule listing the value
 * (rule order, de-duplicated). Each step is awaited before the next starts.
 * A skipped value still counts as a match, so `fallback` does not run for it.
 *
 * @template V
 * @param {Object} config - Dispatcher configuration.
 * @param {Handler<V>} [config.common] - Runs once whenever a matched value is not in `skipCommon`.
 * @param {V[]} [config.skipCommon] - Values that match normally but bypass `common`.
 * Each one must also appear in at least one rule, otherwise it is treated as unmatched.
 * @param {[V | V[], Handler<V> | Handler<V>[]][]} config.rules - Value(s) → handler(s) pairs.
 * @param {Handler<V>} [config.fallback] - Runs when no value matches.
 * @returns {(value: V, ctx?: Context) => Promise<boolean>} Resolves to `true` if a value matched.
 * Rejects if any handler throws, and remaining handlers are skipped.
 */
function createDispatcher({ common, skipCommon = [], rules, fallback }) {
  /** @type {Map<*, Handler<*>[]>} */
  const table = new Map();
  /** @type {Set<*>} */
  const noCommon = new Set(skipCommon);
  for (const [keys, handlers] of rules) {
    for (const key of [].concat(keys)) {
      const list = table.get(key) ?? [];
      list.push(...[].concat(handlers));
      table.set(key, list);
    }
  }

  return async (value, ctx = {}) => {
    const list = table.get(value);
    if (!list) {
      await fallback?.(value, ctx);
      return false;
    }
    if (!noCommon.has(value)) await common?.(value, ctx);
    for (const handler of new Set(list)) await handler(value, ctx);
    return true;
  };
}

// MARK: Text functions

/**
 * Converts an arbitrary string into a file name that is valid on Windows.
 *
 * Handles illegal characters, reserved device names, trailing dots and
 * spaces, and the NTFS length limit. Operates on a single file name only;
 * do not pass a full path, because `\` and `/` are replaced.
 *
 * @param {string} rawFileName - The untrusted or arbitrary input string.
 * @param {object} [options] - Optional configuration.
 * @param {string} [options.replacementText=""] - Text substituted for each illegal character (must not itself contain illegal characters).
 * @param {string} [options.fallbackFileName="untitled"] - Returned when sanitizing leaves nothing usable.
 * @param {number} [options.maximumLength=255] - Maximum length of the result in UTF-16 code units.
 * @returns {string} A string safe to use as a Windows file name.
 *
 * @example
 * sanitizeWindowsFileName('Report: Q1/Q2 <draft>?.txt');
 * // => 'Report Q1Q2 draft.txt'
 *
 * @example
 * sanitizeWindowsFileName('CON.txt');
 * // => '_CON.txt'
 */
function sanitizeWindowsFileName(
  rawFileName,
  { replacementText = '', fallbackFileName = 'untitled', maximumLength } = {},
) {
  /**
   * Characters that Windows forbids in file names: `< > : " / \ | ? *`
   * plus ASCII control characters (code points 0 through 31).
   * @type {RegExp}
   */
  const WINDOWS_ILLEGAL_FILE_NAME_CHARACTERS_PATTERN =
    /[<>:"/\\|?*\u0000-\u001F]/g;

  /**
   * Matches device names Windows reserves (CON, PRN, AUX, NUL, COM1-9, LPT1-9,
   * including the superscript variants), with or without an extension.
   * For example, both `CON` and `con.txt` are reserved.
   * @type {RegExp}
   */
  const WINDOWS_RESERVED_DEVICE_NAME_PATTERN =
    /^(con|prn|aux|nul|com[1-9\u00B9\u00B2\u00B3]|lpt[1-9\u00B9\u00B2\u00B3])\s*(\.|$)/i;

  /**
   * Maximum length of a single file name component on NTFS, in UTF-16 code units.
   * @type {number}
   */
  const WINDOWS_MAXIMUM_FILE_NAME_LENGTH = 255;

  maximumLength = WINDOWS_MAXIMUM_FILE_NAME_LENGTH;

  let sanitizedFileName = String(rawFileName)
    .normalize('NFC')
    .replace(WINDOWS_ILLEGAL_FILE_NAME_CHARACTERS_PATTERN, replacementText);

  // Windows silently strips trailing dots/spaces, which causes mismatches.
  sanitizedFileName = sanitizedFileName
    .replace(/[. ]+$/, '')
    .replace(/^\s+/, '');

  if (WINDOWS_RESERVED_DEVICE_NAME_PATTERN.test(sanitizedFileName)) {
    sanitizedFileName = `_${sanitizedFileName}`;
  }

  if (sanitizedFileName.length > maximumLength) {
    const warning = [
      'Warning: The sanitized file name exceeds',
      'the maximum length of ${maximumLength} characters.',
      'It will be truncated.',
    ].join(' ');
    alert(warning);
    console.warn(warning);

    sanitizedFileName = sanitizedFileName.slice(0, maximumLength);

    // Avoid leaving half of a surrogate pair (e.g. an emoji) at the cut point.
    const lastCharacterCode = sanitizedFileName.charCodeAt(
      sanitizedFileName.length - 1,
    );
    if (lastCharacterCode >= 0xd800 && lastCharacterCode <= 0xdbff) {
      sanitizedFileName = sanitizedFileName.slice(0, -1);
    }

    sanitizedFileName = sanitizedFileName.replace(/[. ]+$/, '');
  }

  return sanitizedFileName || fallbackFileName;
}

async function copyElementWithFormatting(element) {
  if (!element) return;

  const htmlContent = element.innerHTML;
  const textContent = element.innerText;

  try {
    const clipboardItem = new ClipboardItem({
      'text/html': new Blob([htmlContent], { type: 'text/html' }),
      'text/plain': new Blob([textContent], { type: 'text/plain' }),
    });
    await navigator.clipboard.write([clipboardItem]);
  } catch (err) {
    console.error('Failed to copy formatted text: ', err);
  }
}

/**
 * Replaces the element's own (direct) text with new text, leaving all
 * child elements and their text untouched. Existing direct text nodes are
 * removed, and a single new text node is inserted after the last child
 * element, or at the start if there are no child elements.
 *
 * @param {HTMLElement} element - The element whose own text to replace.
 * @param {string} newText - The new text to set.
 * @returns {void}
 *
 * @example
 * ```js
 * const link = document.querySelector('a.item-element.title');
 * setOwnText(link, '[13:33] A New Title');
 * ```
 */
function setOwnText(element, newText) {
  const textNodes = Array.from(element.childNodes).filter(
    node => node.nodeType === Node.TEXT_NODE,
  );
  textNodes.forEach(node => node.remove());
  element.append(document.createTextNode(newText));
}

/**
 * Concatenates only the direct child text nodes of an element, ignoring
 * all child elements and their contents.
 *
 * @param {HTMLElement} element - The element to read direct text from.
 * @returns {string} The trimmed, concatenated direct text.
 *
 * @example
 * ```js
 * const title = getOwnText(document.querySelector('a.item-element.title'));
 * ```
 */
function getOwnText(element) {
  return Array.from(element.childNodes)
    .filter(node => node.nodeType === Node.TEXT_NODE)
    .map(node => node.textContent)
    .join('')
    .trim();
}

function includesSome(string, array, regexFlags = '') {
  return array.some(item =>
    item instanceof RegExp
      ? new RegExp(
          item.source,
          [...new Set((item.flags + regexFlags).split(''))].join(''),
        ).test(string)
      : string.includes(item),
  );
}

function markdownToPlainText(markdownText) {
  // 1. Check if marked is loaded
  if (typeof marked === 'undefined') {
    alert(
      '⚠️ Warning: marked.js is not loaded. Calculations may be inaccurate. Please add this to your userscript header:\n// @require https://cdn.jsdelivr.net/npm/marked/marked.min.js',
    );
    // Fallback: return the original text so the script doesn't crash,
    // though the count will include markdown symbols.
    return markdownText || '';
  }

  if (!markdownText) return '';

  try {
    // 2. Convert Markdown -> HTML
    const htmlContent = marked.parse(markdownText);

    // 3. Create a detached DOM element to handle the HTML
    const tempDiv = generateElements(`<div>${htmlContent}</div>`);

    // 4. Extract textContent (ignores HTML tags)
    // .textContent is usually faster and safer than .innerText for detached elements
    return tempDiv.textContent || '';
  } catch (error) {
    console.error('Error parsing markdown:', error);
    return markdownText;
  }
}

async function getTranslation(
  text,
  outputLanguage = 'en',
  inputLanguage = 'auto',
  alts = 3,
) {
  return new Promise((resolve, reject) => {
    GM.xmlHttpRequest({
      method: 'POST',
      url: 'http://127.0.0.1:5000/translate',
      data: JSON.stringify({
        q: text,
        source: inputLanguage,
        target: outputLanguage,
        format: 'text',
        alternatives: alts,
        api_key: '',
      }),
      headers: {
        'Content-Type': 'application/json',
      },
      onload: function (response) {
        try {
          const jsonResponse = JSON.parse(response.responseText);
          resolve(jsonResponse);
        } catch (error) {
          reject(error);
        }
      },
      onerror: function (error) {
        reject(error);
      },
    });
  });
}

function generateUniqueString(length) {
  let result = '';
  const characters =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const charactersLength = characters.length;
  let counter = 0;
  while (counter < length) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
    counter += 1;
  }
  return result;
}

function downloadText(filename, text) {
  const dlLink = generateElements(`<a>down</a>`, document.body);
  const uriContent = `data:text/plain;charset=utf-8,${encodeURIComponent(
    text,
  )}`;
  dlLink.href = uriContent;
  dlLink.setAttribute('download', filename);
  dlLink.click();
  // dlLink.remove();
}

function capitalizeFirstLetter(string) {
  return string.charAt(0).toUpperCase() + string.slice(1);
}

//  MARK: Time/date Text functions

/**
 * Formats the elapsed time between a date and now using calendar-sized duration
 * units from years down to minutes.
 *
 * @param {string|Date} date - The date to compare with the current time.
 * @param {boolean} [shortForm=false] - Whether to use abbreviated units such as
 *   `1y 2mo` instead of `1 year 2 months`.
 * @returns {string} A relative duration such as `2 weeks 3 days ago` or
 *   `in 1 year 2 months`.
 * @throws {Error} If the date is missing or invalid.
 * @example
 * timeSince(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)); // '1 month ago'
 * timeSince(new Date(Date.now() + 90 * 60 * 1000), true); // 'in 1h 30m'
 */
function timeSince(date, shortForm = false) {
  // Handle null or undefined input
  if (!date) {
    throw new Error('Date parameter is required');
  }

  // Convert input to Date object if it's a string
  const inputDate = typeof date === 'string' ? new Date(date) : date;

  // Check if the date is valid
  if (!(inputDate instanceof Date) || isNaN(inputDate.getTime())) {
    throw new Error('Invalid date format');
  }

  // Get time difference in milliseconds
  const diff = inputDate.getTime() - Date.now();
  const isPast = diff < 0;
  const absDiff = Math.abs(diff);

  // Convert to duration units. Fixed-length units keep this helper predictable
  // for elapsed durations, unlike calendar-month arithmetic.
  const millisecondsPerMinute = 60000;
  const minutesPerHour = 60;
  const hoursPerDay = 24;
  const daysPerWeek = 7;
  const daysPerMonth = 30;
  const daysPerYear = 365;

  const minutes = Math.floor(absDiff / millisecondsPerMinute);
  const totalHours = Math.floor(minutes / minutesPerHour);
  const totalDays = Math.floor(totalHours / hoursPerDay);

  const years = Math.floor(totalDays / daysPerYear);
  const remainingDaysAfterYears = totalDays % daysPerYear;
  const months = Math.floor(remainingDaysAfterYears / daysPerMonth);
  const remainingDaysAfterMonths = remainingDaysAfterYears % daysPerMonth;
  const weeks = Math.floor(remainingDaysAfterMonths / daysPerWeek);
  const remainingDays = remainingDaysAfterMonths % daysPerWeek;
  const remainingHours = totalHours % hoursPerDay;
  const remainingMinutes = minutes % 60;

  // Helper function to format parts
  const formatPart = (value, unit, shortUnit) => {
    if (value === 0) return '';
    if (shortForm) {
      return `${value}${shortUnit}`;
    }
    return `${value} ${unit}${value !== 1 ? 's' : ''}`;
  };

  // Handle "just now" / "right now" cases
  if (minutes === 0) {
    return isPast ? 'just now' : 'right now';
  }

  // Build the time string
  let result = '';

  if (years > 0) {
    result += formatPart(years, 'year', 'y');
  }

  if (months > 0) {
    result += result ? ' ' : '';
    result += formatPart(months, 'month', 'mo');
  }

  if (weeks > 0) {
    result += result ? ' ' : '';
    result += formatPart(weeks, 'week', 'w');
  }

  if (remainingDays > 0) {
    result += result ? ' ' : '';
    result += formatPart(remainingDays, 'day', 'd');
  }

  if (remainingHours > 0) {
    result += result ? ' ' : '';
    result += formatPart(remainingHours, 'hour', 'h');
  }

  if (
    remainingMinutes > 0 ||
    (years === 0 &&
      months === 0 &&
      weeks === 0 &&
      remainingDays === 0 &&
      remainingHours === 0)
  ) {
    result += result ? ' ' : '';
    result += formatPart(remainingMinutes, 'minute', 'm');
  }

  return isPast ? result + ' ago' : 'in ' + result;
}

function formatRelativeDate(dateInput) {
  // Handle null or undefined input
  if (!dateInput) {
    throw new Error('Date parameter is required');
  }

  // Convert input to Date object - handles various formats
  let inputDate;
  if (typeof dateInput === 'string') {
    // Try parsing the string
    inputDate = new Date(dateInput);
  } else if (dateInput instanceof Date) {
    inputDate = dateInput;
  } else if (typeof dateInput === 'number') {
    // Assume timestamp
    inputDate = new Date(dateInput);
  } else {
    throw new Error('Invalid date format');
  }

  // Check if the date is valid
  if (isNaN(inputDate.getTime())) {
    throw new Error('Invalid date format');
  }

  const now = new Date();
  const diffMs = now - inputDate;
  const isPast = diffMs > 0;
  const absDiffMs = Math.abs(diffMs);

  // Convert to various time units
  const seconds = Math.floor(absDiffMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30.44); // Average days per month
  const years = Math.floor(days / 365.25); // Account for leap years

  // Helper to check if two dates are on the same calendar day
  const isSameDay = (date1, date2) => {
    return (
      date1.getFullYear() === date2.getFullYear() &&
      date1.getMonth() === date2.getMonth() &&
      date1.getDate() === date2.getDate()
    );
  };

  // Helper to check if date is yesterday
  const isYesterday = date => {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    return isSameDay(date, yesterday);
  };

  // Helper to check if date is tomorrow
  const isTomorrow = date => {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return isSameDay(date, tomorrow);
  };

  // Handle special cases for past dates
  if (isPast) {
    if (isSameDay(inputDate, now)) {
      if (hours < 1 && minutes < 1) return 'just now';
      if (hours < 1) return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
      return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
    }

    if (isYesterday(inputDate)) {
      return 'yesterday';
    }

    if (days < 7) {
      return `${days} day${days !== 1 ? 's' : ''} ago`;
    }

    if (weeks < 4) {
      return `${weeks} week${weeks !== 1 ? 's' : ''} ago`;
    }

    if (months < 12) {
      return `${months} month${months !== 1 ? 's' : ''} ago`;
    }

    return `${years} year${years !== 1 ? 's' : ''} ago`;
  }
  // Handle future dates
  else {
    if (isSameDay(inputDate, now)) {
      if (hours < 1 && minutes < 1) return 'right now';
      if (hours < 1) return `in ${minutes} minute${minutes !== 1 ? 's' : ''}`;
      return `in ${hours} hour${hours !== 1 ? 's' : ''}`;
    }

    if (isTomorrow(inputDate)) {
      return 'tomorrow';
    }

    if (days < 7) {
      return `in ${days} day${days !== 1 ? 's' : ''}`;
    }

    if (weeks < 4) {
      return `in ${weeks} week${weeks !== 1 ? 's' : ''}`;
    }

    if (months < 12) {
      return `in ${months} month${months !== 1 ? 's' : ''}`;
    }

    return `in ${years} year${years !== 1 ? 's' : ''}`;
  }
}

function convertTimeToTimezone(timeString, sourceTimezone, targetTimezone) {
  // Validate input
  if (!/^\d{2}:\d{2}$/.test(timeString)) {
    throw new Error('Invalid time format. Use HH:mm (24-hour format)');
  }

  // Parse the input time
  const [hours, minutes] = timeString.split(':').map(Number);

  // Create a Date object in the source timezone
  const sourceDate = new Date().toLocaleString('en-US', {
    timeZone: sourceTimezone,
  });
  const sourceDateObj = new Date(sourceDate);
  sourceDateObj.setHours(hours, minutes, 0, 0);

  // Convert to target timezone
  const targetTime = sourceDateObj.toLocaleString('en-US', {
    timeZone: targetTimezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  // Extract and format time
  const [targetTimeString] = targetTime.split(',').reverse();
  return targetTimeString.trim();
}

function getTimezoneDateTime(timeZone) {
  try {
    // Validate timezone input
    if (!timeZone || typeof timeZone !== 'string') {
      throw new Error('Invalid timezone provided');
    }

    // Create a date object in the specified time zone
    const fullDateTime = new Date().toLocaleString('en-US', {
      timeZone: timeZone,
      dateStyle: 'full',
      timeStyle: 'long',
    });

    // Get the current time in the specified time zone
    const time = new Date().toLocaleTimeString('en-US', {
      timeZone: timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    // Get the current date in the specified time zone
    const date = new Date().toLocaleDateString('en-US', {
      timeZone: timeZone,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    return {
      fullDateTime,
      time,
      date,
      timeZone,
    };
  } catch (error) {
    throw new Error(
      `Unable to retrieve time for timezone ${timeZone}. Error: ${error.message}`,
    );
  }
}

function toSeconds(timeString) {
  const a = timeString.split(':').reverse();
  let seconds = 0;

  if (+a[2]) seconds += +a[2] * 60 * 60;
  if (+a[1]) seconds += +a[1] * 60;
  if (+a[0]) seconds += +a[0];

  return seconds;
}

function toSecondsFromHMS(hours, minutes, seconds) {
  let outputSeconds = 0;
  if (hours) outputSeconds += +hours * 60 * 60;
  if (minutes) outputSeconds += +minutes * 60;
  if (seconds) outputSeconds += +seconds;
  return outputSeconds;
}

function forHumans(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return 'Invalid input';
  }

  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;

  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(remainingSeconds).padStart(2, '0')}s`;
}

// MARK: - Style related

/**
 * Dims the content of the provided element by adding a semi-transparent overlay
 * @param {HTMLElement} element - The DOM element to dim
 * @param {Object} options - Optional configuration
 * @param {number} options.opacity - Opacity level (0 to 1, default: 0.5)
 * @param {string} options.color - Color of the dim overlay (default: 'black')
 * @param {boolean} options.animate - Whether to animate the dimming (default: false)
 * @param {number} options.duration - Animation duration in ms (default: 300)
 * @return {Function} A function that removes the dimming effect when called
 */
function dimElement(element, options = {}) {
  // Default options
  const config = {
    opacity: options.opacity !== undefined ? options.opacity : 0.8,
    color: options.color || 'black',
    animate: options.animate || false,
    duration: options.duration || 300,
  };

  // Store original position if not already positioned
  const originalPosition = window.getComputedStyle(element).position;
  if (originalPosition === 'static') {
    element.style.position = 'relative';
  }

  // Create overlay element
  const overlay = document.createElement('div');

  // Set overlay styles
  const overlayStyles = {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    backgroundColor: config.color,
    opacity: config.animate ? 0 : config.opacity,
    transition: config.animate ? `opacity ${config.duration}ms ease` : 'none',
    pointerEvents: 'none',
    zIndex: 1,
  };

  // Apply styles to overlay
  Object.assign(overlay.style, overlayStyles);

  // Add class for potential styling/selection
  overlay.classList.add('element-dim-overlay');

  // Append overlay to element
  element.appendChild(overlay);

  // Trigger animation if enabled
  if (config.animate) {
    // Force a reflow to ensure the transition works
    overlay.offsetHeight;
    overlay.style.opacity = config.opacity;
  }

  // Return function to remove the dimming effect
  return function undim() {
    if (config.animate) {
      overlay.style.opacity = 0;

      setTimeout(() => {
        element.removeChild(overlay);
        if (originalPosition === 'static') {
          element.style.position = originalPosition;
        }
      }, config.duration);
    } else {
      element.removeChild(overlay);
      if (originalPosition === 'static') {
        element.style.position = originalPosition;
      }
    }
  };
}

function getStyleOrComputedStyle(element, property) {
  return element.style[property]
    ? element.style[property]
    : getComputedStyle(element)[property];
}

function addStyle(css) {
  const allStyleEls = document.head.querySelectorAll(`style`);
  let alreadyExists;
  allStyleEls.forEach(styleEl => {
    if (styleEl.innerText === css) {
      alreadyExists = true;
    }
  });
  if (alreadyExists) return; // 🛑
  const newStyleEl = generateElements(
    `<style>${css}</style>`,
    document.head,
    true,
  );
  return newStyleEl;
}

function style(targetEl, css, debug) {
  if (!(targetEl && css)) {
    console.warn('style() requires both targetEl and css parameters');
    return;
  }
  css
    .split(';')
    .map(d => d.trim())
    .filter(Boolean)
    .forEach(declaration => {
      const idx = declaration.indexOf(':');
      if (idx === -1) return;
      const property = declaration.slice(0, idx).trim();
      const value = declaration.slice(idx + 1).trim();
      if (debug) console.log(property, value);
      const camelProp = property.replace(/-([a-z])/g, (_, c) =>
        c.toUpperCase(),
      );
      targetEl.style[camelProp] = value;
    });
}

function positionRelativeToElement(
  targetEl,
  staticEl,
  x = 0,
  y = 0,
  positionProperty = 'absolute',
) {
  var rect = staticEl.getBoundingClientRect();
  style(
    targetEl,
    `
        position: ${positionProperty};
        left: ${rect.left + x}px;
        top: ${rect.top + y}px;
        zIndex: 1
    `,
  );
}

// MARK: Time related

function asyncTimeout(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function timer(interval = 1000, tick = null, done = null) {
  let timerInterval;
  let timeLeft;
  let isPaused = false;

  function startTimer(timerDuration) {
    timeLeft = timerDuration; // Set the initial time
    isPaused = false; // Reset paused state
    timerInterval = setInterval(() => {
      if (timeLeft <= 0) {
        clearInterval(timerInterval);
        done();
      } else {
        tick(timeLeft);
        timeLeft--; // Decrease time left
      }
    }, interval);
  }

  function pauseTimer() {
    if (!isPaused) {
      clearInterval(timerInterval); // Stop the timer
      isPaused = true; // Set paused state
      console.log('Timer paused');
    }
  }

  function resumeTimer() {
    if (isPaused) {
      startTimer(timeLeft); // Resume with remaining time
      console.log('Timer resumed');
    }
  }

  function updateTimer(newDuration) {
    clearInterval(timerInterval); // Clear existing interval
    startTimer(newDuration); // Start with new duration
  }

  return { startTimer, pauseTimer, resumeTimer, updateTimer };
}

//  MARK: Central mutation observer

// Central MutationObserver manager
/**
 * A single registered callback for a CSS selector, with its own record of
 * which elements it has already been run against.
 *
 * @typedef {Object} ObserverSubscription
 * @property {string} selector
 * @property {(el: Element) => void} callback
 * @property {WeakSet<Element>} seen
 * @property {Document | Element | DocumentFragment} parentEl
 * @property {string | RegExp | ((text: string, el: Element) => boolean) | null} textToMatch
 * @property {boolean} once
 * @property {boolean} attributes
 * @property {string[] | undefined} attributeFilter
 * @property {boolean} active
 */

/**
 * Shared MutationObserver that dispatches newly added DOM elements to
 * selector-based callbacks. Uses a single observer for all subscriptions.
 */
const CentralObserverManager = (function createCentralObserverManager() {
  /** @type {Set<ObserverSubscription>} */
  const subscriptions = new Set();

  let isObserving = false;
  let currentConfigKey = '';

  const observer = new MutationObserver(handleMutations);

  /**
   * Checks whether `el` matches the optional `textToMatch` condition.
   * Uses `textContent` instead of `innerText` to avoid triggering layout reflows.
   *
   * @param {Element} el
   * @param {ObserverSubscription['textToMatch']} textToMatch
   * @returns {boolean}
   */
  function matchesText(el, textToMatch) {
    if (textToMatch == null) return true;
    const text = el.textContent ?? '';

    if (typeof textToMatch === 'string') {
      return text.includes(textToMatch);
    }
    if (textToMatch instanceof RegExp) {
      if (textToMatch.global || textToMatch.sticky) {
        textToMatch.lastIndex = 0;
      }
      return textToMatch.test(text);
    }
    if (typeof textToMatch === 'function') {
      return Boolean(textToMatch(text, el));
    }
    return false;
  }

  /**
   * Ensures `el` is within `parentEl` (strict descendant when `parentEl` is an Element).
   *
   * @param {Element} el
   * @param {Document | Element | DocumentFragment} parentEl
   * @returns {boolean}
   */
  function isWithinScope(el, parentEl) {
    if (parentEl === document) return el.isConnected;
    return el !== parentEl && parentEl.contains(el);
  }

  /**
   * Recomputes the minimal MutationObserver options needed for active subscriptions.
   * Disconnects completely when no subscriptions remain.
   */
  function updateObserverConfig() {
    if (subscriptions.size === 0) {
      if (isObserving) {
        observer.disconnect();
        isObserving = false;
        currentConfigKey = '';
      }
      return;
    }

    let needCharData = false;
    let needAttrs = false;
    let allAttrsFiltered = true;
    const attrFilterSet = new Set();

    for (const sub of subscriptions) {
      if (sub.textToMatch != null) {
        needCharData = true;
      }
      if (sub.attributes) {
        needAttrs = true;
        if (
          Array.isArray(sub.attributeFilter) &&
          sub.attributeFilter.length > 0
        ) {
          for (const attr of sub.attributeFilter) {
            attrFilterSet.add(attr);
          }
        } else {
          allAttrsFiltered = false;
        }
      }
    }

    /** @type {MutationObserverInit} */
    const config = {
      childList: true,
      subtree: true,
    };

    if (needCharData) {
      config.characterData = true;
    }

    if (needAttrs) {
      config.attributes = true;
      if (allAttrsFiltered && attrFilterSet.size > 0) {
        config.attributeFilter = [...attrFilterSet];
      }
    }

    const nextConfigKey = JSON.stringify(config);
    if (isObserving && nextConfigKey === currentConfigKey) {
      return;
    }

    // Flush any queued records before reconfiguring the observer.
    if (isObserving) {
      const pending = observer.takeRecords();
      if (pending.length > 0) {
        handleMutations(pending);
      }
    }

    // Observing `document` directly works even at `@run-at document-start`
    // before `document.documentElement` or `document.body` exists.
    observer.observe(document, config);
    isObserving = true;
    currentConfigKey = nextConfigKey;
  }

  /**
   * @param {ObserverSubscription} sub
   */
  function removeSubscription(sub) {
    if (!sub.active) return;
    sub.active = false;
    subscriptions.delete(sub);
    updateObserverConfig();
  }

  /**
   * Attempts to fire `sub.callback` for `el` if all conditions are satisfied.
   *
   * @param {ObserverSubscription} sub
   * @param {Element} el
   */
  function tryInvoke(sub, el) {
    if (!sub.active || sub.seen.has(el)) return;
    if (!isWithinScope(el, sub.parentEl)) return;
    if (!matchesText(el, sub.textToMatch)) return;

    // Mark seen only AFTER text matches so elements whose text arrives later
    // can still be matched on subsequent text/child mutations.
    sub.seen.add(el);

    if (sub.once) {
      removeSubscription(sub);
    }

    try {
      sub.callback(el);
    } catch (err) {
      console.error(
        `[CentralObserverManager] Callback error for "${sub.selector}":`,
        err,
      );
    }
  }

  /**
   * Processes a batch of MutationRecords efficiently.
   *
   * @param {MutationRecord[]} mutations
   */
  function handleMutations(mutations) {
    if (subscriptions.size === 0 || mutations.length === 0) return;

    /** @type {Set<Element>} */
    const addedElements = new Set();
    /** @type {Set<Element>} */
    const textCheckTargets = new Set();
    /** @type {Set<Element>} */
    const attrCheckTargets = new Set();

    let hasTextSubs = false;
    let hasAttrSubs = false;
    for (const sub of subscriptions) {
      if (sub.textToMatch != null) hasTextSubs = true;
      if (sub.attributes) hasAttrSubs = true;
      if (hasTextSubs && hasAttrSubs) break;
    }

    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];

      if (m.type === 'childList') {
        const added = m.addedNodes;
        for (let j = 0; j < added.length; j++) {
          const node = added[j];
          // Skip non-elements and transient nodes already detached in the same tick.
          if (node.nodeType === 1 && node.isConnected) {
            addedElements.add(/** @type {Element} */ (node));
          }
        }

        // Text can be added/changed via childList (e.g., `el.textContent = 'foo'`
        // inserts a Text node, or a child <span> with text is appended/removed).
        if (hasTextSubs && m.target.isConnected) {
          const targetEl =
            m.target.nodeType === 1
              ? /** @type {Element} */ (m.target)
              : m.target.parentElement;
          if (targetEl) textCheckTargets.add(targetEl);
        }
      } else if (m.type === 'characterData' && hasTextSubs) {
        const parent = m.target.parentElement;
        if (parent && parent.isConnected) {
          textCheckTargets.add(parent);
        }
      } else if (m.type === 'attributes' && hasAttrSubs) {
        const target = /** @type {Element} */ (m.target);
        if (target.nodeType === 1 && target.isConnected) {
          attrCheckTargets.add(target);
        }
      }
    }

    // Deduplicate nested added nodes: if an ancestor is in `addedElements`,
    // scanning the ancestor will already cover all of its descendants.
    /** @type {Element[]} */
    const rootsToScan = [];
    for (const el of addedElements) {
      let parent = el.parentElement;
      let coveredByAncestor = false;
      while (parent) {
        if (addedElements.has(parent)) {
          coveredByAncestor = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (!coveredByAncestor) {
        rootsToScan.push(el);
      }
    }

    const activeSubs = [...subscriptions];

    for (const sub of activeSubs) {
      if (!sub.active) continue;

      // 1. Scan newly inserted element subtrees
      for (let i = 0; i < rootsToScan.length; i++) {
        if (!sub.active) break;
        const root = rootsToScan[i];

        if (
          sub.parentEl !== document &&
          !sub.parentEl.contains(root) &&
          !root.contains(sub.parentEl)
        ) {
          continue;
        }

        if (root.matches(sub.selector)) {
          tryInvoke(sub, root);
          if (!sub.active) break;
        }

        const descendants = root.querySelectorAll(sub.selector);
        for (let j = 0; j < descendants.length; j++) {
          if (!sub.active) break;
          tryInvoke(sub, descendants[j]);
        }
      }

      // 2. Re-check ancestors where text/children mutated (for textToMatch)
      if (sub.active && sub.textToMatch != null && textCheckTargets.size > 0) {
        const visitedAncestors = new Set();
        for (const target of textCheckTargets) {
          if (!sub.active) break;
          let cur = target;
          while (cur && cur.nodeType === 1) {
            if (visitedAncestors.has(cur)) break;
            visitedAncestors.add(cur);

            if (cur.matches(sub.selector)) {
              tryInvoke(sub, cur);
              if (!sub.active) break;
            }
            if (cur === sub.parentEl) break;
            cur = cur.parentElement;
          }
        }
      }

      // 3. Re-check elements where attributes mutated (only if opted in)
      if (sub.active && sub.attributes && attrCheckTargets.size > 0) {
        for (const target of attrCheckTargets) {
          if (!sub.active) break;
          if (
            sub.parentEl !== document &&
            !sub.parentEl.contains(target) &&
            !target.contains(sub.parentEl)
          ) {
            continue;
          }

          if (target.matches(sub.selector)) {
            tryInvoke(sub, target);
            if (!sub.active) break;
          }

          // Covers selectors like `.loaded .btn` and `:has(...)` when an
          // attribute changes on an ancestor or descendant.
          const descendants = target.querySelectorAll(sub.selector);
          for (let j = 0; j < descendants.length; j++) {
            if (!sub.active) break;
            tryInvoke(sub, descendants[j]);
          }

          let ancestor = target.parentElement;
          while (sub.active && ancestor) {
            if (ancestor.matches(sub.selector)) {
              tryInvoke(sub, ancestor);
            }
            ancestor = ancestor.parentElement;
          }
        }
      }
    }
  }

  /**
   * Registers a selector subscription, runs an initial scan, and starts observing.
   *
   * @param {string} selector
   * @param {(el: Element) => void} callback
   * @param {Object} [options]
   * @param {Document | Element | DocumentFragment} [options.parentEl=document]
   * @param {ObserverSubscription['textToMatch']} [options.textToMatch=null]
   * @param {boolean} [options.once=false]
   * @param {boolean} [options.attributes=false]
   * @param {string[]} [options.attributeFilter]
   * @param {AbortSignal | null} [options.signal=null]
   * @returns {() => void} Unsubscribe function
   */
  function subscribe(selector, callback, options = {}) {
    const {
      parentEl = document,
      textToMatch = null,
      once = false,
      attributes = false,
      attributeFilter = undefined,
      signal = null,
    } = options;

    if (typeof selector !== 'string' || !selector.trim()) {
      throw new TypeError('Selector must be a non-empty string.');
    }
    if (!parentEl || typeof parentEl.querySelectorAll !== 'function') {
      throw new TypeError(
        'parentEl must be a Document, Element, or DocumentFragment.',
      );
    }
    if (signal?.aborted) {
      return () => {};
    }

    /** @type {ObserverSubscription} */
    const sub = {
      selector,
      callback,
      seen: new WeakSet(),
      parentEl,
      textToMatch,
      once,
      attributes,
      attributeFilter,
      active: true,
    };

    // Initial scan (also validates the CSS selector synchronously).
    const initialMatches = parentEl.querySelectorAll(selector);
    for (let i = 0; i < initialMatches.length; i++) {
      if (!sub.active) break;
      tryInvoke(sub, initialMatches[i]);
    }

    // If `once: true` already matched and resolved during the initial scan, no need to observe.
    if (!sub.active) {
      return () => {};
    }

    subscriptions.add(sub);
    updateObserverConfig();

    const onAbort = () => unsubscribe();
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    function unsubscribe() {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
      removeSubscription(sub);
    }

    return unsubscribe;
  }

  return {
    subscribe,
    get subscriptionCount() {
      return subscriptions.size;
    },
  };
})();

/**
 * Runs a callback for every element matching a selector, now and in the future.
 *
 * @param {string} selector
 * @param {(el: Element) => void} callback
 * @param {Object} [options]
 * @param {Document | Element | DocumentFragment} [options.parentEl=document]
 * @param {string | RegExp | ((text: string, el: Element) => boolean) | null} [options.textToMatch=null]
 * @param {boolean} [options.attributes=false]
 * @param {string[]} [options.attributeFilter]
 * @param {AbortSignal | null} [options.signal=null]
 * @returns {() => void} Call to stop observing for this subscription
 */
function waitForEach(selector, callback, options = {}) {
  if (typeof callback !== 'function') {
    throw new TypeError('waitForEach: callback must be a function.');
  }
  return CentralObserverManager.subscribe(selector, callback, {
    ...options,
    once: false,
  });
}

/**
 * Waits for an element matching a selector and optional text within a scope.
 * When text is specified, the wait also detects text added after the element
 * itself has been inserted. Attribute changes are observed so selectors that
 * depend on attributes can match after an element has been inserted.
 *
 * @param {string} selector
 * @param {string | RegExp | ((text: string, el: Element) => boolean) | null} [textToMatch=null]
 * @param {Document | Element | DocumentFragment} [parentEl=document]
 * @param {number} [timeOut=0] Timeout in ms (0 or omitted = wait indefinitely)
 * @returns {Promise<Element>}
 * @example
 * ```js
 * const button = await waitFor('.chapter-title[title="View chapter"]');
 * ```
 */
function waitFor(
  selector,
  textToMatch = null,
  parentEl = document,
  timeOut = 0,
) {
  return new Promise((resolve, reject) => {
    let timerId = null;
    let unsubscribe = null;

    const cleanup = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    };

    if (
      typeof timeOut === 'number' &&
      timeOut > 0 &&
      Number.isFinite(timeOut)
    ) {
      timerId = setTimeout(() => {
        cleanup();
        const err = new Error(
          `waitFor timed out after ${timeOut}ms for selector "${selector}"`,
        );
        err.name = 'TimeoutError';
        reject(err);
      }, timeOut);
    }

    try {
      unsubscribe = CentralObserverManager.subscribe(
        selector,
        el => {
          cleanup();
          resolve(el);
        },
        {
          parentEl,
          textToMatch,
          attributes: true,
          once: true,
        },
      );
    } catch (err) {
      cleanup();
      reject(err);
    }
  });
}

// Example implementation of markAndFilter using the consolidated observer
function markAndFilterCOM(
  itemSelector,
  uidSelector = 'a',
  uidAttribute,
  uidRegex,
) {
  // Initialize filter list from storage
  let filterList = GM_getValue('filterList', []);
  let filteredCountAllTime = GM_getValue('filteredCount', 0);

  createFilteredCountDiv();

  // Set up scroll detection using throttled scroll handler
  const scrollHandler = throttle(event => {
    document.querySelectorAll(itemSelector).forEach(item => {
      if (isScrolledPast(item)) {
        // Extract the unique ID from the element
        const uniqueId = getUid(item);
        if (!uniqueId) return;

        if (!filterList.includes(uniqueId)) {
          // Add the ID to the filter list
          filterList.push(uniqueId);
          // Ensure unique values
          filterList = [...new Set(filterList)];
          // Save to storage
          GM_setValue('filterList', filterList);
        }
      }
    });
  }, 200);

  window.addEventListener('scroll', scrollHandler);

  // Filter items as they appear in the page
  waitForEach(itemSelector, item => {
    // Extract the unique ID using the same method as above
    const uniqueId = getUid(item);

    if (uniqueId && filterList.includes(uniqueId)) {
      // Increase the filtered count
      filteredCountAllTime++;
      GM_setValue('filteredCount', filteredCountAllTime);

      // Update the counter display
      document.getElementById('filteredCountDiv').textContent =
        filteredCountAllTime;

      // Get information for the replacement div
      const title = item.querySelector('h2, h3, a')?.textContent || 'Link';
      const permalink =
        item.getAttribute('permalink') ||
        item.querySelector('a')?.getAttribute('href') ||
        '#';

      // Replace with filtered message
      const filterNoticeEl = replaceWith(
        item,
        `
        <div>
          <hr>
          <div>Filtered</div>
          <a target="_blank" href="${permalink}">${title}</a>
        </div>
      `,
      );
      style(
        filterNoticeEl,
        `
        outline: 2px solid red;
      `,
      );
    }
  });

  function getUid(itemEl) {
    const uidEl = itemEl.querySelector(uidSelector);
    if (!uidEl) return null;

    const uidAttrVal = uidAttribute
      ? uidEl.getAttribute(uidAttribute)
      : uidEl.textContent;

    if (!uidAttrVal) return null;

    const uid = uidRegex ? uidAttrVal.match(uidRegex)?.[1] : uidAttrVal;

    return uid;
  }

  function isScrolledPast(element) {
    const rect = element.getBoundingClientRect();
    return rect.bottom < 0; // Element has scrolled off the top of the viewport
  }

  // Helper throttle function
  function throttle(func, limit) {
    let inThrottle;
    return function () {
      const args = arguments;
      const context = this;
      if (!inThrottle) {
        func.apply(context, args);
        inThrottle = true;
        setTimeout(() => (inThrottle = false), limit);
      }
    };
  }

  // Create UI for filtered count if it doesn't exist
  function createFilteredCountDiv() {
    if (document.getElementById('filteredCountDiv')) return;

    const countDiv = document.createElement('div');
    countDiv.id = 'filteredCountDiv';
    countDiv.style.position = 'fixed';
    countDiv.style.top = '10px';
    countDiv.style.right = '10px';
    countDiv.style.padding = '5px';
    countDiv.style.backgroundColor = 'rgba(0,0,0,0.7)';
    countDiv.style.color = 'white';
    countDiv.style.borderRadius = '5px';
    countDiv.style.zIndex = '9999';
    countDiv.textContent = filteredCountAllTime;
    document.body.appendChild(countDiv);
  }

  // Return methods for manual control
  return {
    addToFilter: uniqueId => {
      if (!filterList.includes(uniqueId)) {
        filterList.push(uniqueId);
        GM_setValue('filterList', filterList);
      }
    },
    removeFromFilter: uniqueId => {
      filterList = filterList.filter(id => id !== uniqueId);
      GM_setValue('filterList', filterList);
    },
    clearFilters: () => {
      GM_setValue('filterList', []);
      GM_setValue('filteredCount', 0);
      document.getElementById('filteredCountDiv').textContent = '0';
    },
    cleanup: () => {
      window.removeEventListener('scroll', scrollHandler);
    },
  };
}

/**
 * Result info passed to the `onProcessed` callback.
 * @typedef {Object} ProcessedInfo
 * @property {string|null} id - The element's unique ID, or null if none was found.
 * @property {'marked'|'unmarked'|'skipped'} status - `marked`: filtered/replaced; `unmarked`: left in place with a Mark button; `skipped`: no ID, left untouched.
 * @property {boolean} isMarked - Shorthand for `status === 'marked'`.
 * @property {Element} currentEl - The element now in the DOM (the replacement if one was created, otherwise the original).
 * @property {Element|null} parentEl - The matched parent container, if `parentSelector` was given.
 */

/**
 * Adds a "Mark" button to each matching element and filters elements that were
 * marked previously. Marks persist via GM storage.
 *
 * @param {Object} options - Configuration options.
 * @param {string} options.mainSelector - Selector for the elements to make markable.
 * @param {string} [options.uidElSelector='a'] - Selector (inside each element) for the node holding the unique ID.
 * @param {string} [options.hrefElSelector=options.uidElSelector] - Selector (inside each element) for the link used by the default replacement.
 * @param {string|null} [options.parentSelector=null] - Ancestor selector; the ancestor is hidden when all its markable children are marked.
 * @param {string} [options.uidAttr='href'] - Attribute of the ID node that holds the unique ID.
 * @param {boolean} [options.dynamic=false] - Use `waitForEach` for content that loads over time. When false, all elements are collected in one pass.
 * @param {ParentNode} [options.root=document] - Root to search in when `dynamic` is false.
 * @param {function(Element): (Element|void)|null} [options.onMarked=null] - Custom handler for marked elements. May return the replacement element.
 * @param {function(Element, ProcessedInfo): void|null} [options.onProcessed=null] - Runs after each element is processed (and again after a manual click-to-mark).
 * @param {function(string): string} [options.normalizeId] - Transforms raw IDs before lookup/storage.
 * @param {string} [options.storageKey='marked'] - GM storage key for the marks object.
 * @returns {void}
 *
 * @example
 * // Static page: one pass, then count what happened
 * let hidden = 0;
 * makeMarkable({
 *   mainSelector: '.card',
 *   parentSelector: '.section',
 *   onProcessed: (el, { isMarked }) => { if (isMarked) hidden++; },
 * });
 *
 * @example
 * // Dynamic page
 * makeMarkable({ mainSelector: '.card', dynamic: true });
 */
function makeMarkable({
  mainSelector,
  uidElSelector = 'a',
  hrefElSelector = uidElSelector,
  parentSelector = null,
  uidAttr = 'href',
  dynamic = false,
  root = document,
  onMarked = null,
  onProcessed = null,
  normalizeId = id => id,
  storageKey = 'marked',
}) {
  mainSelector = `${mainSelector}:has(${uidElSelector})`;
  /**
   * Reads the marks object from storage.
   * @returns {Object<string, number>} Map of ID to the timestamp it was marked.
   */
  const load = () => GM_getValue(storageKey, {});

  let marked = load();

  /**
   * Extracts the normalized unique ID from an element.
   * @param {Element} el - The element to inspect.
   * @returns {string|null} The ID, or null if not found.
   */
  const getId = el => {
    const raw = el.querySelector(uidElSelector)?.getAttribute(uidAttr);
    return raw ? normalizeId(raw) : null;
  };

  /**
   * Persists a mark, re-reading storage first so other tabs' marks survive.
   * @param {string} id - The ID to mark.
   * @returns {void}
   */
  const saveMark = id => {
    marked = { ...load(), [id]: Date.now() };
    GM_setValue(storageKey, marked);
  };

  /**
   * Hides the parent container if it has no unmarked children left, else shows it.
   * @param {Element|null} parentEl - The parent container.
   * @returns {void}
   */
  const updateParent = parentEl => {
    if (!parentEl) return;
    const remaining = parentEl.querySelector(
      `${mainSelector}:not([data-marked])`,
    );
    parentEl.style.display = remaining ? '' : 'none';
  };

  /**
   * Applies the marked treatment (custom handler or default replacement).
   * @param {Element} el - The element to filter.
   * @param {Element|null} parentEl - The parent container to refresh.
   * @returns {Element} The element now representing it in the DOM.
   */
  const applyMarked = (el, parentEl) => {
    el.dataset.marked = '';
    const result = (onMarked || replaceMarkedElement)(el);
    updateParent(parentEl);
    return result instanceof Element ? result : el;
  };

  /**
   * Invokes the `onProcessed` callback, if provided.
   * @param {Element} el - The original element.
   * @param {ProcessedInfo} info - Details about the outcome.
   * @returns {void}
   */
  const notify = (el, info) => {
    if (onProcessed) onProcessed(el, info);
  };

  /**
   * Processes a single element: filters it if marked, otherwise adds the button.
   * Always calls `onProcessed` at the end, whatever the outcome.
   * @param {Element} el - The element to process.
   * @returns {void}
   */
  const processElement = el => {
    if ('markableInit' in el.dataset) return;
    el.dataset.markableInit = '';

    const parentEl = parentSelector ? el.closest(parentSelector) : null;
    const id = getId(el);

    if (!id) {
      notify(el, {
        id,
        status: 'skipped',
        isMarked: false,
        currentEl: el,
        parentEl,
      });
      throw new Error(
        `Element does not contain a unique ID using selector "${uidElSelector}" and attribute "${uidAttr}".`,
      );
    }

    if (id in marked) {
      const currentEl = applyMarked(el, parentEl);
      notify(el, {
        id,
        status: 'marked',
        isMarked: true,
        currentEl,
        parentEl,
      });
      return;
    }

    if (getComputedStyle(el).position === 'static') {
      style(el, 'position: relative');
    }

    const markBtnEl = generateElements(
      '<button type="button">Mark</button>',
      el,
    );
    console.log(markBtnEl);
    markBtnEl.title = `id: ${id}`;
    markBtnEl.style.setProperty('width', 'min-content', 'important');
    markBtnEl.style.setProperty('height', 'min-content', 'important');
    style(
      markBtnEl,
      `
      font-size: 0.8rem;
      position: absolute;
      top: 0;
      right: 0;
      z-index: 1000;
      background-color: red;
      color: white;
      border: none;
      padding: 5px;
      cursor: pointer;
    `,
    );
    markBtnEl.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      saveMark(id);
      const currentEl = applyMarked(el, parentEl);
      notify(el, {
        id,
        status: 'marked',
        isMarked: true,
        currentEl,
        parentEl,
      });
    });

    updateParent(parentEl);
    notify(el, {
      id,
      status: 'unmarked',
      isMarked: false,
      currentEl: el,
      parentEl,
    });
  };

  if (dynamic) waitForEach(mainSelector, processElement);
  else root.querySelectorAll(mainSelector).forEach(processElement);

  /**
   * Default handler for marked elements: replaces them with a compact link.
   * @param {Element} el - The element to replace.
   * @returns {HTMLAnchorElement} The replacement link.
   */
  function replaceMarkedElement(el) {
    const a = generateElements('<a target="_blank"></a>');
    a.classList.add('marked-link');
    a.href = el.querySelector(hrefElSelector)?.href || '#';
    a.textContent = el.textContent.replace(/\s+/g, ' ').trim();
    style(
      a,
      `
      display: inline-block;
      margin: 5px;
      padding: 5px;
      border: 1px solid yellow;
      white-space: nowrap;
      overflow: hidden;        
      text-overflow: ellipsis; 
      max-width: 600px;        
    `,
    );
    el.replaceWith(a);
    return a;
  }
}

// MARK: Mutation Observer

async function waitForThenObserve(selector, callback) {
  const element = await waitFor(selector);
  const observer = new MutationObserver(() => {
    callback(element);
  });
  observer.observe(element, {
    childList: true,
    subtree: true,
    attributes: true,
  });
}

function markAndFilter(
  itemSelector,
  uidSelector = 'a',
  uidAttribute,
  uidRegex,
  locationHrefRegex,
  addOverlay = true,
  filterNoticeHtml = null,
) {
  // Initialize filter list from storage
  let filterList = GM_getValue('filterList', []);
  let filteredCountAllTime = GM_getValue('filteredCount', 0);

  createFilteredCountDiv();

  // Set up scroll detection to mark items that are scrolled past
  lazyLoadScrollPast(itemSelector, item => {
    if (locationHrefRegex) {
      const locationHref = window.location.href;
      if (!locationHref.match(locationHrefRegex)) {
        console.log(
          'markAndFilter: locationHrefRegex does not match, exiting function.',
        );
        return;
      }
    }

    // Extract the unique ID from the element
    const uniqueId = getUid(item);
    if (!uniqueId) {
      console.log('Unique ID not found');
      return;
    }

    if (uniqueId && !filterList.includes(uniqueId)) {
      // Add the ID to the filter list
      filterList.push(uniqueId);
      // Ensure unique values
      filterList = [...new Set(filterList)];
      // Save to storage
      GM_setValue('filterList', filterList);
      if (addOverlay) dimElement(item);
    }
  });

  // Filter items as they appear in the page
  waitForEach(itemSelector, item => {
    if (locationHrefRegex) {
      const locationHref = window.location.href;
      if (!locationHref.match(locationHrefRegex)) {
        return;
      }
    }

    // Extract the unique ID using the same method as above
    const uniqueId = getUid(item);

    if (uniqueId && filterList.includes(uniqueId)) {
      // Increase the filtered count
      filteredCountAllTime++;
      GM_setValue('filteredCount', filteredCountAllTime);

      // Update the counter display
      document.getElementById('filteredCountDiv').textContent =
        filteredCountAllTime;

      if (filterNoticeHtml === ``) {
        item.style.display = 'none';
        return;
      }

      // Get information for the replacement div
      const title = item.querySelector('h2, h3, a')?.textContent || 'Link';
      const permalink =
        item.getAttribute('permalink') ||
        item.querySelector('a')?.getAttribute('href') ||
        '#';

      // Replace with filtered message
      if (filterNoticeHtml) {
        const customFilterNoticeEl = replaceWith(item, filterNoticeHtml);
        const filterNoticeContent = `
          <a target="_blank" href="${permalink}">${title}</a>
        `;
        customFilterNoticeEl.appendChild(generateElements(filterNoticeContent));
      } else {
        const filterNoticeEl = replaceWith(
          item,
          `
        <div>
          <hr>
          <div>Filtered</div>
          <a target="_blank" href="${permalink}">${title}</a>
        </div>
      `,
        );
        style(
          filterNoticeEl,
          `
        outline: 2px solid red;
      `,
        );
      }

      // Alternative: completely remove the item
      // item.remove();
    }
  });

  function getUid(itemEl) {
    const uidEl = itemEl.querySelector(uidSelector);
    const uidAttrVal = uidAttribute
      ? uidEl.getAttribute(uidAttribute)
      : uidEl.textContent;
    const uid = uidRegex ? uidAttrVal.match(uidRegex)?.[1] : uidAttrVal;
    return uid;
  }

  // Create UI for filtered count if it doesn't exist
  function createFilteredCountDiv() {
    if (document.getElementById('filteredCountDiv')) return;

    const countDiv = document.createElement('div');
    countDiv.id = 'filteredCountDiv';
    countDiv.style.position = 'fixed';
    countDiv.style.top = '10px';
    countDiv.style.right = '10px';
    countDiv.style.padding = '5px';
    countDiv.style.backgroundColor = 'rgba(0,0,0,0.7)';
    countDiv.style.color = 'white';
    countDiv.style.borderRadius = '5px';
    countDiv.style.zIndex = '9999';
    countDiv.textContent = filteredCountAllTime;
    document.body.appendChild(countDiv);
  }

  // Return methods for manual control
  return {
    addToFilter: uniqueId => {
      if (!filterList.includes(uniqueId)) {
        filterList.push(uniqueId);
        GM_setValue('filterList', filterList);
      }
    },
    removeFromFilter: uniqueId => {
      filterList = filterList.filter(id => id !== uniqueId);
      GM_setValue('filterList', filterList);
    },
    clearFilters: () => {
      GM_setValue('filterList', []);
      GM_setValue('filteredCount', 0);
      document.getElementById('filteredCountDiv').textContent = '0';
    },
  };
}

function waitNotExist(selector) {
  return new Promise(resolve => {
    if (!document.querySelector(selector)) {
      return resolve('at start');
    }

    const observer = new MutationObserver(() => {
      if (!document.querySelector(selector)) {
        observer.disconnect();
        return resolve('observer');
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
  });
}
function waitForAll(selector) {
  // waitFor( '[role=main]' ).then( ( els ) => {} )

  return new Promise(resolve => {
    if (document.querySelector(selector)) {
      return resolve(document.querySelectorAll(selector));
    }

    const observer = new MutationObserver(() => {
      if (document.querySelector(selector)) {
        resolve(document.querySelectorAll(selector));
        observer.disconnect();
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
  });
}

function waitForNew(selector) {
  document.querySelectorAll(selector).forEach(item => {
    item.classList.add('waitForNewDone');
  });

  return new Promise(async resolve => {
    const newEl = await waitFor(`${selector}:not(.waitForNewDone)`);
    resolve(newEl);
  });
}

function eagerLoad(selector, load, scrollableEl = window) {
  let items = [];

  // for all the elements that exist at page load
  document.querySelectorAll(selector).forEach(item => {
    items.push(item);
  });
  // for the elements that appear after page load
  let observer = new MutationObserver(mutations => {
    mutations.forEach(mutation => {
      mutation.addedNodes.forEach(item => {
        if (item.nodeType === 1 && item.matches(selector)) items.push(item);
      });
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });

  eventTrigger();
  scrollableEl.addEventListener('scroll', eventTrigger);
  'DOMContentLoaded load resize'.split(' ').forEach(event => {
    window.addEventListener(event, eventTrigger);
  });

  function eventTrigger() {
    items.forEach((item, index) => {
      if (item.getBoundingClientRect().top - window.innerHeight > 500) return; // 🛑
      items.splice(index, 1);
      load(item);
    });
  }
}
function lazyLoadWithObserver(selector, load, scrollableEl = window) {
  let items = [];

  // for all the elements that exist at page load
  document.querySelectorAll(selector).forEach(item => {
    items.push(item);
  });
  // for the elements that appear after page load
  let observer = new MutationObserver(mutations => {
    mutations.forEach(mutation => {
      mutation.addedNodes.forEach(item => {
        if (item.nodeType === 1 && item.matches(selector)) {
          items.push(item);
          lazy();
        }
      });
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });

  lazy();
  scrollableEl.addEventListener('scroll', lazy);
  'DOMContentLoaded load resize'.split(' ').forEach(event => {
    window.addEventListener(event, lazy);
  });

  function lazy() {
    items.forEach((item, index) => {
      if (!isElementInViewport(item)) return; // 🛑
      items.splice(index, 1);
      load(item);
    });
  }
}
function lazyLoadScrollPast(
  selector,
  load,
  scrollableEl = window,
  direction = 'up',
) {
  let items = [];
  let enteredViewport = new WeakSet();
  let lastScrollPosition =
    window.pageYOffset || document.documentElement.scrollTop;

  // Validate direction parameter
  if (!['up', 'down', 'both'].includes(direction)) {
    throw new Error("Direction must be 'up', 'down', or 'both'");
  }

  // Initialize with existing elements
  document.querySelectorAll(selector).forEach(item => {
    items.push(item);
  });

  // Observer for dynamically added elements
  waitForEach(selector, item => {
    items.push(item);
    checkElements();
  });

  // Check if element has passed through viewport based on direction
  function hasPassedViewport(element) {
    const rect = element.getBoundingClientRect();
    const windowHeight =
      window.innerHeight || document.documentElement.clientHeight;
    const currentScrollPosition =
      window.pageYOffset || document.documentElement.scrollTop;
    const isScrollingUp = currentScrollPosition < lastScrollPosition;

    switch (direction) {
      case 'down':
        return isScrollingUp && rect.bottom > windowHeight;
      case 'up':
        return !isScrollingUp && rect.top < 0;
      case 'both':
        return rect.bottom < 0 || rect.top > windowHeight;
      default:
        return false;
    }
  }

  // Check if element is currently in viewport
  function isInViewport(element) {
    const rect = element.getBoundingClientRect();
    const windowHeight =
      window.innerHeight || document.documentElement.clientHeight;
    return rect.top < windowHeight && rect.bottom > 0;
  }

  function checkElements() {
    const currentScrollPosition =
      window.pageYOffset || document.documentElement.scrollTop;

    items.forEach((item, index) => {
      // If element is in viewport, mark it
      if (isInViewport(item)) {
        enteredViewport.add(item);
      }
      // If element has been in viewport before and has passed through based on direction
      else if (enteredViewport.has(item) && hasPassedViewport(item)) {
        items.splice(index, 1);
        load(item);
      }
    });

    lastScrollPosition = currentScrollPosition;
  }

  // Add event listeners
  scrollableEl.addEventListener('scroll', checkElements);
  'DOMContentLoaded load resize'.split(' ').forEach(event => {
    window.addEventListener(event, checkElements);
  });

  // Initial check
  checkElements();
}
function lazyLoad(load, ...items) {
  lazy();
  'DOMContentLoaded load resize scroll'.split(' ').forEach(event => {
    window.addEventListener(event, lazy);
  });

  function lazy() {
    items.forEach((item, index) => {
      if (!isElementInViewport(item)) return; // 🛑
      items.splice(index, 1);
      load(item);
    });
  }
}

//  MARK: Page functionalities

async function setupYtDlpBtn(
  urlToDownload,
  title,
  urlSelector,
  destination,
  parentElement = null,
) {
  let ytDlpBtnEl;
  if (parentElement) {
    ytDlpBtnEl = generateElements(`<button>⬇️</button>`, parentElement);
  } else {
    ytDlpBtnEl = await waitFor('#yt-dlp-Btn');
    ytDlpBtnEl = removeListenersByCloning(ytDlpBtnEl);
  }

  ytDlpBtnEl.addEventListener('click', () => {
    if (urlSelector) urlToDownload = document.querySelector(urlSelector).href;
    invokeDownloader('ytdlp', { urlToDownload, title, destination });
  });
  style(ytDlpBtnEl, `outline: solid red 2px;`);

  return ytDlpBtnEl;
}

function downloadImgWithTextFunctionality({
  siteName,
  imageElSelector,
  getDescription,
  locationHrefCondition,
  autofocus = false,
}) {
  waitForEach(imageElSelector, imgEl => {
    // if ( !location.href.includes( locationHrefCondition ) )
    //   return;

    const imgWrapperEl = imgEl.parentElement;
    if (imgWrapperEl.querySelector('#dlBtn')) return; // 🛑

    if (autofocus) GM_setClipboard(`global-document-ready-${document.title}`);

    const dlBtnEl = generateElements(
      `<button id=dlBtn>D</button>`,
      imgWrapperEl,
    );
    style(
      dlBtnEl,
      `
            position: absolute;
            top: 0;
            right: 0;
            z-index: 1;
            background-color: black;
            color: white;
            border-radius: 5px;
            border: 5px;
        `,
    );

    dlBtnEl.addEventListener('click', () => {
      const tempImg = GM_addElement('img', {
        src: imgEl.src,
        crossorigin: 'anonymous',
      });
      tempImg.addEventListener('load', async () => {
        let blob = await fetch(imgEl.src).then(r => r.blob());
        let uri = await new Promise(resolve => {
          let reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });

        // await waitFor( '#imagefx-seed-input' );

        const uniqueFileName = generateUniqueString(20);
        const descriptionText = getDescription(imgEl);
        const finalFileName = `${siteName} - ${uniqueFileName}`;

        if (!descriptionText) {
          alert('error');
          return;
        }

        downloadText(finalFileName, descriptionText);

        const link = generateElements(`<a></a>`, document.body);
        link.setAttribute('download', `${finalFileName}.png`);
        link.setAttribute('href', uri);
        link.click();
      });
    });
  });
}

function deepLoad({
  sourceSelector,
  loadFunction,
  targetEl = null,
  lazyLoad = true,
  deepLinkSelector = 'a',
}) {
  lazyLoadWithObserver(sourceSelector, async sourceEl => {
    const deepHref = sourceEl.querySelector(deepLinkSelector)?.href;
    if (!deepHref) return; // 🛑
    const doc = await fetchDoc(deepHref);
    if (!doc) return; // 🛑
    loadFunction(sourceEl, doc);
  });
}

//  MARK: Video related

// 1. Helper function to format bytes into readable text (MB, GB)
function formatBytes(bytes, decimals = 2) {
  if (!+bytes) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

// 2. The function to get size
function getVideoSize(url) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'HEAD', // HEAD requests headers only, not the video body
      url: url,
      onload: function (response) {
        // The headers usually come as a single string, parse it
        // Case-insensitive regex to find Content-Length
        const match = response.responseHeaders.match(
          /content-length:\s*(\d+)/i,
        );

        if (match && match[1]) {
          const sizeInBytes = parseInt(match[1], 10);
          resolve({
            bytes: sizeInBytes,
            formatted: formatBytes(sizeInBytes),
          });
        } else {
          // Sometimes servers send chunked data and no total length
          reject('Content-Length header missing (Stream might be chunked).');
        }
      },
      onerror: function (err) {
        reject(err);
      },
    });
  });
}

function isVideoByExtension(url) {
  const videoExtensions = ['mp4', 'webm', 'ogg', 'mov', 'avi', 'wmv', 'mkv']; // Add more as needed
  const urlObject = new URL(url);
  const extension = urlObject.pathname.split('.').pop();
  return videoExtensions.includes(extension.toLowerCase());
}

function autoPip(videoEl) {
  // Check if PIP is supported
  if (!document.pictureInPictureEnabled) {
    console.warn('Picture-in-Picture is not supported in this browser');
    return;
  }

  let wasInViewport = isElementInViewport(videoEl);

  // Throttled scroll handler to check viewport status
  const checkViewportStatus = throttle(async () => {
    const isCurrentlyInViewport = isElementInViewport(videoEl);

    // Video left the viewport - enter PIP
    if (wasInViewport && !isCurrentlyInViewport) {
      try {
        // Only request PIP if not already in PIP mode
        if (document.pictureInPictureElement !== videoEl) {
          await videoEl.requestPictureInPicture();
        }
      } catch (error) {
        console.error('Failed to enter Picture-in-Picture mode:', error);
      }
    }

    // Video returned to viewport - exit PIP
    if (!wasInViewport && isCurrentlyInViewport) {
      try {
        // Only exit if this video is currently in PIP
        if (document.pictureInPictureElement === videoEl) {
          await document.exitPictureInPicture();
        }
      } catch (error) {
        console.error('Failed to exit Picture-in-Picture mode:', error);
      }
    }

    wasInViewport = isCurrentlyInViewport;
  }, 200);

  // Add scroll listener
  window.addEventListener('scroll', checkViewportStatus);

  // Also check on resize events
  window.addEventListener('resize', checkViewportStatus);

  // Initial check
  checkViewportStatus();

  // Return cleanup function
  return function cleanup() {
    window.removeEventListener('scroll', checkViewportStatus);
    window.removeEventListener('resize', checkViewportStatus);

    // Exit PIP if active
    if (document.pictureInPictureElement === videoEl) {
      document
        .exitPictureInPicture()
        .catch(err => console.error('Failed to exit PIP on cleanup:', err));
    }
  };
}

/**
 * Processes a video URL to get duration and/or a thumbnail frame.
 *
 * @param {string} url - Direct link to the video file.
 * @param {Object} options - Configuration object.
 * @param {boolean} [options.getDuration=true] - Whether to return the duration.
 * @param {boolean} [options.getThumbnail=true] - Whether to return a thumbnail.
 * @param {number} [options.percentage=10] - Where to capture the frame (0-100).
 * @returns {Promise<{duration?: number, thumbnail?: string}>}
 */
function getVideoInfo(url, options = {}) {
  // Set default options
  const { getDuration = true, getThumbnail = true, percentage = 10 } = options;

  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url: url,
      responseType: 'blob',
      onload: function (response) {
        if (response.status !== 200)
          return reject(`HTTP Error: ${response.status}`);
        console.log('success', response);

        const blobUrl = URL.createObjectURL(response.response);
        const video = document.createElement('video');
        video.muted = true;
        video.preload = 'metadata';

        let result = {};

        video.onloadedmetadata = () => {
          if (getDuration) {
            result.duration = video.duration;
          }

          // If thumbnail is NOT needed, resolve immediately after metadata
          if (!getThumbnail) {
            URL.revokeObjectURL(blobUrl);
            video.remove();
            return resolve(result);
          }

          // If thumbnail IS needed, jump to the requested percentage
          video.currentTime = video.duration * (percentage / 100);
        };

        video.onseeked = () => {
          // This event only triggers if getThumbnail was true and currentTime was changed
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;

          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          result.thumbnail = canvas.toDataURL('image/jpeg', 0.8);

          // Final Cleanup
          URL.revokeObjectURL(blobUrl);
          video.remove();
          resolve(result);
        };

        video.onerror = () => {
          URL.revokeObjectURL(blobUrl);
          reject('Error processing video file.');
        };

        video.src = blobUrl;
      },
      onerror: err => {
        console.log('getVideoInfo error:', err);
        const errorMsg = err.statusText
          ? `Network error: ${err.status} ${err.statusText}`
          : `Network error: Failed to load video (status: ${err.status || 'unknown'})`;
        reject(errorMsg);
      },
    });
  });
}

// MARK: Rest

/**
 * The outcome of checking a single image URL.
 *
 * @typedef {object} ImageCheckResult
 * @property {string} imageUrl - The URL that was checked.
 * @property {boolean} isWorking - `true` if the browser loaded and decoded the image.
 * @property {"loaded" | "error" | "timeout"} status - Why the check finished.
 */

/**
 * Checks whether one URL loads as an image.
 *
 * Uses an `Image` element instead of `fetch`, so cross-origin images can be
 * checked without the server sending CORS headers. Browser only.
 *
 * @param {string} imageUrl - Absolute or relative URL of the image.
 * @param {number} [timeoutMilliseconds=10000] - How long to wait before giving up.
 * @returns {Promise<ImageCheckResult>} Always resolves; it never rejects.
 *
 * @example
 * const result = await checkImageUrl("https://example.com/photo.jpg");
 * console.log(result.isWorking);
 */
function checkImageUrl(imageUrl, timeoutMilliseconds = 10000) {
  return new Promise(resolve => {
    const imageElement = new Image();

    /**
     * Cleans up the timer and listeners, then resolves the promise.
     *
     * @param {ImageCheckResult["status"]} status - Why the check finished.
     * @returns {void}
     */
    const finishCheck = status => {
      clearTimeout(timeoutHandle);
      imageElement.onload = null;
      imageElement.onerror = null;
      resolve({ imageUrl, status, isWorking: status === 'loaded' });
    };

    const timeoutHandle = setTimeout(() => {
      finishCheck('timeout');
      imageElement.src = ''; // Cancels the pending download.
    }, timeoutMilliseconds);

    imageElement.onload = () => finishCheck('loaded');
    imageElement.onerror = () => finishCheck('error');
    imageElement.src = imageUrl;
  });
}

/**
 * Checks many image URLs, running a limited number at a time.
 *
 * @param {string[]} imageUrls - The URLs to check.
 * @param {object} [options] - Optional settings.
 * @param {number} [options.maximumConcurrentChecks=6] - Most URLs loading at once (at least 1).
 * @param {number} [options.timeoutMilliseconds=10000] - Timeout for each URL.
 * @param {boolean} [options.onlySuccessful=true] - Whether to omit failed image checks.
 * @returns {Promise<ImageCheckResult[]>} Results in the same order as `imageUrls`.
 *
 * @example
 * const workingImages = await checkImageUrls(urls, { maximumConcurrentChecks: 4 });
 */
async function checkImageUrls(
  imageUrls,
  {
    maximumConcurrentChecks = 6,
    timeoutMilliseconds = 10000,
    onlySuccessful = true,
  } = {},
) {
  const results = new Array(imageUrls.length);
  let nextUrlIndex = 0;

  /**
   * Takes URLs from the shared queue until none are left.
   *
   * @returns {Promise<void>}
   */
  const runWorker = async () => {
    while (nextUrlIndex < imageUrls.length) {
      const currentUrlIndex = nextUrlIndex++;
      const result = await checkImageUrl(
        imageUrls[currentUrlIndex],
        timeoutMilliseconds,
      );
      if (onlySuccessful && !result.isWorking) continue;
      results[currentUrlIndex] = result;
    }
  };

  const workerCount = Math.min(
    Math.max(1, maximumConcurrentChecks),
    imageUrls.length,
  );
  await Promise.all(Array.from({ length: workerCount }, runWorker));

  return onlySuccessful
    ? results.filter(result => result !== undefined)
    : results;
}

/**
 * Makes an element scroll faster by multiplying the wheel delta.
 *
 * Normalizes the wheel delta to pixels, multiplies it, and scrolls the element
 * manually. If the element is already at its scroll limit in the wheel's
 * direction, the event is left alone so the page can scroll normally
 * (scroll chaining).
 *
 * @param {HTMLElement} scrollableElement - The element whose wheel scrolling should be amplified.
 * @param {number} [scrollMultiplier=3] - How many times faster than normal to scroll.
 * @returns {() => void} A function that removes the listener and restores default behavior.
 */
function amplifyWheelScrolling(scrollableElement, scrollMultiplier = 3) {
  const PIXELS_PER_LINE = 16;

  /**
   * Handles a wheel event on the element.
   *
   * @param {WheelEvent} wheelEvent - The wheel event to process.
   * @returns {void}
   */
  function handleWheelEvent(wheelEvent) {
    // Respect pinch-zoom (ctrl+wheel) and horizontal-only gestures.
    if (wheelEvent.ctrlKey || wheelEvent.deltaY === 0) return;

    // deltaMode: 0 = pixels, 1 = lines, 2 = pages
    const deltaInPixels =
      wheelEvent.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? wheelEvent.deltaY * PIXELS_PER_LINE
        : wheelEvent.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? wheelEvent.deltaY * scrollableElement.clientHeight
          : wheelEvent.deltaY;

    const maxScrollTop =
      scrollableElement.scrollHeight - scrollableElement.clientHeight;
    const isAtTop = scrollableElement.scrollTop <= 0 && deltaInPixels < 0;
    const isAtBottom =
      scrollableElement.scrollTop >= maxScrollTop - 1 && deltaInPixels > 0;
    if (isAtTop || isAtBottom) return; // let the parent/page scroll

    wheelEvent.preventDefault();
    scrollableElement.scrollTop += deltaInPixels * scrollMultiplier;
  }

  scrollableElement.addEventListener('wheel', handleWheelEvent, {
    passive: false,
  });
  return () => scrollableElement.removeEventListener('wheel', handleWheelEvent);
}

/**
 * Best-effort detection of the current browser's name.
 *
 * Vivaldi intentionally masquerades as Chrome, so it is only detected when it
 * exposes a "Vivaldi" token in the user agent string or in
 * `navigator.userAgentData.brands`. When it hides itself, this function
 * returns "Chrome" for it.
 *
 * @returns {Promise<"Vivaldi"|"Brave"|"Edge"|"Opera"|"Firefox"|"Chrome"|"Safari"|"Unknown">}
 * The detected browser name, or "Unknown" if nothing matched.
 * @example
 * const browserName = await detectBrowserName();
 * console.log(browserName); // e.g. "Vivaldi" or "Chrome"
 */
async function detectBrowserName() {
  const userAgentString = navigator.userAgent;

  /** @type {Array<{brand: string, version: string}>} */
  const userAgentBrandList = navigator.userAgentData?.brands ?? [];
  const hasBrand = (/** @type {string} */ brandName) =>
    userAgentBrandList.some(({ brand }) => brand.includes(brandName));

  if (/Vivaldi/i.test(userAgentString) || hasBrand('Vivaldi')) return 'Vivaldi';
  if (navigator.brave && (await navigator.brave.isBrave())) return 'Brave';
  if (/Edg\//.test(userAgentString)) return 'Edge';
  if (/OPR\//.test(userAgentString)) return 'Opera';
  if (/Firefox\//.test(userAgentString)) return 'Firefox';
  if (/Chrome\//.test(userAgentString)) return 'Chrome';
  if (/Safari\//.test(userAgentString)) return 'Safari';
  return 'Unknown';
}

function getCountryName(code) {
  try {
    const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
    return regionNames.of(code.toUpperCase()) || 'Unknown Country';
  } catch (error) {
    return 'Invalid Country Code';
  }
}

async function retrieveVttData(
  queryForScriptEl = 'script',
  textToMatchVtt = 'thumbnails:',
  textToMatchBase = 'basePath:',
) {
  return new Promise(resolve => {
    waitForEach(queryForScriptEl, scriptEl => {
      if (!scriptEl.innerHTML.includes(textToMatchVtt)) return;
      const vttRegex = `${textToMatchVtt}\\s*{\\s*vtt:\\s*(?:'|")([^'"]+)(?:'|")`;
      const matchesForVtt = scriptEl.innerHTML.match(new RegExp(vttRegex));
      if (!matchesForVtt) {
        alert('No matches found in script content.');
        return;
      }
      const baseRegex = `${textToMatchBase}\\s*(?:'|")([^'"]+)(?:'|")`;
      const matchesForBase = scriptEl.innerHTML.match(new RegExp(baseRegex));
      if (!matchesForBase) {
        alert('No basePath matches found in script content.');
        return;
      }
      const webvttUrl = 'https://' + matchesForVtt[1];
      const baseUrlPath = matchesForBase[1];
      resolve({ webvttUrl, baseUrlPath });
      return false;
    });
  });
}

/**
 * Supported downloader identifiers.
 * @typedef {'ytdlp' | 'ytdlp-sb' | 'gallerydl'} Downloader
 */

/**
 * Valid downloader names, used for runtime validation.
 * @constant {ReadonlyArray<Downloader>}
 */
const DOWNLOADERS = /** @type {const} */ (['ytdlp', 'ytdlp-sb', 'gallerydl']);

/**
 * Options for a downloader invocation.
 * @typedef {Object} DownloaderOptions
 * @property {string | string[]} [urlToDownload] - A single URL, or an array of URLs to download in one invocation. Empty or non-string entries are ignored.
 * @property {string} [destination] - Target directory (Windows path).
 * @property {string} [mode] - Downloader-specific mode name.
 * @property {string} [browser] - Browser to read cookies from.
 * @property {string} [profile] - Browser profile name.
 * @property {boolean} [autoRetryInfoJson] - Whether to retry using the info JSON.
 */

/**
 * Launches an external downloader through the cdx-ahk-protocol handler.
 * Options are sent as a percent-encoded query string, so URLs, fragments
 * and Windows paths survive intact.
 * @param {Downloader} downloader - Which downloader to start.
 * @param {DownloaderOptions} options - Invocation options; empty values are omitted.
 * @returns {void}
 * @throws {Error} If `downloader` is not in {@link DOWNLOADERS}.
 * @example
 * invokeDownloader('ytdlp', { urlToDownload: location.href, mode: 'video' });
 */
function invokeDownloader(
  downloader,
  {
    urlToDownload,
    title,
    destination,
    mode,
    browser,
    profile,
    autoRetryInfoJson,
    totalCount,
  } = {},
) {
  if (!DOWNLOADERS.includes(downloader)) {
    throw new Error(
      `Invalid downloader: "${downloader}". Expected one of: ${DOWNLOADERS.join(', ')}`,
    );
  }

  /** @type {string[]} Normalized, non-empty URLs. */
  const urls = [urlToDownload]
    .flat()
    .filter(u => typeof u === 'string' && u.trim() !== '');

  const params = new URLSearchParams();
  for (const url of urls) params.append('url', url);
  if (title) {
    const titleSafe = sanitizeWindowsFileName(title);
    params.set('title', titleSafe);
  }
  if (destination) params.set('dest', destination);
  if (mode) params.set('mode', mode);
  if (browser) params.set('browser', browser);
  if (profile) params.set('profile', profile);
  if (autoRetryInfoJson) params.set('autoRetryInfoJson', 'true');
  if (totalCount) params.set('totalCount', totalCount);

  // URLSearchParams encodes spaces as "+", but the AHK decoder expects %20
  const query = params.toString().replace(/\+/g, '%20');
  const finalUrl = `cdx-ahk-protocol://initiate-${downloader}/?${query}`;
  console.log(finalUrl);
  location.replace(finalUrl);
  // addHistoryEntry(urlToDownload);
}

function clearThenLog(...logWhat) {
  console.clear();
  console.log(...logWhat);
}

function getPlayerConfig(options = {}) {
  const {
    getAll = false,
    includeMetadata = false,
    varNames = null, // Array of specific variable names to look for, or null for any
    functionNames = null, // Array of function names to capture config from (e.g., ['renderVideoPlayerV3'])
  } = typeof options === 'boolean' ? { getAll: options } : options;

  try {
    // 1. Find all script elements on the page
    const scriptElements = document.querySelectorAll('script');

    if (!scriptElements.length) {
      console.warn('No script elements found on the page');
      return getAll ? [] : null;
    }

    // 2. Search for script(s) containing config variables
    const configs = [];

    for (const scriptEl of scriptElements) {
      const scriptContent = scriptEl.textContent;
      console.log(scriptContent);

      // A. Look for variable assignments with objects: var playerConfig = {...}
      const varRegex = /var\s+(\w+)\s*=\s*\{/g;
      let varMatch;

      while ((varMatch = varRegex.exec(scriptContent)) !== null) {
        const varName = varMatch[1];

        // Filter by variable names if specified
        if (varNames && !varNames.includes(varName)) {
          continue;
        }

        const result = extractObjectFromPosition(
          scriptContent,
          varMatch.index,
          'variable',
          varName,
        );

        if (result) {
          configs.push(result);

          // If not getting all, return after first successful match
          if (!getAll) {
            return includeMetadata ? result : result.data || result;
          }
        }
      }

      // B. Look for function calls with object arguments: functionName({...})
      if (functionNames) {
        for (const funcName of functionNames) {
          const funcRegex = new RegExp(
            `\\b${funcName.replace(
              /[.*+?^${}()|[\]\\]/g,
              '\\$&',
            )}\\s*\\(\\s*\\{`,
            'g',
          );
          let funcMatch;

          while ((funcMatch = funcRegex.exec(scriptContent)) !== null) {
            // Find where the opening brace is
            const openBraceIndex = scriptContent.indexOf('{', funcMatch.index);

            const result = extractObjectFromPosition(
              scriptContent,
              funcMatch.index,
              'function',
              funcName,
              openBraceIndex,
            );

            if (result) {
              configs.push(result);

              if (!getAll) {
                return includeMetadata ? result : result.data || result;
              }
            }
          }
        }
      }
    }

    if (!configs.length) {
      console.warn('No player configuration found in script elements');
      return getAll ? [] : null;
    }

    return configs;

    // Helper function to extract object from a position in the script
    function extractObjectFromPosition(
      scriptContent,
      startIndex,
      type,
      name,
      customObjectStart = null,
    ) {
      // Find the matching closing brace by counting braces
      let braceCount = 0;
      let inString = false;
      let stringChar = null;
      let escaped = false;
      let objectStart =
        customObjectStart !== null
          ? customObjectStart
          : scriptContent.indexOf('{', startIndex);
      let objectEnd = -1;

      for (let i = objectStart; i < scriptContent.length; i++) {
        const char = scriptContent[i];

        // Handle escape sequences
        if (escaped) {
          escaped = false;
          continue;
        }

        if (char === '\\') {
          escaped = true;
          continue;
        }

        // Handle strings
        if (char === '"' || char === "'") {
          if (!inString) {
            inString = true;
            stringChar = char;
          } else if (char === stringChar) {
            inString = false;
            stringChar = null;
          }
          continue;
        }

        // Only count braces outside of strings
        if (!inString) {
          if (char === '{') {
            braceCount++;
          } else if (char === '}') {
            braceCount--;
            if (braceCount === 0) {
              objectEnd = i;
              break;
            }
          }
        }
      }

      if (objectEnd !== -1) {
        // Extract the complete object string
        let configString = scriptContent.substring(startIndex, objectEnd + 1);

        // For function calls, we need to extract just the object part
        if (type === 'function') {
          const objectOnlyString = scriptContent.substring(
            objectStart,
            objectEnd + 1,
          );
          configString = `var temp = ${objectOnlyString};`;
        }

        // Add semicolon if not present
        if (!configString.trim().endsWith(';')) {
          configString += ';';
        }

        // Convert to object
        const configObject = convertPlayerConfigStringToObject(configString);

        if (configObject !== null) {
          if (includeMetadata) {
            return {
              type: type, // 'variable' or 'function'
              name: name, // variable name or function name
              data: configObject,
              rawString: configString,
            };
          } else {
            return configObject;
          }
        }
      }

      return null;
    }
  } catch (error) {
    console.error('Error in getPlayerConfig:', error);
    return getAll ? [] : null;
  }
}

function convertPlayerConfigStringToObject(configString) {
  try {
    // 1. Isolate the object literal part of the string.
    // We find the first '=' and take everything after it.
    const objectLiteralStartIndex = configString.indexOf('=');
    if (objectLiteralStartIndex === -1) {
      throw new Error('String does not appear to be an assignment.');
    }

    let objectLiteralString = configString
      .substring(objectLiteralStartIndex + 1)
      .trim();

    // Remove a potential trailing semicolon
    if (objectLiteralString.endsWith(';')) {
      objectLiteralString = objectLiteralString.slice(0, -1);
    }

    // 2. Use the Function constructor to "evaluate" the object literal string.
    // We attempt to fix ReferenceErrors by stubbing missing variables.
    let preamble = '';
    let maxRetries = 50;

    while (maxRetries > 0) {
      try {
        const func = new Function(preamble + `return ${objectLiteralString};`);
        const resultObject = func();
        return resultObject;
      } catch (error) {
        if (error instanceof ReferenceError) {
          // Extract variable name from error message (e.g. "x is not defined")
          const varNameMatch = error.message.match(
            /['"]?(\w+)['"]?\s+is not defined/,
          );
          if (varNameMatch) {
            const varName = varNameMatch[1];
            // Stub the missing variable as a dummy function that returns null.
            // This handles simple variable access (x) and function calls (x()).
            preamble += `var ${varName} = function(){ return null; };\n`;
            maxRetries--;
            continue;
          }
        }
        // If not a ReferenceError or we can't parse the name, rethrow/break
        console.warn('Evaluation warning:', error.message);
        break;
      }
    }
    return null;
  } catch (error) {
    console.error('Failed to convert string to object:', error);
    // Depending on your needs, you might want to throw the error,
    // return null, or return a specific error object.
    return null;
  }
}

/**
 * Enum for visibility modes.
 * @readonly
 * @enum {string}
 */
const VisibilityMode = {
  /** Return elements that are at least partially visible */
  PARTIAL: 'partial',
  /** Return only elements that are fully visible */
  FULL: 'full',
  /** If none are fully visible, return the most visible one (area %); otherwise return fully visible */
  MAX_PERCENTAGE: 'maxPercentage',
};

/**
 * Finds elements within the current viewport based on the specified mode.
 *
 * @param {string} selector - A CSS selector string to identify the elements to check.
 * @param {VisibilityMode} [mode=VisibilityMode.PARTIAL] - The visibility mode to use. Defaults to PARTIAL.
 * @returns {Element[]} An array of elements matching the criteria.
 */
function getVisibleElements(selector, mode = VisibilityMode.MAX_PERCENTAGE) {
  const elements = document.querySelectorAll(selector);
  if (!elements.length) {
    return []; // No elements match the selector
  }

  const viewportHeight =
    window.innerHeight || document.documentElement.clientHeight;
  const viewportWidth =
    window.innerWidth || document.documentElement.clientWidth;

  const partiallyVisible = [];
  const fullyVisible = [];
  let elementWithMaxPercentage = null;
  let maxPercentage = -1; // Use -1 to ensure any visibility is greater

  elements.forEach(element => {
    const rect = element.getBoundingClientRect();

    // Basic check: Ignore elements with no dimensions or hidden via display:none
    // Note: This doesn't catch visibility:hidden or opacity:0
    if (rect.width === 0 || rect.height === 0) {
      return;
    }

    // --- Visibility Calculations ---

    // 1. Calculate Intersection Area (for percentage)
    const intersectTop = Math.max(rect.top, 0);
    const intersectBottom = Math.min(rect.bottom, viewportHeight);
    const intersectLeft = Math.max(rect.left, 0);
    const intersectRight = Math.min(rect.right, viewportWidth);

    const intersectWidth = intersectRight - intersectLeft;
    const intersectHeight = intersectBottom - intersectTop;

    const intersectionArea =
      intersectWidth > 0 && intersectHeight > 0
        ? intersectWidth * intersectHeight
        : 0;

    // 2. Check for Partial Visibility (any overlap)
    // An element is partially visible if its intersection area is greater than 0
    const isPartiallyVisible = intersectionArea > 0;
    // Alternative check (sometimes slightly faster if percentage isn't needed otherwise):
    // const isPartiallyVisible =
    //   rect.bottom > 0 &&
    //   rect.top < viewportHeight &&
    //   rect.right > 0 &&
    //   rect.left < viewportWidth;

    // 3. Check for Full Visibility
    const isFullyVisible =
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= viewportHeight &&
      rect.right <= viewportWidth;

    // --- Store Results Based on Calculations ---

    if (isPartiallyVisible) {
      partiallyVisible.push(element); // Collect all partially visible

      if (isFullyVisible) {
        fullyVisible.push(element); // Collect all fully visible
      }

      // Calculate percentage ONLY if needed for maxPercentage mode or potentially for sorting later
      if (mode === VisibilityMode.MAX_PERCENTAGE || intersectionArea > 0) {
        // Calculate if needed or valid
        const elementArea = rect.width * rect.height;
        // Avoid division by zero for safety, though we checked width/height earlier
        const currentPercentage =
          elementArea > 0 ? (intersectionArea / elementArea) * 100 : 0;

        if (currentPercentage > maxPercentage) {
          maxPercentage = currentPercentage;
          elementWithMaxPercentage = element;
        }
      }
    }
  }); // End forEach element

  // --- Return Results Based on Mode ---

  switch (mode) {
    case VisibilityMode.FULL:
      return fullyVisible;

    case VisibilityMode.MAX_PERCENTAGE:
      // If any elements are fully visible, return them per the requirement clarification.
      // Otherwise, return the single element with the maximum percentage of visibility.
      if (fullyVisible.length > 0) {
        return fullyVisible;
      } else if (elementWithMaxPercentage) {
        return [elementWithMaxPercentage]; // Return as an array
      } else {
        return []; // No elements were even partially visible
      }

    case VisibilityMode.PARTIAL: // Default case
    default:
      return partiallyVisible;
  }
}

function addFaviconToLink(linkEl, faviconUrl = null, position = 'before') {
  if (!faviconUrl) {
    const googleUserContHref = `https://s2.googleusercontent.com/s2/favicons?`;
    const domain = linkEl.href.match(/\/\/(.*)\..*\//);
    const completeDomain = `https://${domain[0].replaceAll('//', '')}`;
    faviconUrl = `${googleUserContHref}domain_url=${completeDomain}`;
  }
  const faviconImgEl = generateElements(`<img src=${faviconUrl}>`);
  faviconImgEl.style = `
    width: 16px;
    height: 16px;
    object-fit: contain;
    margin: 0 6px;
    display: inline-block;
  `;
  if (position === 'before') {
    linkEl.prepend(faviconImgEl);
  } else {
    linkEl.append(faviconImgEl);
  }
}

function getSecret(valueKey = 'apiKey') {
  let secretValue = GM_getValue(valueKey, '');
  if (secretValue) return secretValue;

  secretValue = prompt(`Please enter your ${valueKey} value:`);
  if (!secretValue) return;

  GM_setValue(valueKey, secretValue);
  return secretValue;
}

async function addUniqueStoredValue(key, newData) {
  if (newData === undefined || newData === null || newData === '') {
    alert('Please provide a value to store.');
    return false;
  }

  if (
    !GM ||
    typeof GM.getValue !== 'function' ||
    typeof GM.setValue !== 'function'
  ) {
    alert('Async GM storage is not available in this userscript environment.');
    return false;
  }

  const storedValue = await GM.getValue(key, []);
  const storedList = Array.isArray(storedValue)
    ? storedValue
    : storedValue === undefined || storedValue === null || storedValue === ''
      ? []
      : [storedValue];

  if (storedList.includes(newData)) {
    alert('This value already exists. Duplicate entries are not allowed.');
    return false;
  }

  const nextValue = [...storedList, newData];
  await GM.setValue(key, nextValue);
  return nextValue;
}

function scrollElementToCursor(element, event = null, options = {}) {
  // Default options
  const settings = {
    behavior: options.behavior || 'smooth',
    offsetY: options.offsetY || 0,
  };

  // Store the last known mouse position
  if (!window._lastKnownMousePos) {
    window._lastKnownMousePos = { x: 0, y: 0 };

    // Set up a global mouse move listener to track cursor position
    document.addEventListener('mousemove', e => {
      window._lastKnownMousePos.x = e.clientX;
      window._lastKnownMousePos.y = e.clientY;
    });
  }

  // Get current mouse position
  const mousePos = event
    ? { x: event.clientX, y: event.clientY }
    : window._lastKnownMousePos;

  if (!element) {
    console.error('scrollElementToCursor: No element provided');
    return;
  }

  // Get element's position information
  const elementRect = element.getBoundingClientRect();

  // Calculate new scroll position
  // Current scroll position + element's top position + half element height - cursor Y position
  const elementCenter = elementRect.height / 2;
  const scrollY =
    window.scrollY +
    elementRect.top +
    elementCenter -
    mousePos.y +
    settings.offsetY;

  // Perform the scroll
  window.scrollTo({
    top: scrollY,
    behavior: settings.behavior,
  });

  return {
    element,
    scrollPosition: scrollY,
    mousePosition: { ...mousePos },
    elementHeight: elementRect.height,
    elementCenter: elementCenter,
  };
}

function getAccentColorFromFavicon() {
  return new Promise(resolve => {
    // Find the favicon
    const faviconElement =
      document.querySelector("link[rel*='icon']") ||
      document.createElement('link');

    const faviconUrl = faviconElement.href || '/favicon.ico';

    // Create an image element to load the favicon
    const img = new Image();
    img.crossOrigin = 'Anonymous'; // This allows us to work with images from other domains
    img.src = faviconUrl;

    img.onload = function () {
      try {
        // Create a canvas to draw the image
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0, img.width, img.height);

        // Get image data
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        // Analyze colors
        const colors = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          // Skip fully transparent pixels
          if (a === 0) continue;

          colors.push({ r, g, b });
        }

        // Find the most vibrant color
        let accentColor = { r: 0, g: 0, b: 0 };
        let maxSaturation = 0;

        for (let color of colors) {
          const [h, s, l] = rgbToHsl(color.r, color.g, color.b);

          // Choose the color with highest saturation, avoiding too dark or too light colors
          if (s > maxSaturation && l > 0.3 && l < 0.7) {
            maxSaturation = s;
            accentColor = color;
          }
        }

        resolve(`rgb(${accentColor.r}, ${accentColor.g}, ${accentColor.b})`);
      } catch (error) {
        // Canvas access can fail due to cross-origin favicon restrictions.
        resolve('#000000');
      }
    };

    img.onerror = function () {
      // If favicon couldn't be loaded, return a default color
      resolve('#000000');
    };
  });
}

function getAccentColor() {
  // Step 1: Extract colors from the page
  const elements = document.getElementsByTagName('*');
  const colors = [];

  for (let element of elements) {
    const style = window.getComputedStyle(element);
    const backgroundColor = style.getPropertyValue('background-color');
    const color = style.getPropertyValue('color');

    if (backgroundColor && backgroundColor !== 'rgba(0, 0, 0, 0)') {
      colors.push(backgroundColor);
    }
    if (color) {
      colors.push(color);
    }
  }

  // Step 2: Analyze colors to find a suitable accent color
  const uniqueColors = [...new Set(colors)];
  let accentColor = '#000000'; // Default to black
  let maxSaturation = 0;

  for (let color of uniqueColors) {
    const match = color.match(/\d+/g);
    if (!match || match.length < 3) continue;

    const [r, g, b] = match.map(Number);

    const [h, s, l] = rgbToHsl(r, g, b);

    // Choose the color with highest saturation, avoiding too dark or too light colors
    if (s > maxSaturation && l > 0.3 && l < 0.7) {
      maxSaturation = s;
      accentColor = color;
    }
  }

  return accentColor;
}

// Helper function to convert RGB to HSL
function rgbToHsl(r, g, b) {
  ((r /= 255), (g /= 255), (b /= 255));
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  let h,
    s,
    l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return [h, s, l];
}

function copyImageToClipboard(img) {
  if (navigator.clipboard && navigator.clipboard.write) {
    // Modern method using Clipboard API
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      canvas.toBlob(blob => {
        navigator.clipboard
          .write([new ClipboardItem({ 'image/png': blob })])
          .then(() => {
            console.log('Image copied to clipboard successfully');
          })
          .catch(err => {
            console.error('Error copying image to clipboard:', err);
            fallbackCopyMethod(img);
          });
      }, 'image/png');
    };
    img.onerror = function () {
      console.error('Error loading image for clipboard');
      fallbackCopyMethod(img);
    };
    // Trigger a reload to ensure we have permission to read the image data
    img.src = img.src;
  } else {
    // Fallback for browsers without Clipboard API support
    fallbackCopyMethod(img);
  }
}

function fallbackCopyMethod(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext('2d').drawImage(img, 0, 0);
  const dataURL = canvas.toDataURL('image/png');

  GM_setClipboard(dataURL, 'text/html');
  console.log('Image copied to clipboard using fallback method');
}

/**
 * @typedef {'google' | 'duckduckgo' | 'direct'} FaviconProvider
 */

/**
 * Builds a favicon URL for the website at the given URL.
 *
 * Uses free, keyless favicon services by default. The "direct" provider
 * skips third parties and points at the site's conventional `/favicon.ico`
 * (which not every site serves).
 *
 * @param {string} url - Page or site URL. The protocol is optional (e.g. "example.com/path" works).
 * @param {Object} [options] - Optional settings.
 * @param {number} [options.size=64] - Desired icon size in pixels (used by the "google" provider only).
 * @param {FaviconProvider} [options.provider='google'] - Which source to build the favicon URL from.
 * @returns {string} The favicon URL.
 * @throws {TypeError} If `url` is not a valid URL or the provider is unknown.
 *
 * @example
 * ```js
 * getFaviconUrl('https://github.com/anthropics');
 * // "https://www.google.com/s2/favicons?domain=github.com&sz=64"
 *
 * getFaviconUrl('github.com', { provider: 'duckduckgo' });
 * // "https://icons.duckduckgo.com/ip3/github.com.ico"
 *
 * getFaviconUrl('https://github.com/anthropics', { provider: 'direct' });
 * // "https://github.com/favicon.ico"
 * ```
 */
function getFaviconUrlFromProvider(
  url,
  { size = 64, provider = 'google' } = {},
) {
  // Add a protocol if missing so the URL constructor can parse it.
  const normalized = /^[a-z][a-z\d+.-]*:\/\//i.test(url)
    ? url
    : `https://${url}`;

  /** @type {URL} */
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new TypeError(`Invalid URL: "${url}"`);
  }

  switch (provider) {
    case 'google':
      return `https://www.google.com/s2/favicons?domain=${parsed.hostname}&sz=${size}`;
    case 'duckduckgo':
      return `https://icons.duckduckgo.com/ip3/${parsed.hostname}.ico`;
    case 'direct':
      return `${parsed.origin}/favicon.ico`;
    default:
      throw new TypeError(`Unknown provider: "${provider}"`);
  }
}

function getFaviconUrl() {
  const links = document.querySelectorAll(
    'link[rel~="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]',
  );
  if (links.length > 0) {
    return links[0].href;
  } else {
    // Optionally return a default favicon if none is found
    return '/favicon.ico';
  }
}

function addAiImageDownloadButtons() {}

function isIterable(obj) {
  // checks for null and undefined
  if (obj == null) {
    return false;
  }
  return typeof obj[Symbol.iterator] === 'function';
}

function getTextNodes(el) {
  let textNodes = [];
  el.childNodes.forEach(node => {
    if (node.nodeType === Node.TEXT_NODE) textNodes.push(node);
  });
  return textNodes;
}

async function load(url, selector, parent) {
  const html = await fetchDoc(url, null, true);
  const doc = generateDoc(html);
  const selected = doc.querySelectorAll(selector);
  if (parent) {
    parent.append(selected);
  }
  return selected;
}

async function fetchDocInIframe(url, returnHtml = false) {
  return new Promise((resolve, reject) => {
    const iframe = generateElements(`<iframe></iframe>`);
    iframe.style.cssText =
      'position:fixed; top:-9999px; left:-9999px; width:1px; height:1px; border:0;';

    const finish = () => {
      try {
        const targetDoc =
          iframe.contentDocument || iframe.contentWindow?.document;
        iframe.remove();

        if (!targetDoc) {
          reject(new Error(`Failed to access iframe document for ${url}`));
          return;
        }

        resolve(returnHtml ? targetDoc.documentElement.outerHTML : targetDoc);
      } catch (error) {
        reject(error);
      }
    };

    iframe.addEventListener('load', finish, { once: true });
    iframe.addEventListener(
      'error',
      () => {
        iframe.remove();
        reject(new Error(`Failed to load iframe for ${url}`));
      },
      { once: true },
    );

    iframe.src = url;
    document.body.appendChild(iframe);
  });
}

function fetchDoc(url, headers = '', returnHtml) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url: url,
      headers: headers,
      responseType: 'document',
      onload: response => {
        const resText = response.responseText;
        if (response.status !== 200) {
          reject(`Request failed with status ${response.status}`);
          return false;
        }
        if (!resText) {
          reject('no response text');
          return false;
        }
        if (returnHtml) resolve(resText);

        //! sometimes this line 👇🏻 caused the chrome tab
        //! to crash with `STATUS_ACCESS_VIOLATION` error
        // if (response.response) resolve(response.response);

        const doc = generateDoc(resText);
        resolve(doc);
      },
      onerror: obj => reject(obj.error),
      ontimeout: obj => reject(obj),
    });
  });
}
function fetchJson(url, headers = '', returnText = false) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url: url,
      headers: headers,
      responseType: 'json',
      onload: response => {
        const resText = response.responseText;
        if (!resText) {
          reject('no response text');
          return false;
        }
        if (returnText) resolve(resText);
        if (response.response) resolve(response.response);
        resolve(JSON.parse(resText));
      },
      onerror: obj => reject(obj.error),
      ontimeout: obj => reject(obj),
    });
  });
}
function GMXmlHttpRequestAsync(url) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      url: url,
      onload: response => {
        resolve(response.response);
      },
      onerror: () => reject('onerror'),
      ontimeout: () => reject('ontimeout'),
    });
    // function errorFunction () { reject( 'error loading page' ) }
  });
}
async function GMXmlHttpReqResponse(url) {
  const promise = new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url: url,
      responseType: 'document',
      onload: function (response) {
        resolve(response.responseText);
      },
      onerror: () => {
        reject('error');
      },
    });
  });
  return await promise;
}
function sanitizeLocationHref() {
  const url = new URL(location.href);
  const cleanUrl = url.origin + url.pathname + url.hash;
  window.history.pushState(null, null, cleanUrl);
}
function sanitizeLinksTraditional(urlString) {
  try {
    const url = new URL(urlString);
    const cleanUrl = url.origin + url.pathname + url.hash;
    return cleanUrl;
  } catch (error) {
    console.error('Invalid URL provided:', error);
    return urlString;
  }
}
function sanitizeTrackingLinks(
  selector,
  mainTrackerRegex,
  secondaryTrackerRegex,
) {
  document.querySelectorAll(selector).forEach(link => {
    link.removeAttribute('data-saferedirecturl');
    let newHref = link.href.replace(mainTrackerRegex, '');
    newHref = decodeURIComponent(newHref);
    if (!secondaryTrackerRegex) {
      link.href = newHref;
      return;
    }
    newHref = newHref.replace(secondaryTrackerRegex, '');
    link.href = newHref;
  });
}

function beep(duration, frequency, volume, type, callback) {
  var audioCtx = new (
    window.AudioContext ||
    window.webkitAudioContext ||
    window.audioContext
  )();

  //All arguments are optional:

  //duration of the tone in milliseconds. Default is 500
  //frequency of the tone in hertz. default is 440
  //volume of the tone. Default is 1, off is 0.
  //type of tone. Possible values are sine, square, sawtooth, triangle, and custom. Default is sine.
  //callback to use on end of tone
  var oscillator = audioCtx.createOscillator();
  var gainNode = audioCtx.createGain();

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  if (volume) {
    gainNode.gain.value = volume;
  }
  if (frequency) {
    oscillator.frequency.value = frequency;
  }
  if (type) {
    oscillator.type = type;
  }
  if (callback) {
    oscillator.onended = callback;
  }

  oscillator.start(audioCtx.currentTime);
  oscillator.stop(audioCtx.currentTime + (duration || 500) / 1000);
}

function markElAsProcessed(el, markedEls, execute) {
  if (markedEls.includes(el) === false) {
    markedEls.push(el);
    execute(el);
  }
}

function makeElementDraggableAndResizable(element) {
  let isDragging = false;
  let isResizing = false;
  let currentX;
  let currentY;
  let initialX;
  let initialY;
  let xOffset = 0;
  let yOffset = 0;

  // Create and append resize handle
  const resizeHandle = document.createElement('div');
  resizeHandle.style.cssText = `
        width: 10px;
        height: 10px;
        background-color: #666;
        position: absolute;
        right: 0;
        bottom: 0;
        cursor: se-resize;
    `;
  element.appendChild(resizeHandle);

  // Make sure the element is positioned relatively or absolutely
  if (getComputedStyle(element).position === 'static') {
    element.style.position = 'relative';
  }

  // Add necessary styles
  element.style.cursor = 'move';
  element.style.userSelect = 'none';

  // Drag functionality
  function dragStart(e) {
    if (e.target === resizeHandle) return;

    isDragging = true;

    if (e.type === 'touchstart') {
      initialX = e.touches[0].clientX - xOffset;
      initialY = e.touches[0].clientY - yOffset;
    } else {
      initialX = e.clientX - xOffset;
      initialY = e.clientY - yOffset;
    }
  }

  function dragEnd() {
    isDragging = false;
    isResizing = false;
    initialX = currentX;
    initialY = currentY;
  }

  function drag(e) {
    if (isDragging) {
      e.preventDefault();

      if (e.type === 'touchmove') {
        currentX = e.touches[0].clientX - initialX;
        currentY = e.touches[0].clientY - initialY;
      } else {
        currentX = e.clientX - initialX;
        currentY = e.clientY - initialY;
      }

      xOffset = currentX;
      yOffset = currentY;

      element.style.transform = `translate(${currentX}px, ${currentY}px)`;
    }
  }

  // Resize functionality
  function resizeStart(e) {
    if (e.target === resizeHandle) {
      isResizing = true;
      e.stopPropagation();
    }
  }

  function resize(e) {
    if (isResizing) {
      e.preventDefault();

      const rect = element.getBoundingClientRect();
      let width, height;

      if (e.type === 'touchmove') {
        width = e.touches[0].clientX - rect.left;
        height = e.touches[0].clientY - rect.top;
      } else {
        width = e.clientX - rect.left;
        height = e.clientY - rect.top;
      }

      // Set minimum size
      width = Math.max(50, width);
      height = Math.max(50, height);

      element.style.width = width + 'px';
      element.style.height = height + 'px';
    }
  }

  // Add event listeners
  element.addEventListener('mousedown', dragStart);
  element.addEventListener('touchstart', dragStart);
  document.addEventListener('mousemove', drag);
  document.addEventListener('touchmove', drag);
  document.addEventListener('mouseup', dragEnd);
  document.addEventListener('touchend', dragEnd);

  resizeHandle.addEventListener('mousedown', resizeStart);
  resizeHandle.addEventListener('touchstart', resizeStart);
  document.addEventListener('mousemove', resize);
  document.addEventListener('touchmove', resize);
}

function makeDraggable(element) {
  let pos1 = 0,
    pos2 = 0,
    pos3 = 0,
    pos4 = 0;
  const header = document.getElementById('contPanelHeader');

  if (header) {
    header.onmousedown = dragMouseDown;
  } else {
    element.onmousedown = dragMouseDown;
  }

  function dragMouseDown(e) {
    e.preventDefault();
    pos3 = e.clientX;
    pos4 = e.clientY;
    document.onmouseup = closeDragElement;
    document.onmousemove = elementDrag;
  }

  function elementDrag(e) {
    e.preventDefault();
    pos1 = pos3 - e.clientX;
    pos2 = pos4 - e.clientY;
    pos3 = e.clientX;
    pos4 = e.clientY;
    element.style.top = element.offsetTop - pos2 + 'px';
    element.style.left = element.offsetLeft - pos1 + 'px';
  }

  function closeDragElement() {
    document.onmouseup = null;
    document.onmousemove = null;
  }
}

function dragElement(targetEl, dragHandleEl) {
  targetEl.style.position = 'fixed';
  var pos1 = 0,
    pos2 = 0,
    pos3 = 0,
    pos4 = 0;

  if (dragHandleEl) dragHandleEl.onmousedown = dragMouseDown;
  else targetEl.onmousedown = dragMouseDown;

  function dragMouseDown(e) {
    e = e || window.event;
    e.preventDefault();
    // get the mouse cursor position at startup:
    pos3 = e.clientX;
    pos4 = e.clientY;
    document.onmouseup = closeDragElement;
    // call a function whenever the cursor moves:
    document.onmousemove = elementDrag;
  }

  function elementDrag(e) {
    e = e || window.event;
    e.preventDefault();
    // calculate the new cursor position:
    pos1 = pos3 - e.clientX;
    pos2 = pos4 - e.clientY;
    pos3 = e.clientX;
    pos4 = e.clientY;
    // set the element's new position:
    targetEl.style.top = targetEl.offsetTop - pos2 + 'px';
    targetEl.style.left = targetEl.offsetLeft - pos1 + 'px';
  }

  function closeDragElement() {
    // stop moving when mouse button is released:
    document.onmouseup = null;
    document.onmousemove = null;
  }
}

function blink(element, interval, numberOfTimes) {
  return new Promise(async resolve => {
    if (!element) {
      resolve();
      return;
    }

    const waitMs = Number.isFinite(interval) ? Math.max(0, interval) : 0;
    const totalBlinks = Number.isFinite(numberOfTimes)
      ? Math.max(0, Math.floor(numberOfTimes))
      : 2;

    repeat(totalBlinks, async () => {
      element.style.transform = 'scale(1.3,1.3)';
      await asyncTimeout(waitMs);
      element.style.transform = '';
      await asyncTimeout(waitMs);
    });

    resolve();
  });
}

function setHash(newHash) {
  // Get current hash without the '#'
  const currentHash = window.location.hash.slice(1);
  // Only update if the new hash is different from current
  if (currentHash !== newHash) {
    window.history.replaceState(null, null, '#' + newHash);
  }
}

function toggleHash(newHash) {
  window.history.replaceState(null, null, '#' + newHash);
}

function fauxHistoryPushState(url, timeout = 3000) {
  const backgroundTab = GM_openInTab(url, true);
  setTimeout(() => {
    backgroundTab.close();
  }, timeout);
}

function addHistoryEntry(newUrl) {
  const originalUrl = location.href;
  try {
    history.pushState({ state: 1 }, 'new state', newUrl);
  } catch (error) {}
  history.pushState({ state: 1 }, 'new state', originalUrl);
}

function removeEmptytextEls(parent) {
  const divsOrPs = parent.querySelectorAll('div, p');
  divsOrPs.forEach(el => {
    if (!el.textContent.trim()) {
      el.remove();
    }
  });
}

/**
 * Modern browsers can download files that aren't from same origin this is a workaround to download a remote file
 * @param `url` Remote URL for the file to be downloaded
 */

function Download({ url, filename }) {
  const [fetching, setFetching] = useState(false);

  const [error, setError] = useState(false);

  const download = (url, name) => {
    if (!url) {
      throw new Error('Resource URL not provided! You need to provide one');
    }
    setFetching(true);
    fetch(url)
      .then(response => response.blob())
      .then(blob => {
        setFetching(false);
        const blobURL = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobURL;

        a.style = 'display: none';

        if (name && name.length) a.download = name;
        document.body.appendChild(a);
        a.click();
      })
      .catch(() => setError(true));
  };

  // return (
  //     <button
  //         disabled={ fetching }
  //         onClick={ () => download( url, filename ) }
  //         aria-label="download gif"
  //     >
  //         DOWNLOAD
  //     </button>
  // )
}

function isElementInViewport(el) {
  // Special bonus for those using jQuery

  if (typeof jQuery === 'function' && el instanceof jQuery) {
    el = el[0];
  }

  var rect = el.getBoundingClientRect();

  return (
    rect.top >= 0 &&
    // rect.left >= 0 &&
    rect.bottom <= (window.innerHeight || document.documentElement.clientHeight)
    // && /* or $(window).height() */ rect.right <= ( window.innerWidth || document.documentElement.clientWidth ) /* or $(window).width() */
  );
}

const downloadFile = file => {
  const element = document.createElement('a');
  element.setAttribute('href', 'Download Btn');
  element.setAttribute('download', file);

  element.style.display = 'none';

  document.body.appendChild(element);

  element.click();
  document.body.removeChild(element);
};

// var saveData = ( function () {
//     var a = document.createElement( "a" );
//     document.body.appendChild( a );
//     a.style = "display: none";
//     return function ( data, fileName ) {
//         var json = JSON.stringify( data ),
//             blob = new Blob( [ json ], { type: "octet/stream" } ),
//             url = window.URL.createObjectURL( blob );
//         a.href = url;
//         a.download = fileName;
//         a.click();
//         window.URL.revokeObjectURL( url );
//     };
// }() );

function isInIframe() {
  return window !== window.parent;
}

function iframeRef(frameRef) {
  return frameRef.contentWindow
    ? frameRef.contentWindow.document
    : frameRef.contentDocument;
}

// MARK: Dom manipulations

function removeListenersByCloning(element) {
  if (!element || !(element instanceof Element)) {
    throw new Error('Please provide a valid DOM element');
  }
  const clone = element.cloneNode(true);
  element.parentNode.replaceChild(clone, element);
  return clone;
}

function empty(element) {
  element.childNodes.forEach(node => {
    node.remove();
  });
}

function insertOrUpdateElement(selector, html, parent, prepend = false) {
  const alreadyExists = parent.querySelector(selector);
  if (alreadyExists) {
    empty(alreadyExists);
    return alreadyExists;
  }
  const newEl = generateElements(html);
  if (prepend) {
    parent.prepend(newEl);
  } else {
    parent.append(newEl);
  }
  return newEl;
}

// MARK: JQ Alternatives

/**
 * Options for {@link closestQuery}.
 * @typedef {Object} ClosestQueryOptions
 * @property {boolean} [includeSelf=false] If `true`, the starting element's own
 *   descendants are searched first, before moving up to its parent.
 * @property {boolean} [matchAncestors=false] If `true`, each ancestor is itself tested
 *   against the selector (like `Element.closest()`) before its descendants are searched.
 *   The starting element is never matched, only its ancestors.
 * @property {Element | string | null} [boundary=null] Stops the upward walk. Can be an
 *   element or a CSS selector. The boundary element itself IS tested/searched, but
 *   nothing above it is.
 */

/**
 * Walks up the ancestor chain from `start` and, at each ancestor, optionally tests the
 * ancestor itself and then searches its descendants for an element matching `selector`.
 * Returns the first match found.
 *
 * Unlike {@link Element.closest}, which only tests the ancestors themselves, this
 * looks for matches *inside* each ancestor too. With `matchAncestors`, it covers both.
 * Branches already searched at a lower level (including `start` itself) are skipped,
 * so the same element is never re-examined or returned.
 *
 * At each level the order is: the ancestor itself (if `matchAncestors`), then its
 * descendants in document order.
 *
 * @template {Element} [T=Element] Expected type of the matched element.
 * @param {Element} start Element to begin from. It is never returned as a match.
 * @param {string} selector CSS selector to match against.
 * @param {ClosestQueryOptions} [options] Optional behavior settings.
 * @returns {T | null} The nearest matching element, or `null` if none exists.
 *
 * @example
 * // From a "Delete" button, find the nearest title in the same card or any outer container
 * const title = closestQuery(button, '.title');
 *
 * @example
 * // Also accept an ancestor that is itself a `.title`
 * const title = closestQuery(button, '.title', { matchAncestors: true });
 *
 * @example
 * // Stop at the nearest <form>, with a type cast for IntelliSense
 * const input = /** @type {HTMLInputElement | null} *\/ (
 *   closestQuery(button, 'input[type="text"]', { boundary: 'form' })
 * );
 */
function closestQuery(start, selector, options = {}) {
  const {
    includeSelf = false,
    matchAncestors = false,
    boundary = null,
  } = options;

  /** @type {Element | null} Branch already searched; its subtree is skipped. */
  let searched = includeSelf ? null : start;

  /** @type {Element | null} Element currently being examined. */
  let current = includeSelf ? start : start.parentElement;

  /**
   * Checks whether `el` is the boundary.
   * @param {Element} el Element to test.
   * @returns {boolean} `true` if `el` is the boundary.
   */
  const isBoundary = el =>
    boundary instanceof Element
      ? el === boundary
      : typeof boundary === 'string'
        ? el.matches(boundary)
        : false;

  while (current) {
    // Test the ancestor itself (never `start`, even when includeSelf is true)
    if (matchAncestors && current !== start && current.matches(selector)) {
      return /** @type {any} */ (current);
    }

    for (const candidate of current.querySelectorAll(selector)) {
      // Skip the branch we just came from (it's already been checked or excluded)
      if (searched && (candidate === searched || searched.contains(candidate)))
        continue;
      return /** @type {any} */ (candidate);
    }

    if (isBoundary(current)) break;
    searched = current;
    current = current.parentElement;
  }

  return null;
}

/**
 * Collects matching siblings in traversal order.
 *
 * @param {Element} element - The reference element.
 * @param {string} [selector] - Optional CSS selector used to filter siblings.
 * @param {boolean} [includeSelf=false] - Whether to include the reference element first.
 * @param {'next'|'previous'} direction - Direction in which to traverse siblings.
 * @returns {Element[]} Matching siblings, optionally including the reference element.
 * @example
 * const previousItems = allSiblings(item, '.item', false, 'previous');
 */
function allSiblings(
  element,
  selector,
  includeSelf = false,
  direction = 'next',
) {
  const siblings = includeSelf ? [element] : [];
  const siblingProperty =
    direction === 'next' ? 'nextElementSibling' : 'previousElementSibling';

  let currentElement = element[siblingProperty];
  while (currentElement) {
    if (!selector || currentElement.matches(selector)) {
      siblings.push(currentElement);
    }
    currentElement = currentElement[siblingProperty];
  }

  return siblings;
}

/**
 * Returns all following siblings that match an optional selector.
 *
 * @param {Element} element - The reference element.
 * @param {string} [selector] - Optional CSS selector used to filter siblings.
 * @param {boolean} [includeSelf=false] - Whether to include the reference element first.
 * @returns {Element[]} Matching following siblings in document order.
 * @example
 * const followingItems = nextAll(item, '.item');
 */
function nextAll(element, selector, includeSelf = false) {
  return allSiblings(element, selector, includeSelf, 'next');
}

/**
 * Returns all preceding siblings that match an optional selector.
 *
 * @param {Element} element - The reference element.
 * @param {string} [selector] - Optional CSS selector used to filter siblings.
 * @param {boolean} [includeSelf=false] - Whether to include the reference element first.
 * @returns {Element[]} Matching preceding siblings from nearest to farthest.
 * @example
 * const previousItems = prevAll(item, '.item');
 */
function prevAll(element, selector, includeSelf = false) {
  return allSiblings(element, selector, includeSelf, 'previous');
}

function convertElementType(element, newType) {
  // Input validation
  if (!(element instanceof HTMLElement)) {
    throw new Error('First parameter must be an HTML element');
  }
  if (typeof newType !== 'string' || !newType.trim()) {
    throw new Error('Second parameter must be a valid element type string');
  }

  // Create the new element
  const newElement = document.createElement(newType.toLowerCase());

  // Copy all attributes
  Array.from(element.attributes).forEach(attr => {
    newElement.setAttribute(attr.name, attr.value);
  });

  // Copy all child nodes
  Array.from(element.childNodes).forEach(child => {
    newElement.appendChild(child.cloneNode(true));
  });

  // Copy event listeners if using jQuery
  if (window.jQuery) {
    const events = jQuery._data(element, 'events');
    if (events) {
      for (let type in events) {
        events[type].forEach(event => {
          jQuery(newElement).on(type, event.handler);
        });
      }
    }
  }

  // Replace the old element with the new one
  if (element.parentNode) {
    element.parentNode.replaceChild(newElement, element);
  }

  return newElement;
}

function elementsToArray(els) {
  return els instanceof Element ? [els] : els;
}

function contains(selector, text, parent = document) {
  const elsContaining = [...parent.querySelectorAll(selector)].filter(el => {
    return el.textContent.includes(text);
  });
  return elsContaining;
}

/**
 * Returns the first element that matches the selector from the following siblings
 * @param {Element} element - The reference element
 * @param {string} [selector] - Optional CSS selector to match siblings against
 * @returns {Element|null} The first matching sibling element or null if none found
 */
function next(element, selector) {
  // Get the next sibling
  let sibling = element.nextElementSibling;

  // If no selector is provided, return the first sibling
  if (!selector) {
    return sibling;
  }

  // Loop through siblings until we find a match or run out of siblings
  while (sibling) {
    if (sibling.matches(selector)) {
      return sibling;
    }
    sibling = sibling.nextElementSibling;
  }

  // Return null if no matches were found
  return null;
}

/**
 * Returns the first element that matches the selector from the preceding siblings
 * @param {Element} element - The reference element
 * @param {string} [selector] - Optional CSS selector to match siblings against
 * @returns {Element|null} The first matching sibling element or null if none found
 */
function prev(element, selector) {
  // Get the previous sibling
  let sibling = element.previousElementSibling;

  // If no selector is provided, return the first sibling
  if (!selector) {
    return sibling;
  }

  // Loop through siblings until we find a match or run out of siblings
  while (sibling) {
    if (sibling.matches(selector)) {
      return sibling;
    }
    sibling = sibling.previousElementSibling;
  }

  // Return null if no matches were found
  return null;
}

async function fadeOut(targetEl, duration) {
  if (!duration) duration = 250;
  targetEl.style.transition = `opacity ${duration / 1000}s`;
  targetEl.style.opacity = 0;
  await asyncTimeout(duration);
  targetEl.style.display = 'none';
}

async function fadeIn(targetEl, duration) {
  if (!duration) duration = 250;
  targetEl.style.transition = `opacity ${duration / 1000}s`;
  targetEl.style.opacity = 0;
  targetEl.style.display = '';
  targetEl.style.opacity = 1;
}

function fadeToggle(targetEls, duration) {
  const elementsArray = elementsToArray(targetEls);
  elementsArray.forEach(item => {
    if (item.style.display == 'none') {
      fadeIn(item, duration);
    } else {
      fadeOut(item, duration);
    }
  });
}

function toggle(els) {
  const elementsArray = elementsToArray(els);
  elementsArray.forEach(el => {
    if (el.style.display == 'none') {
      el.style.display = '';
    } else {
      el.style.display = 'none';
    }
  });
}

function wrap(wrapperHtml, ...els) {
  const wrappingElement = generateElements(wrapperHtml, null, true);
  els[0].before(wrappingElement);

  wrappingElement.append(...els);
  return wrappingElement;
}

function unwrapItself(el) {
  el.replaceWith(...el.childNodes);
}

function unwrapOuter(el, levels = 1) {
  unwrapItself(el.parentElement);
}

/**
 * Find all ancestor elements of the given element up to (but not including) a specified element or selector
 *
 * @param {Element} element - The starting element to find parents from
 * @param {string|Element} until - Selector string or Element to stop at (not included in result)
 * @param {string} [filter] - Optional selector to filter the result set
 * @return {Element[]} Array of ancestor elements in order from closest to farthest
 */
function parentsUntil(element, until, filter) {
  // Validate element parameter
  if (!(element instanceof Element)) {
    throw new Error('First parameter must be a DOM Element');
  }

  const result = [];
  let current = element.parentElement;

  // If until is a selector string, prepare to match against it
  const isUntilSelector = typeof until === 'string';

  // Function to check if we've reached the "until" element/selector
  const isUntilElement = isUntilSelector
    ? el => el && el.matches(until)
    : el => el === until;

  // Walk up the DOM until we find the "until" element or reach the document
  while (current && !isUntilElement(current)) {
    // If a filter is provided, only add elements that match it
    if (!filter || current.matches(filter)) {
      result.push(current);
    }
    current = current.parentElement;
  }

  return result;
}

function parents(el, selector) {
  const parents = [];
  while ((el = el.parentNode) && el !== document) {
    if (!selector || el.matches(selector)) parents.push(el);
  }
  return parents;
}

function grandParent(child, iterations, debug = false) {
  if (debug)
    console.log(
      'grandparent function:',
      child,
      child.parentNode,
      child.parentElement,
    );
  if (!child) return null;
  let currentIteration = iterations;
  let parent = child.parentNode;

  if (currentIteration === 1) return parent;

  if (debug) {
    console.log(`grandParent: ${currentIteration} iterations left`);
  }
  return grandParent(parent, currentIteration - 1, debug);
}

/**
 * Trusted Types policy that passes HTML through unchanged.
 * Created once at module level, since creating a policy with the same name twice throws.
 * @type {TrustedTypePolicy}
 */
const htmlPolicy = trustedTypes.createPolicy('forceInner', {
  createHTML: input => input,
});

/**
 * Re-applies deferred `data-style` attributes through the CSSOM, which is
 * allowed under a strict CSP (unlike `style="..."` attributes).
 *
 * @param {ParentNode} root - Node whose descendants should be processed.
 * @returns {void}
 * @example
 * applyDeferredStyles(fragment); // <div data-style="color:red"> becomes red
 */
function applyDeferredStyles(root) {
  for (const el of root.querySelectorAll('[data-style]')) {
    el.style.cssText = el.getAttribute('data-style');
    el.removeAttribute('data-style');
  }
}

/**
 * Parses an HTML string into a DocumentFragment without tripping an
 * inline-style CSP. Any `style="..."` attribute is renamed to `data-style`
 * before parsing, then applied via the CSSOM.
 *
 * Note: the rename is a plain regex, so it can also match the literal text
 * ` style=` inside text content. Prefer writing `data-style` directly in
 * your templates if that matters.
 *
 * @param {string} html - HTML markup to parse.
 * @returns {DocumentFragment} The parsed content with styles applied.
 * @example
 * const frag = generateDoc('<div style="color:red">Hi</div>');
 * document.body.append(frag);
 */
function generateDoc(html) {
  const safeHtml = html.trim().replace(/(\s)style=/gi, '$1data-style=');
  const template = document.createElement('template');

  template.innerHTML = htmlPolicy.createHTML(safeHtml);

  const content = template.content;
  applyDeferredStyles(content);
  return content;
}

/**
 * Creates DOM elements from an HTML string, optionally appending them to a parent.
 *
 * @param {string} html - HTML markup to parse.
 * @param {Element} [parent] - If given, the created elements are appended to it.
 * @returns {Element|Element[]} A single element if exactly one was created, otherwise an array.
 * @example
 * const btn = generateElements('<button style="color:red">Go</button>', document.body);
 */
function generateElements(html, parent) {
  const doc = generateDoc(html);
  const created = [...doc.children];
  created.forEach(el => {
    el.setAttribute('data-origin', GM_info.script.name);
  });

  if (parent) parent.append(...created);

  return created.length === 1 ? created[0] : created;
}

function setInnerHTML(element, html, parent) {
  const escapeHTMLPolicy = trustedTypes.createPolicy('forceInner', {
    createHTML: to_escape => to_escape,
  });

  element.innerHTML = escapeHTMLPolicy.createHTML(html.trim());

  const children = [...element.children];
  let returnChildren = children;
  if (parent) {
    returnChildren = children.map(child => parent.appendChild(child));
  }
  return returnChildren.length === 1 ? returnChildren[0] : returnChildren;
}

function replaceWith(toBeReplacedEl, html) {
  const newEl = generateElements(html);
  toBeReplacedEl.parentNode.replaceChild(newEl, toBeReplacedEl);
  return newEl;
}

// MARK: Functions for global script
//# Functions for global script

function generateToolbarButton(text, parent, popup, onclick) {
  const button = generateElements(`<button class=popupButton>${text}</button>`);

  const collapsibleContent = document.querySelector(`#collapsibleContent`);
  parent.append(button);
  // calculateWidthAndExpand( collapsibleContent );
  if (popup) {
    button.addEventListener('click', () => {
      togglePopup(popup);
    });
  }
  if (onclick) button.addEventListener('click', onclick);
  return button;
}

// function createToolbarPopup () {
//     const toolbarPopup = generateElements( '<div></div>' );
//     toolbarPopup.classList.add( 'toolbarPopup' );
//     toolbarPopup.style = `
//         font-size:  large;
//         max-height: 50vh;
//         position:   absolute;
//         overflow:   auto;
//         display:    none;
//         background-color: gray;
//     `;
//     collapsibleContent.append( toolbarPopup );
//     return toolbarPopup;
// }
function createToolbarPopup(collapsibleContent) {
  const toolbarPopup = generateElements('<div></div>');

  toolbarPopup.classList.add('toolbarPopup');

  toolbarPopup.style = `
        font-size:  large;
        max-height: 50vh;
        position:   absolute;
        overflow:   auto;
        display:    none;
        background-color: gray;
    `;
  collapsibleContent.append(toolbarPopup);
  return toolbarPopup;
}

function togglePopup(popup) {
  toggle(popup);
  const popupHeight = getComputedStyle(popup).height.replace(/px$/, '');
  popup.style.top = `-${+popupHeight + 5}px`;
}

function calculateWidthAndExpand(collapsibleContent) {
  let totalWidth = 0;
  for (const child of collapsibleContent.children) {
    let widthValue = +getStyleOrComputedStyle(child, 'width').replace('px', '');
    let marginValue = +getStyleOrComputedStyle(child, 'margin').replace(
      'px',
      '',
    );
    totalWidth += (widthValue ? widthValue : 0) + marginValue * 2;
  }
  collapsibleContent.style.width = `${totalWidth}px`;
}

// MARK: Site specific functions

function ensureFastPlayback(selector, fastRate = 3, automatic = false) {
  if (automatic) {
    selector = 'video';
  }
  waitForEach(selector, mediaEl => {
    if (automatic) {
      if (isSmall(mediaEl)) {
        markAsHandled(mediaEl);
        return;
      }
    }
    mediaEl.addEventListener('play', () => {
      setPlaybackRate(mediaEl, fastRate);
    });
    mediaEl.addEventListener('ratechange', () => {
      setPlaybackRate(mediaEl, fastRate);
    });

    function markAsHandled(el) {
      el.setAttribute('data-fast-playback-handled', 'true');
    }
  });
  function isSmall(el) {
    const rectObj = el.getBoundingClientRect();
    const width = rectObj.width;
    const height = rectObj.height;
    return width <= 200 || height <= 200;
  }
  function setPlaybackRate(mediaEl) {
    if (mediaEl.playbackRate === fastRate) return;
    if (!isSmall(mediaEl)) return;
    mediaEl.playbackRate = fastRate;
  }
}

async function getNitterHosts() {
  const nitterStatusUrlsArr = [
    'https://status.d420.de/api/v1/instances',
    'https://d420.net/api/v1/instances',
  ];
  const results = await Promise.allSettled(
    nitterStatusUrlsArr.map(statusUrl => fetchJson(statusUrl)),
  );
  const urls = [];

  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.error(
        `Failed to fetch Nitter instances from ${nitterStatusUrlsArr[index]}.`,
        result.reason,
      );
      return;
    }

    if (!Array.isArray(result.value?.hosts)) {
      console.error(
        `Nitter instances response from ${nitterStatusUrlsArr[index]} did not contain a hosts array.`,
      );
      return;
    }

    urls.push(...result.value.hosts);
  });
  return urls;
}

function markVideoItems(mainElSelector, durationElSelector, qualityElSelector) {
  waitForEach(mainElSelector, async videoItemEl => {
    const durationEl = videoItemEl.querySelector(durationElSelector);
    if (!durationEl) {
      console.log(`Duration element not found for video item:`, videoItemEl);
      markAsErrored(videoItemEl);
      return;
    }
    const durationText = getOwnText(durationEl);
    if (!durationText) {
      console.log(`Duration text is empty for video item:`, videoItemEl);
      markAsErrored(videoItemEl);
      return;
    }
    const duration = toSeconds(durationText);
    if (isNaN(duration)) {
      console.log(`Duration is not a number:`, duration);
      markAsErrored(videoItemEl);
      return;
    }
    if (duration >= 15 * 60) {
      videoItemEl.style.outline = 'solid 2px chartreuse';
    }
    if (duration >= 60 * 60) {
      videoItemEl.style.outline = 'solid 2px orange';
    }
    // console.log('xxx', videoItemEl, duration);
    const qualityEl = videoItemEl.querySelector(qualityElSelector);
  });

  function markAsErrored(el) {
    el.style.outline = '2px solid red';
  }
}

function filterVideoItems(
  mainElSelector,
  filterKeywordsArr,
  whereToLookSelector,
) {
  waitForEach(mainElSelector, async videoItemEl => {
    const whereToLookEl = videoItemEl.querySelector(whereToLookSelector);
    if (!whereToLookEl) {
      markAsErrored(videoItemEl);
      return;
    }
    const whereToLookText = whereToLookEl.innerText.toLowerCase();
    if (filterKeywordsArr.some(keyword => whereToLookText.includes(keyword))) {
      // videoItemEl.style.display = 'none';
      replaceWith(
        videoItemEl,
        `<div style="outline: 2px solid #00ffeeef; padding: 5px; margin: 5px;">Filtered out due to keyword match</div>`,
      );
    }
  });
}

function getStreamwishQuery() {
  const doodHosts = ['peytonepre'];
  const doodHostsQuery = doodHosts.map(host => `[href*="${host}"]`).join(',');
  return doodHostsQuery;
}

function getDoodHosts() {
  const doodHosts = [
    'my3cloud.com',
    'playmogo.com',
    'myvidplay',
    'dsvplay',
    'd-s',
    'vidply',
    'dood',
    'do7go',
    'd000d',
    'ds2video',
    'do0od',
    'dooood',
    'ds2play',
    'd000d',
    'd000d',
    'doply',
    'vide0',
    'dooodster',
  ];
  return doodHosts;
}

function getDoodHostsQuery() {
  const doodHosts = getDoodHosts();
  const doodHostsQuery = doodHosts.map(host => `[href*="${host}"]`).join(',');
  return doodHostsQuery;
}

// Helper function for fetching Dood images (storyboard or poster)
async function getDoodImageSrc(url, pathType = 'slides') {
  const outdatedHostNames = ['ds2play.com', 'doodstream.com', 'd-s.io'];

  const urlObj = new URL(url);
  if (outdatedHostNames.includes(urlObj.hostname)) {
    // If the URL is from an outdated host, we need to update it to the new doodcdn.io format
    url = url.replace(urlObj.hostname, 'dsvplay.com');
  }

  const doodDoc = await fetchDoc(url);
  const metaEl = doodDoc.querySelector('meta[name="og:image"]');
  const matches = metaEl.content.match(/(snaps|splash)\/(.+?)\./);
  if (!matches || matches.length < 2) {
    throw new Error(`Could not find ${pathType} image ID in meta content`);
  }
  const imgId = matches[2];
  return `https://doimg.net/${pathType}/${imgId}.jpg`;
}

async function getDoodStoryboardSrc(url, linkEl = null) {
  if (linkEl) {
    const urlObj = new URL(url);
    const outdatedHostNames = ['ds2play.com', 'doodstream.com', 'd-s.io'];
    if (outdatedHostNames.includes(urlObj.hostname)) {
      url = url.replace(urlObj.hostname, 'dsvplay.com');
      linkEl.href = url; // Update the link element's href if provided
    }
  }
  return await getDoodImageSrc(url, 'slides');
}

async function getDoodPosterSrc(url) {
  return await getDoodImageSrc(url, 'splash');
}

async function fetchAndDisplayDoodStoryboard(doodUrl, parentEl) {
  const doc = await fetchDoc(doodUrl);
  const found = contains('script', 'thumbnails:', doc);
  if (!found) {
    console.warn(
      'No script element containing "thumbnails:" found in the document.',
    );
    return;
  }
  const scriptEl = found[0];
  const scriptTtext = scriptEl.textContent;
  const quote = `['"]`;
  const possibleSpace = `\\s*`;
  const regex = new RegExp(
    `thumbnails:${possibleSpace}{${possibleSpace}vtt:${possibleSpace}${quote}(.+?)${quote},${possibleSpace}basePath:${possibleSpace}${quote}(.+?)${quote}`,
    'i',
  );
  const matches = scriptTtext.match(regex);
  const fileName = matches[1].split('/').pop();
  const basePath = matches[2];
  const slidesUrl = `${basePath}slides/${fileName}`;
  const doodImgEl = generateElements(
    `<a target="_blank" href="${doodUrl}">
            <img src="${slidesUrl}" style="max-width: 300px;">
          </a>`,
    parentEl,
  );
  style(doodImgEl, `max-width: 300px;`);
}

async function getVoeStoryboardImg(voeUrl) {
  const levelOneHtml = await fetchDoc(voeUrl, null, true);
  const levelTwoUrl = levelOneHtml.match(/window\.location\.href = '(.+?)'/)[1];
  const videoId = levelTwoUrl.match(/\/e\/(.+)/)[1];
  const storyboardUrl = `https://i.voe.sx/cache/${videoId}_storyboard_L0.jpg`;
  return storyboardUrl;
}

async function bftStoryboardFromUrl(bftvUrl, sbGrandParent) {
  const bftvDoc = await fetchDoc(bftvUrl);
  const bftvScript = bftvDoc.querySelector(
    'script[type="application/ld+json"]',
  );

  const durationMatches = bftvScript.textContent.match(
    /"duration":"PT(.+?)H(.+?)M(.+?)S"/,
  );
  const durationString = `${durationMatches[1]}:${durationMatches[2]}:${durationMatches[3]}`;
  const durationInSeconds = toSeconds(durationString);

  // const thumbnailSrc = bftvDoc.querySelector( 'meta[property="og:image"]' ).content;
  // const thumbEl = generateElements( `<img src=${ thumbnailSrc }>`, item );
  // thumbEl.style.maxHeight = '300px';
  // generateElements( `<div>${ durationString }</div>`, item );

  const otherScript = contains('script', 'initPlayer', bftvDoc)[0];
  const thumbBase = otherScript.textContent.match(/thumbBase: '(.+?)'/)[1];
  const thumbCount = otherScript.textContent.match(/thumbsCount: (\d+)/)[1];
  let imgUrls = [];
  for (let i = 1; i <= thumbCount; i++) {
    const thisUrl = thumbBase.replace('{THUMB_ID}', i);
    imgUrls.push(thisUrl);
  }

  const storyboardParent = generateElements('<div></div>', sbGrandParent);
  return await storyboard({
    storyboardParent,
    horizontal: 1,
    vertical: 1,
    linkToVid: bftvUrl,
    trueNoOfSlots: thumbCount,
    imgUrls: imgUrls,
  });
}

function getTiktokPostQuery() {
  const dataE2eArr = [
    'user-post-item',
    'collection-item',
    'user-liked-item',
    'user-repost-item',
  ];
  const query = dataE2eArr.map(dataE2e => `[data-e2e="${dataE2e}"]`).join(',');
  return query;
}

function getYoutubePostQuery({ freshRss = false }) {
  const arr = [
    'ytd-rich-item-renderer',
    'yt-lockup-view-model',
    'ytd-video-renderer',
  ];
  if (freshRss) {
    arr.push('main#stream > .flux');
  }
  const query = arr.join(',');
  return query;
}

function getYoutubeWatchedMarkersQuery() {
  const arr = [
    'yt-thumbnail-overlay-progress-bar-view-model',
    'ytd-thumbnail-overlay-resume-playback-renderer',
    'ytd-thumbnail-overlay-playback-renderer',
  ];
  return arr.join(',');
}

function restartOnUnmute(toggleMuteBtnQuery) {
  waitForEach(toggleMuteBtnQuery, volumeEl => {
    const videoEl = closestQuery(volumeEl, 'video');
    if (!videoEl) return;
    volumeEl.addEventListener('click', () => {
      if (GM_audio) {
        GM_audio.setMute({ isMuted: false });
      }
      videoEl.currentTime = 0;
      videoEl.play();
    });
  });
}

function getCastMembers(castElsQuery, returnFormatted = true) {
  const castEls = document.querySelectorAll(castElsQuery);
  if (castEls.length === 0) {
    alert('No cast element found.');
    return;
  }
  const cast = [...castEls]
    .map(castEl => {
      const prefix = returnFormatted ? '@' : '';
      let string = prefix + castEl.textContent.trim();
      if (returnFormatted) string = string.replaceAll(' ', '_');
      return string;
    })
    .join(', ');
  return returnFormatted ? `[${cast}]` : cast;
}
