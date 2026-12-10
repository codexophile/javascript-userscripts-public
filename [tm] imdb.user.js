'use strict';
console.log('imdb userscript');
//* Helpers
function getImdbTitleId(url) {
  const matches = url.match(/\/(tt.+?)(\/|$)/);
  return matches ? matches[1] : null;
}
function sanitizeLink(originalUrl) {
  try {
    const newUrl = new URL(originalUrl, location.href);
    let updated = false;

    [...newUrl.searchParams.keys()].forEach(paramName => {
      if (paramName === 'ref' || paramName.startsWith('ref_')) {
        newUrl.searchParams.delete(paramName);
        updated = true;
      }
    });

    if (updated) {
      return newUrl.toString();
    }
    return originalUrl;
  } catch (error) {
    console.warn('Failed to sanitize IMDb link:', originalUrl, error);
  }
}
async function addExternalLinks(
  imdbUrl,
  title = null,
  year = null,
  {
    attachToEl = null,
    addYtsLink = false,
    addLeetLink = false,
    addExtoLink = false,
    addCritickerLink = false,
    addYoutubeLink = false,
  },
) {
  const titleId = getImdbTitleId(imdbUrl);

  if (addYtsLink) addExtLink('https://yts.gg/', 'browse-movies/' + titleId);
  if (addLeetLink)
    addExtLink('https://1337x.to/', `search/${title}+${year}/1/`);
  if (addExtoLink) addExtLink('https://ext.to/', `browse/?imdb_id=${titleId}`);
  if (addCritickerLink)
    addExtLink('https://www.criticker.com/', `?search=${titleId}`);
  if (addYoutubeLink)
    addExtLink(
      'https://www.youtube.com/',
      `results?search_query=${title}+${year}`,
    );

  function addExtLink(
    urlBase,
    urlRest,
    imgSrc = `https://www.google.com/s2/favicons?sz=64&domain=${urlBase}`,
  ) {
    generateElements(
      `
            <li class=ipc-inline-list__item>
                <a target=_blank href=${urlBase}${urlRest}>
                    <img style='width: 32px' src='${imgSrc}'>
                </a>
            </li>`,
      attachToEl,
    );
  }
}

if (location.host === 'www.imdb.com') {
  await imdbMain();
}

