'use strict';

const MENU_BTN_SELECTOR =
  '.ytLockupViewModelMetadata :is(ytd-menu-renderer button, button-view-model button, yt-icon-button button)';
const API_KEY = getYoutubeAPI();
const thumbElSelectorsArr = [
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-rich-item-renderer',
  'ytd-playlist-video-renderer',
  'a.ytp-videowall-still',
  'yt-lockup-view-model > div', // related section
  'yt-lockup-view-model .yt-lockup-view-model__content-image',
];
const queryForThumbEls = thumbElSelectorsArr.join(', ');
const menuSelectorArr = ['ytd-menu-popup-renderer'];
const queryForMenuEls = menuSelectorArr.join(', ');
const menuTriggerSelectorArr = ['.dropdown-trigger'];
const queryForMenuTriggerEls = menuTriggerSelectorArr.join(', ');
const ITEM_DIMENSIONS = '25px';

GmAddStyle(`

      #buttonsContainerMain {

        display: none;
        z-index: 1;


        a { 
          text-decoration: none;
          color: white;
        }

      }

      :is(${queryForThumbEls}):hover #buttonsContainerMain {

          display: flex;
          flex-direction: column;

        .btns-container-row {

          display: flex;
          flex-direction: row;
          gap: 5px;
          align-items: center;


          & > * {
            font-size: 20px;
            width: ${ITEM_DIMENSIONS};
            height: ${ITEM_DIMENSIONS};
            display: flex;
            align-items: center;
            justify-content: center;
            background-color: rgb(0 0 0 / 84%);
            border-radius: 5px;
            padding: 3px;
            border: none;
          }

        }

      }
    `);

const jsonParseOriginal = JSON.parse; // 1. keep a reference to the real function

JSON.parse = function () {
  // 2. replace it with a wrapper
  var a,
    r = jsonParseOriginal(...arguments); // 3. call the real one, same arguments
  // 1. "Load more" / infinite scroll responses
  try {
    if (
      (a =
        r?.onResponseReceivedEndpoints?.[0]?.appendContinuationItemsAction
          ?.continuationItems)
    ) {
      parseAr(a);
    }
  } catch (a) {}

  // 2. Navigating to another video (suggestions in the response)
  try {
    if (
      (a =
        r?.contents?.twoColumnWatchNextResults?.secondaryResults
          ?.secondaryResults?.results)
    ) {
      parseAr(a);
    }
  } catch (a) {}

  // 3. Same data, wrapped one level deeper in watchNextResponse
  try {
    if (
      (a =
        r?.watchNextResponse?.contents?.twoColumnWatchNextResults
          ?.secondaryResults?.secondaryResults?.results)
    ) {
      parseAr(a);
    }
  } catch (a) {}

  return r;
};

/**
 * Lookup table filled by the data-collection code (`parseAr`, called from the
 * `JSON.parse` hook and `ytInitialData`). Keys are video, short, or playlist IDs.
 *
 * @type {Record<string, ChannelLinkEntry>}
 */
const channelLinkByContentId = {};
/**
 * Extraction strategies tried in order for each suggestion item. The first one
 * that returns a result wins. Order matters: the single-channel lockup check
 * must precede the multi-channel one.
 *
 * @type {Array<(suggestionItem: any) => ExtractedChannelLink | null>}
 */
const CHANNEL_LINK_EXTRACTORS = [
  item => extractFromBylineRenderer(item?.compactVideoRenderer, 'videoId'),
  item => extractFromBylineRenderer(item?.endScreenVideoRenderer, 'videoId'),
  item =>
    extractFromBylineRenderer(item?.compactPlaylistRenderer, 'playlistId'),
  item => extractFromSingleChannelLockup(item?.lockupViewModel),
  item => extractFromMultiChannelLockup(item?.lockupViewModel),
];

fillChannelLinksFromInitialData();

