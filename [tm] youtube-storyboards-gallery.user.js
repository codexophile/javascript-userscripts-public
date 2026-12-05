'use strict';
if (window.top !== window.self) return; // Don't run on frames or iframes

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#e3e3e3"><path d="M627-520h133v-160H627v160Zm-214 0h133v-160H413v160Zm-213 0h133v-160H200v160Zm0 240h133v-160H200v160Zm213 0h133v-160H413v160Zm214 0h133v-160H627v160Zm-507 0v-400q0-33 23.5-56.5T200-760h560q33 0 56.5 23.5T840-680v400q0 33-23.5 56.5T760-200H200q-33 0-56.5-23.5T120-280Z"/></svg>';

const collapsible = await Collapsible();
const galleryPopoverEl = collapsible.addPopup('gallery-popover');
GM_addStyle(`
    #gallery-popover:popover-open {

      overflow: visible;
      max-height: none;
      height: auto;

      &, .container {
        display: flex;
        flex-direction: column;
        flex-wrap: nowrap;
        padding: 10px;
        
        .container {
          overflow-y: auto;
          max-height: 70vh;
          width: 1000px;
          /* height: 1000px; */
          flex-direction: row;
          flex-wrap: wrap;

          & > * {
            max-width: 200px;
            padding: 5px;

            & > .ytLockupViewModelContentImage {
              width: 200px;
            }
          }
        }

        a {
          display: block;
          margin: 5px 0;
          text-decoration: none;
          color: #3498db;
          font-size: 14px;
        }
      }
    }
  `);

const linksPreviewContainerEl = generateElements(
  '<div class="container"></div>',
  galleryPopoverEl,
);
const restEl = generateElements('<div class="rest"></div>', galleryPopoverEl);
style(restEl, 'display: flex; align-items: center; margin-top: 10px;');
const linksDetailsEl = generateElements(
  '<div class="links-details"></div>',
  restEl,
);

const galleryBtnEl = collapsible.addButton('', galleryPopoverEl);
galleryBtnEl.title = 'YouTube storyboard gallery';
generateElements(SVG, galleryBtnEl);
galleryBtnEl.addEventListener('click', () => {
  linksPreviewContainerEl.replaceChildren();
  const getQuery = getYoutubePostQuery({ freshRss: true });
  const excludeQuery = getYoutubeWatchedMarkersQuery();
  const elements = document.querySelectorAll(
    `${getQuery}:not(${excludeQuery})`,
  );
  const uniqueEls = uniqueByHref(elements);

  linksDetailsEl.textContent = `Found: ${uniqueEls.length}`;
  uniqueEls.forEach(element => {
    const alreadyEl = linksPreviewContainerEl.querySelector(
      `a[href="${element.href}"]`,
    );
    if (alreadyEl) {
      console.log(`Skipping duplicate link: ${element.href}`, alreadyEl);
      return;
    }
    const wrapperEl = generateElements(
      `<div class="cdx-wrapper"></div>`,
      linksPreviewContainerEl,
    );
    generateElements(
      `<input type="checkbox" checked style="margin-right: 5px;">`,
      wrapperEl,
    );
    const clonedEl = element
      .querySelector('a[href*="youtube.com"]')
      .cloneNode(true);
    clonedEl.removeAttribute('style');
    wrapperEl.appendChild(clonedEl);
  });
});

//  MARK: buttons

generateElements(
  `<button style="margin-left: 10px;">ytdlp</button>`,
  restEl,
).addEventListener('click', () => {
  invokeDownloader('ytdlp-sb', { urlToDownload: location.href });
});

const thisTabButton = generateElements(
  `<button style="margin-left: 10px;">This tab</button>`,
  restEl,
);
thisTabButton.addEventListener('click', async () => {
  const allVideoLinksSet = new Set();
  linksPreviewContainerEl.querySelectorAll('.cdx-wrapper').forEach(wrapper => {
    const checkBoxEl = wrapper.querySelector('input[type="checkbox"]');
    if (checkBoxEl && checkBoxEl.checked) {
      const videoLinkEl = wrapper.querySelector('a');
      const videoHref = videoLinkEl.href;
      const videoId = getYoutubeVideoIdFromUrl(videoHref);
      console.log('xxx');
      const videoThumbSrc =
        wrapper.querySelector('img')?.src ||
        getYoutubeFullResThumbSrc(videoId) ||
        null;
      if (videoLinkEl && videoHref) {
        console.log('xxx');
        allVideoLinksSet.add({ href: videoHref, thumb: videoThumbSrc });
      }
    }
  });

  const modalBody = generateElements('<div></div>');
  console.log('ggg');
  const modal = new ModalBox({
    width: '95vw',
    backgroundColor: '#f0f0f0',
    headerColor: '#3498db',
    animation: true,
    closeOnEscape: true,
    closeOnOutsideClick: true,
    amplifyWheelScrolling: true,
  });
  modal.setTitle('YouTube storyboard gallery');
  modal.setContent(modalBody);
  modal.show();

  const progressElement = createProgressIndicator(document.body);
  modal.modal.addEventListener('close', () => progressElement.remove(), {
    once: true,
  });
  await processGalleryBatch(allVideoLinksSet, modalBody, progressElement);
});