async function imdbMain() {
  const malFormed = /\/(%3F.+?)(?:\/|$)/;
  const matches = location.href.match(malFormed);
  if (location.href.includes('https://m.')) {
    location.replace(location.href.replace('https://m.', 'https://www.'));
  } else if (matches) {
    const proper = decodeURIComponent(matches[1]);
    const newUrl = location.href.replace(malFormed, proper);
    location.replace(newUrl);
  } else if (location.href.includes('/mediaindex/')) {
    //* gallery/mediaindex flex-wrap fix
    // waitForEach(
    //   '[data-testid="sub-section-images"] > section > div',
    //   rowEl => {},
    // );
  } else if (location.href.includes('/title/')) {
    //* bring review titles up
    (function () {
      const processedReviewsIds = new Set();

      const targetParentEl = document.querySelectorAll(
        '[data-testid="hero-parent"] > div > div:first-child',
      )[2];
      style(targetParentEl, `flex-wrap: balance; width: stretch;`);

      const contEl = generateElements(
        `<div id="reviews-brought-up"></div>`,
        targetParentEl,
      );
      style(
        contEl,
        `
      display: flex;
      flex-direction: column;
      flex-wrap: balance;
      max-height: 500px;
      max-width: 500px;
      margin: 20px;
    `,
      );
      waitForEach(
        '[data-testid="user-reviews-summary-shoveler"] .ipc-list-card--span',
        reviewEl => {
          const reviewLinkEl = reviewEl.querySelector(
            '[href*="/reviews/?featured="]',
          );
          const urlObj = new URL(reviewLinkEl.href);
          const reviewId = urlObj.searchParams.get('featured');
          if (processedReviewsIds.has(reviewId)) return;
          const clonedEl = reviewEl.cloneNode(true);
          clonedEl.querySelector('.ipc-html-content').remove();
          style(
            clonedEl,
            `
            max-width: fit-content;
            font-size: 1.2rem;
            display: block;
            margin-bottom: 10px;
          `,
          );
          contEl.appendChild(clonedEl);

          processedReviewsIds.add(reviewId);
        },
      );
    })();

    //  MARK: external links
    const heroEl = await waitFor(`[data-testid="hero__pageTitle"] ~ ul`);
    const titleEl = await waitFor(`[data-testid="hero__pageTitle"]`);
    const title = encodeURIComponent(titleEl.textContent);
    const yearEl = await waitFor(`[href*="/releaseinfo"]`);
    const year = yearEl.textContent;
    await addExternalLinks(location.href, title, year, {
      attachToEl: heroEl,
      addYoutubeLink: true,
      addCritickerLink: true,
      addExtoLink: true,
      addYtsLink: true,
    });

    //* tooltips for genre/interests pill elements
    (function () {
      const genrePillEls = document.querySelectorAll(
        '[data-testid="interests"] .ipc-chip',
      );
      genrePillEls.forEach(async pillEl => {
        pillEl.addEventListener('click', async event => {
          event.preventDefault();
          const url = pillEl.href;
          const loaderEl = generateElements(`<div>🔃</div>`, pillEl);
          const doc = await fetchDoc(url);
          const descriptionSectionEl = doc.querySelector(
            '[data-testid="interest-description-and-chips"]',
          );
          const enrollDialog = new VanillaDialog({
            content: descriptionSectionEl,
            mode: 'modal',
            closeOnBackdrop: true,
          });
          enrollDialog.show();
          loaderEl.remove();
        });
        style(pillEl, `outline: 1px solid #ceb55d; `);
        return;
      });
    })();
    //* watched filter for "more like this"
    (function () {
      const targetEl = document.querySelector(
        `[data-testid="MoreLikeThis"] .ipc-title__actions`,
      );
      if (targetEl) {
        const filterBtnEl = generateElements(`<button">👁️</button>`, targetEl);
        filterBtnEl.classList = 'ipc-btn ipc-btn--secondary ipc-btn--small';
        filterBtnEl.style = 'margin-left: 8px;';
        let toggled = false;
        filterBtnEl.addEventListener('click', () => {
          const locatorEls = document.querySelectorAll(
            '.ipc-rate-button--rated',
          );
          locatorEls.forEach(el => {
            const parentEl = el.closest('.ipc-poster-card');
            if (parentEl) {
              parentEl.style.display = toggled ? '' : 'none';
            }
          });
          toggled = !toggled;
        });
      }
    })();
    //* adding "connections" to the top nav
    (function () {
      const subNavbarEl = document.querySelector(
        `[data-testid="hero-subnav-bar-topic-links"]`,
      );
      if (subNavbarEl) {
        const titleId = getImdbTitleId(location.href);
        if (!titleId) return;
        generateElements(
          `<li role="presentation" class="ipc-inline-list__item">
          <a
            class="ipc-link ipc-link--baseAlt ipc-link--inherit-color"
            href=/title/${titleId}/movieconnections/>Connections
          </a>
        </li>`,
          subNavbarEl,
        );
      }
    })();
    //* link to gallery fix
    (function () {
      const photosLinkEl = document.querySelector(
        `[data-testid="Photos"] > [data-testid="photos-title"] a`,
      );
      if (photosLinkEl) {
        photosLinkEl.href = photosLinkEl.href.replace(
          /\/mediaviewer\/.+/,
          '/mediaindex/',
        );
      }
    })();
  }

  //* average rating button for seasons pages
  (async function () {
    if (!location.href.includes('/episodes/')) return;
    const { addButton } = await Collapsible();
    addButton('⭐', null, () => {
      const ratingEls = document.querySelectorAll(
        '.episode-item-wrapper .ipc-rating-star--currentUser .ipc-rating-star--rating',
      );
      const noOfEpisodes = ratingEls.length;
      const valuesArr = Array.from(ratingEls).map(el =>
        parseFloat(el.textContent.trim()),
      );
      const average = valuesArr.reduce((sum, n) => sum + n, 0) / noOfEpisodes;
      alert(
        `Average rating for ${noOfEpisodes} episodes: ${average.toFixed(2)}`,
      );
    });
  })();

  //* location.href/link fixes
  history.pushState({ state: 1 }, 'new state', sanitizeLink(location.href));
  waitForEach('a[href*="ref"]', linkEl => {
    const newUrl = sanitizeLink(linkEl.href);
    linkEl.href = newUrl ? newUrl : linkEl.href;
  });

  //? I'm not sure what this is 👇
  const $moreFromSectionEl = $(`[data-testid="more-from-section"]`);
  $moreFromSectionEl.insertBefore('[data-testid="contribution"]');
}