//* thumbnail actions
waitForEach(queryForThumbEls, thumbEl => {
  const isNested = thumbEl.closest(queryForThumbEls) !== thumbEl;
  if (isNested) return; // skip if it's a nested thumbnail element
  // if (thumbEl.querySelector(queryForThumbEls)) return; // skip if it has a child thumbnail element

  const btnsContainerMainEl = createButtonsContainer(thumbEl);
  const linkEl = thumbEl.querySelector('a');
  if (!linkEl) return;
  const itemUrl = linkEl.href;

  const btnsContainerRowEl01 = generateElements(
    '<div class="btns-container-row" id="row-01"></div>',
    btnsContainerMainEl,
  );

  generateElements(
    '<a id="allow-play-link">▶️</a>',
    btnsContainerRowEl01,
  ).setAttribute('href', itemUrl + '#allow-play');

  if (!location.href.match(/\/@|\/channel\//))
    addLinkToVideos(thumbEl, btnsContainerRowEl01);

  addHighResThumbButton(thumbEl, btnsContainerRowEl01);

  thumbEl.addEventListener('mouseover', () => {
    const fullResThumbBtnEl =
      btnsContainerRowEl01.querySelector('#peekFullResThumb');
    const linkToVidsEl = btnsContainerRowEl01.querySelector('#linkToVids');
    setPreviewImgHref(fullResThumbBtnEl, thumbEl);
    setLinkToVidsHref(linkToVidsEl, thumbEl);
  });

  generateElements(
    `<button>⬇️</button>`,
    btnsContainerRowEl01,
  ).addEventListener('click', () => {
    addHistoryEntry(itemUrl);
    invokeDownloader('ytdlp', {
      urlToDownload: itemUrl,
      destination: 'x:\\tiktok',
      mode: 'noprompt',
      browser: 'firefox',
      profile: '3vm341ho.default-release',
    });
  });

  generateElements(
    '<button>👎🏻</button>',
    btnsContainerRowEl01,
  ).addEventListener('click', async () => {
    const menuBtn = thumbEl.querySelector(MENU_BTN_SELECTOR);
    if (!menuBtn) throw new Error('Menu button not found');
    menuBtn.click();
    const notInterestedEl = await waitFor(
      'yt-list-item-view-model',
      'Not interested',
    );
    await asyncTimeout(50);
    notInterestedEl.click();
  });
});

function addHighResThumbButton(thumbEl, parentEl) {
  const btnEl = generateElements(`<a>🖼️</a>`);
  btnEl.id = 'peekFullResThumb';
  btnEl.target = '_blank';
  parentEl.append(btnEl);
  setPreviewImgHref(btnEl, thumbEl);
}

function setPreviewImgHref(btnEl, thumbEl) {
  btnEl.textContent = '⏳';
  const videoLink = thumbEl.querySelector('a');
  const videoId = getVideoIdFromLink(videoLink);
  const fullResSrc = `https://i.ytimg.com/vi_webp/${videoId}/maxresdefault.webp`;
  btnEl.href = fullResSrc;
  btnEl.textContent = '🖼️';
}

async function addLinkToVideos(thumbEl, parentEl) {
  const newEl = generateElements(`<a>🖿</a>`, parentEl);
  newEl.target = '_blank';
  newEl.id = 'linkToVids';
  style(newEl, `text-decoration: none;`);
  setLinkToVidsHref(newEl, thumbEl);
  // newEl.addEventListener('mouseover', setLinkToVidsHref);
  return newEl;
}

async function setLinkToVidsHref(targetEl, thumbEl) {
  targetEl.textContent = '⏳';
  const prefetched = await getLinkToChannel(thumbEl);
  if (prefetched) {
    targetEl.href = `${prefetched}/videos`;
    targetEl.textContent = '🖿';
    return;
  }
  try {
    const linkToChannel = await getLinkToChannel(thumbEl);
    if (!linkToChannel) throw new Error('Channel link is unavailable');
    targetEl.href = `${linkToChannel}/videos`;
    targetEl.textContent = '🖿';
  } catch (error) {
    console.error('[YouTube] Failed to resolve channel videos link:', error);
    targetEl.removeAttribute('href');
    targetEl.textContent = '☹';
  }
}

async function getLinkToChannel_depricated(thumbEl) {
  const linkToChannelEl = thumbEl.querySelector(
    '[href^="https://www.youtube.com/@"]',
  );
  if (linkToChannelEl) {
    const matches = linkToChannelEl.href.match(/@(.+?)(\/|$)/);
    if (matches) return `https://www.youtube.com/@${matches[1]}`;
  }
  const itemEl = thumbEl.closest('[data-pe-identifier]');
  const channelUid = itemEl?.getAttribute('data-pe-identifier');
  if (channelUid) return `https://www.youtube.com/channel/${channelUid}`;

  const videoLinkEl = thumbEl.parentElement.querySelector('a');
  if (!videoLinkEl) return null;
  const videoId = getVideoIdFromLink(videoLinkEl);
  const channelId = await getChannelId(videoId, API_KEY);
  return `https://www.youtube.com/channel/${channelId}`;
}

function createButtonsContainer(parent) {
  const buttonsContainer = generateElements(
    `<div id=buttonsContainerMain></div>`,
  );
  parent.append(buttonsContainer);
  buttonsContainer.style = 'position: absolute; left: 5px; bottom: 5px;';

  return buttonsContainer;
}

function getVideoIdFromLink(linkEl) {
  return getYoutubeVideoIdFromUrl(linkEl.href);
}

//  MARK: New helpers

/**
 * Fills {@link channelLinkByContentId} from `ytInitialData`, the JSON YouTube
 * embeds in the first page load. This covers data that never passes through
 * the `JSON.parse` hook. (Replaces the original `fill_cv`.)
 *
 * Reads two sources: the watch-page suggestion sidebar and the end-screen
 * results. Missing paths are ignored, so it is safe on any page type.
 *
 * @returns {void}
 */
function fillChannelLinksFromInitialData() {
  /** @type {any} */
  const initialData = unsafeWindow.ytInitialData;
  console.log('xxx', initialData);
  try {
    parseSuggestionItems(
      initialData?.contents?.twoColumnWatchNextResults?.secondaryResults
        ?.secondaryResults?.results,
    );
    parseSuggestionItems(
      initialData?.playerOverlays?.playerOverlayRenderer?.endScreen
        ?.watchNextEndScreenRenderer?.results,
    );
  } catch (error) {
    console.error('Error parsing initial data:', error);
  }
}

/**
 * Walks a list of suggestion items and records each item's channel link in
 * {@link channelLinkByContentId}. Items matching no known format are skipped.
 * (Replaces the original `parseAr`.)
 *
 * If the list holds a single `itemSectionRenderer`, its inner `contents` are
 * used instead, because YouTube sometimes wraps the real list one level deeper.
 *
 * @param {any[] | undefined} suggestionItems - Items from a YouTube response,
 *   e.g. `continuationItems` or `secondaryResults.results`. Non-arrays are ignored.
 * @returns {void}
 *
 * @example
 * parseSuggestionItems(ytInitialData.contents.twoColumnWatchNextResults
 *   .secondaryResults.secondaryResults.results);
 */
function parseSuggestionItems(suggestionItems) {
  if (!Array.isArray(suggestionItems)) return;

  let itemsToParse = suggestionItems;
  if (suggestionItems.length === 1) {
    const unwrappedItems = suggestionItems[0]?.itemSectionRenderer?.contents;
    if (Array.isArray(unwrappedItems)) itemsToParse = unwrappedItems;
  }

  for (const suggestionItem of itemsToParse) {
    for (const extractChannelLink of CHANNEL_LINK_EXTRACTORS) {
      const extractedChannelLink = extractChannelLink(suggestionItem);
      if (extractedChannelLink) {
        channelLinkByContentId[extractedChannelLink.contentId] =
          extractedChannelLink.channelLink;
        break;
      }
    }
  }
}

/**
 * @typedef {Object} ExtractedChannelLink
 * @property {string} contentId - Video, short, or playlist ID the channel link belongs to.
 * @property {import('./types').ChannelLinkEntry} channelLink - A single channel path
 *   (e.g. `"/@somehandle"`), or an object mapping channel names to paths for collaborations.
 */

/**
 * Turns a raw channel identifier into a path usable directly as an `href`.
 *
 * - `"/@handle"` and `"/channel/UCxxx"` are returned unchanged.
 * - `"@handle"` becomes `"/@handle"`.
 * - Anything else is treated as a raw channel ID and becomes `"/channel/<id>"`.
 *
 * @param {string} rawChannelIdentifier - Handle path, handle, or channel ID.
 * @returns {string} A root-relative channel path.
 *
 * @example
 * normalizeChannelPath('UCabc123'); // => '/channel/UCabc123'
 * normalizeChannelPath('@someone'); // => '/@someone'
 */
function normalizeChannelPath(rawChannelIdentifier) {
  if (
    rawChannelIdentifier.startsWith('/@') ||
    rawChannelIdentifier.startsWith('/channel/')
  ) {
    return rawChannelIdentifier;
  }
  if (rawChannelIdentifier.startsWith('@')) return `/${rawChannelIdentifier}`;
  return `/channel/${rawChannelIdentifier}`;
}

/**
 * Reads a channel path from a YouTube `browseEndpoint` object, preferring the
 * readable handle (`canonicalBaseUrl`) over the raw channel ID (`browseId`).
 *
 * @param {{ canonicalBaseUrl?: string, browseId?: string } | undefined} browseEndpoint
 *   The endpoint object, or `undefined` if the path to it didn't exist.
 * @returns {string | null} A normalized channel path, or `null` if neither field is present.
 */
function readChannelPathFromBrowseEndpoint(browseEndpoint) {
  const rawChannelIdentifier =
    browseEndpoint?.canonicalBaseUrl || browseEndpoint?.browseId;
  return rawChannelIdentifier
    ? normalizeChannelPath(rawChannelIdentifier)
    : null;
}

/**
 * Extracts content ID and channel from the older "byline" renderers, which all
 * store the channel at `shortBylineText.runs[0].navigationEndpoint.browseEndpoint`.
 *
 * @param {any} renderer - A `compactVideoRenderer`, `endScreenVideoRenderer`,
 *   or `compactPlaylistRenderer` object.
 * @param {'videoId' | 'playlistId'} contentIdKey - Property holding the content ID.
 * @returns {ExtractedChannelLink | null} The extracted pair, or `null` if either part is missing.
 */
function extractFromBylineRenderer(renderer, contentIdKey) {
  const contentId = renderer?.[contentIdKey];
  const channelPath = readChannelPathFromBrowseEndpoint(
    renderer?.shortBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint,
  );
  return contentId && channelPath
    ? { contentId, channelLink: channelPath }
    : null;
}

/**
 * Extracts a single-channel result from the newer `lockupViewModel` format,
 * where the channel lives behind the avatar's tap command.
 *
 * @param {any} lockupViewModel - The `lockupViewModel` object of a suggestion item.
 * @returns {ExtractedChannelLink | null} The extracted pair, or `null` if not a single-channel lockup.
 */
function extractFromSingleChannelLockup(lockupViewModel) {
  const contentId = lockupViewModel?.contentId;
  const channelPath = readChannelPathFromBrowseEndpoint(
    lockupViewModel?.metadata?.lockupMetadataViewModel?.image
      ?.decoratedAvatarViewModel?.rendererContext?.commandContext?.onTap
      ?.innertubeCommand?.browseEndpoint,
  );
  return contentId && channelPath
    ? { contentId, channelLink: channelPath }
    : null;
}

/**
 * Extracts a collaboration result from a `lockupViewModel` whose avatar is a
 * stack of several channels. The channels come from the dialog's list items:
 * the title is the channel name and the handle is parsed out of the subtitle.
 *
 * Assumes the subtitle text has the handle as its third token when split on
 * characters outside `[\w@.\-_]` (copied from the original script; unverified
 * against the live format).
 *
 * @param {any} lockupViewModel - The `lockupViewModel` object of a suggestion item.
 * @returns {ExtractedChannelLink | null} The pair (a single path if only one channel
 *   was found, otherwise an object keyed by channel name), or `null` if none were found.
 */
function extractFromMultiChannelLockup(lockupViewModel) {
  const contentId = lockupViewModel?.contentId;
  const listItems =
    lockupViewModel?.metadata?.lockupMetadataViewModel?.image
      ?.avatarStackViewModel?.rendererContext?.commandContext?.onTap
      ?.innertubeCommand?.showDialogCommand?.panelLoadingStrategy?.inlineContent
      ?.dialogViewModel?.customContent?.listViewModel?.listItems;
  if (!contentId || !Array.isArray(listItems)) return null;

  /** @type {Record<string, string>} */
  const channelPathByName = {};
  for (const listItem of listItems) {
    const channelName = listItem?.listItemViewModel?.title?.content?.trim();
    const channelHandle =
      listItem?.listItemViewModel?.subtitle?.content?.split(/[^\w@.\-_]/)[2];
    if (channelName && channelHandle) {
      channelPathByName[channelName] = normalizeChannelPath(channelHandle);
    }
  }

  const channelNames = Object.keys(channelPathByName);
  if (channelNames.length === 0) return null;
  if (channelNames.length === 1)
    return { contentId, channelLink: channelPathByName[channelNames[0]] };
  return { contentId, channelLink: channelPathByName };
}

/**
 * CSS selector matching the anchor that links a suggested tile to its video,
 * covering both the old and the renamed (2026) class names.
 *
 * @type {string}
 */
const TILE_TITLE_LINK_SELECTOR =
  'a.yt-lockup-metadata-view-model__title, a.ytLockupMetadataViewModelTitle';

/**
 * Extracts the candidate content IDs from a YouTube link, in priority order:
 * playlist ID (`list`), video ID (`v`), then shorts ID (`/shorts/<id>`).
 *
 * @param {string} hrefValue - A relative or absolute YouTube URL.
 * @returns {string[]} Candidate IDs, highest priority first. Empty if none found.
 *
 * @example
 * extractContentIdCandidates('/watch?v=abc123&list=PL999');
 * // => ['PL999', 'abc123']
 */
function extractContentIdCandidates(hrefValue) {
  /** @type {string[]} */
  const candidateContentIds = [];

  let parsedUrl;
  try {
    parsedUrl = new URL(hrefValue, window.location.origin);
  } catch {
    return candidateContentIds;
  }

  const playlistId = parsedUrl.searchParams.get('list');
  const videoId = parsedUrl.searchParams.get('v');
  const shortsId = parsedUrl.pathname.match(/^\/shorts\/([^/?#]+)/)?.[1];

  if (playlistId) candidateContentIds.push(playlistId);
  if (videoId) candidateContentIds.push(videoId);
  if (shortsId) candidateContentIds.push(shortsId);

  return candidateContentIds;
}

/**
 * Returns the channel link(s) for a suggested-video tile.
 *
 * Finds the tile's video link, extracts the content ID from its URL, and
 * looks it up in {@link channelLinkByContentId}. Several IDs can be present
 * (e.g. a video inside a playlist), so each is tried in priority order and
 * the first one with a stored channel wins.
 *
 * @param {Element} suggestedItemEl - The tile element, typically a
 *   `yt-lockup-view-model`, or any element inside a tile (or the link itself).
 * @returns {ChannelLinkEntry | null}
 *   - `string`: a single channel path usable directly as an `href`.
 *   - `ChannelUrlByChannelName`: the tile has several channels (collaboration).
 *   - `null`: no link was found in the tile, or the map has no entry yet
 *     (the data may not have been parsed yet; retry on the next mutation).
 *
 * @example
 * const tileElement = document.querySelector('yt-lockup-view-model');
 * const channelLink = getLinkToChannel(tileElement);
 * if (typeof channelLink === 'string') {
 *   console.log(`Channel: https://www.youtube.com${channelLink}`);
 * } else if (channelLink) {
 *   console.log('Collaboration:', Object.keys(channelLink));
 * }
 */
function getLinkToChannel(suggestedItemEl) {
  const videoLinkElement =
    suggestedItemEl.querySelector(TILE_TITLE_LINK_SELECTOR) ??
    suggestedItemEl.closest('a[href]') ??
    suggestedItemEl.querySelector('a[href*="/watch"], a[href*="/shorts/"]');

  const videoHref = videoLinkElement?.getAttribute('href');
  if (!videoHref) return null;

  for (const contentId of extractContentIdCandidates(videoHref)) {
    const channelLinkEntry = channelLinkByContentId[contentId];
    if (channelLinkEntry) return channelLinkEntry;
  }

  return null;
}