const newTabButton = generateElements(
  `<button style="margin-left: 10px;">New tab</button>`,
  restEl,
);
newTabButton.addEventListener('click', async () => {
  try {
    const allVideoLinks = gatherAllVideoLinks();
    const progressElement = createProgressIndicator(document.body);
    if (allVideoLinks.length === 0) {
      console.warn('No video links found.');
      updateProgress(progressElement, 0, 0, { successful: 0, failed: 0 });
      return;
    }

    const newWindow = window.open('', '_blank');
    if (!newWindow) {
      console.log('Failed to open new window.');
      progressElement.textContent = 'Unable to open a new tab.';
      return;
    }

    newWindow.document.body.style.backgroundColor = 'black';
    const newWindowProgress = createProgressIndicator(newWindow.document.body);
    await processGalleryBatch(
      allVideoLinks,
      newWindow.document.body,
      progressElement,
      newWindowProgress,
    );
  } catch (error) {
    console.error('An error occurred:', error);
  }
});

/**
 * Creates a progress indicator attached to the supplied document element.
 * @param {HTMLElement} parentElement Element that receives the indicator.
 * @returns {HTMLDivElement} The progress indicator element.
 */
function createProgressIndicator(parentElement) {
  const progressElement = parentElement.ownerDocument.createElement('div');
  progressElement.dataset.progressContainer = 'true';
  style(
    progressElement,
    `
      position: fixed;
      top: 20px;
      right: 20px;
      max-width: min(90vw, 420px);
      background: rgba(0, 0, 0, 0.85);
      color: white;
      padding: 10px 15px;
      border-radius: 5px;
      z-index: 9999;
      font-size: 14px;
      line-height: 1.4;
    `,
  );
  parentElement.appendChild(progressElement);
  return progressElement;
}

/**
 * Processes each video link and updates all active progress indicators.
 * @param {string[]} videos Video URLs to process.
 * @param {HTMLElement} targetElement Element that receives gallery items.
 * @param {HTMLElement} progressElement Primary progress indicator.
 * @param {HTMLElement|null} secondaryProgressElement Optional second indicator.
 * @returns {Promise<void>} Resolves after every requested item is processed.
 */
async function processGalleryBatch(
  videos,
  targetElement,
  progressElement,
  secondaryProgressElement = null,
) {
  const results = { successful: 0, failed: 0 };
  const total = videos.size || videos.length;
  updateProgress(progressElement, 0, total, results, secondaryProgressElement);
  [...videos].forEach(async (videoItem, index) => {
    try {
      const href = videoItem.href;
      const response = await GMXmlHttpReqResponse(href);
      const storyboardObj = generateAllYouTubeSbUrls(response);
      storyboardObj.href = href;
      if (!storyboardObj.allUrls?.length) {
        throw new Error('No storyboard URLs generated');
      }

      await createStoryboardGalleryItem(
        storyboardObj,
        targetElement,
        index,
        total,
      );
      results.successful++;
    } catch (error) {
      results.failed++;
      createFailedGalleryItem(
        videoItem,
        error,
        targetElement,
        // index,
        // videoLinks.length,
      );
      console.error(`Error processing video ${videoItem}:`, error);
    }

    updateProgress(
      progressElement,
      results.successful + results.failed,
      total,
      results,
      secondaryProgressElement,
    );
  });
}

/**
 * Updates one or two progress indicators with the current batch result.
 * @param {HTMLElement} progressElement Primary progress indicator.
 * @param {number} completed Number of processed items.
 * @param {number} total Number of requested items.
 * @param {{successful: number, failed: number}} results Batch result counts.
 * @param {HTMLElement|null} secondaryProgressElement Optional second indicator.
 * @returns {void}
 */
function updateProgress(
  progressElement,
  completed,
  total,
  results,
  secondaryProgressElement = null,
) {
  const message =
    completed === total
      ? `Completed: ${completed}/${total} | Successful: ${results.successful} | Failed: ${results.failed}`
      : `Loading: ${completed}/${total} | Successful: ${results.successful} | Failed: ${results.failed}`;
  progressElement.textContent = message;
  if (secondaryProgressElement) secondaryProgressElement.textContent = message;
}

/**
 * Renders one storyboard gallery item into the requested target element.
 * @param {Object} item Parsed storyboard data with its source URL.
 * @param {HTMLElement} targetElement Element that receives the gallery item.
 * @returns {Promise<void>} Resolves after the storyboard has rendered.
 */
async function createStoryboardGalleryItem(item, targetElement, index, total) {
  const galleryItemEl = generateElements(`<div class="gallery-item"></div>`);
  style(
    galleryItemEl,
    `
      background: #ffffff;
      border: 1px solid #b8d8f0;
      border-left: 5px solid #3498db;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(31, 78, 121, 0.12);
      margin: 10px 0;
      padding: 14px 16px;
    `,
  );
  const galleryItemHeader = generateElements(
    '<div class="gallery-item-header"></div>',
    galleryItemEl,
  );
  style(
    galleryItemHeader,
    `
      position: sticky;
      top: 0;
      background: #ffffff;
      font-size: 20px;
      box-shadow: 0 3px 8px rgba(31, 78, 121, 0.22);
      `,
  );
  style(galleryItemHeader, 'margin-bottom: 10px;');
  generateElements(
    `<span
      id="gallery-item-index"
      style="font-size: 14px; color: #555;">(${index + 1}/${total})</span>`,
    galleryItemHeader,
  );
  const statusLabel = generateElements(
    '<strong>Successful</strong> ',
    galleryItemHeader,
  );
  style(statusLabel, 'color: #18794e; margin-right: 8px;');
  const galleryLink = generateElements('<a></a>', galleryItemHeader);
  galleryLink.href = item.href;
  galleryLink.target = '_blank';
  galleryLink.rel = 'noopener noreferrer';
  galleryLink.textContent = item.href;
  generateElements(`<button>⬇️</button>`, galleryItemHeader).addEventListener(
    'click',
    () => {
      addHistoryEntry(item.href);
      invokeDownloader('ytdlp', {
        urlToDownload: item.href,
        browser: 'firefox',
        profile: '3vm341ho.default-release',
        destination: 'Y:\\@TOP\\yt-ind',
        mode: 'noprompt',
      });
    },
  );
  generateElements(
    `<button>yt-ind</button>`,
    galleryItemHeader,
  ).addEventListener('click', () => {
    addHistoryEntry(item.href);
    GM_setClipboard(`initiate-ytdlp:url:${item.href}::`);
  });
  const storyboardContainer = generateElements(`<div></div>`, galleryItemEl);
  await storyboard({
    storyboardParent: storyboardContainer,
    horizontal: item.horizontal || 5,
    vertical: item.vertical || 5,
    linkToVid: item.href,
    samplingFq: item.samplingFq,
    trueNoOfSlots: item.trueNoOfSlots,
    imgUrls: item.allUrls,
    // maxHeight: 'unset',
  });
  targetElement.append(galleryItemEl);
}

/**
 * Renders a failed URL with its failure reason beside successful items.
 * @param {string} videoItem URL that failed to render.
 * @param {unknown} error Error thrown while processing the URL.
 * @param {HTMLElement} targetElement Element that receives the failure card.
 * @returns {HTMLDivElement} The rendered failure card.
 */
function createFailedGalleryItem(videoItem, error, targetElement) {
  const galleryItemEl = generateElements('<div class="gallery-item"></div>');
  style(
    galleryItemEl,
    `
      background: #fff5f5;
      border: 1px solid #f0b8b8;
      border-left: 5px solid #d64545;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(130, 31, 31, 0.1);
      margin: 10px 0;
      padding: 14px 16px;
    `,
  );

  const header = generateElements('<div></div>', galleryItemEl);
  style(header, 'margin-bottom: 8px;');
  const statusLabel = generateElements('<strong>Failed</strong> ', header);
  style(statusLabel, 'color: #b42318; margin-right: 8px;');
  const link = generateElements('<a></a>', header);
  const href = videoItem.href;
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = href;

  generateElements(
    `<img src=${videoItem.thumb} alt="Thumbnail" style="max-width: 200px; margin-top: 10px;">`,
    galleryItemEl,
  );

  const reason = generateElements('<div></div>', galleryItemEl);
  reason.textContent = `Reason: ${getErrorMessage(error)}`;
  style(reason, 'color: #7a271a; white-space: pre-wrap;');

  targetElement.append(galleryItemEl);
  return galleryItemEl;
}

/**
 * Converts an unknown thrown value into a useful display message.
 * @param {unknown} error Thrown value from the failed operation.
 * @returns {string} Human-readable failure reason.
 */
function getErrorMessage(error) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  try {
    return JSON.stringify(error) || 'Unknown error';
  } catch {
    return 'Unknown error';
  }
}

function gatherAllVideoLinks() {
  elements.forEach(element => {
    console.log(element);
  });
}

/**
 * Returns a new array of elements from a NodeList with duplicate `href` values removed.
 * The first element encountered for each distinct href is kept; later ones are dropped.
 *
 * @param {NodeListOf<HTMLAnchorElement> | HTMLAnchorElement[]} nodes - The elements to deduplicate.
 * @returns {HTMLAnchorElement[]} Elements with unique `href` values, in original document order.
 */
function uniqueByHref(nodes) {
  const seen = new Map();
  for (const node of nodes) {
    const href = node.querySelector('a')?.href || node.href;
    console.log(href);
    if (!seen.has(href)) seen.set(href, node);
  }
  return [...seen.values()];
}
