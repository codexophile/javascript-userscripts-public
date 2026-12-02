'use strict';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#e3e3e3"><path d="M120-200q-33 0-56.5-23.5T40-280v-400q0-33 23.5-56.5T120-760h400q33 0 56.5 23.5T600-680v400q0 33-23.5 56.5T520-200H120Zm600-320q-17 0-28.5-11.5T680-560v-160q0-17 11.5-28.5T720-760h160q17 0 28.5 11.5T920-720v160q0 17-11.5 28.5T880-520H720Zm40-80h80v-80h-80v80ZM120-280h400v-400H120v400Zm40-80h320L375-500l-75 100-55-73-85 113Zm560 160q-17 0-28.5-11.5T680-240v-160q0-17 11.5-28.5T720-440h160q17 0 28.5 11.5T920-400v160q0 17-11.5 28.5T880-200H720Zm40-80h80v-80h-80v80Zm-640 0v-400 400Zm640-320v-80 80Zm0 320v-80 80Z"/></svg>';

window.addEventListener('yt-navigate-finish', () => addStoryboard(true));

async function addCollapsibleShortcut() {
  const collapsible = await Collapsible();
  const storyboardBtnEl = collapsible.addButton('', null, () =>
    addStoryboard(true),
  );
  generateElements(SVG, storyboardBtnEl);
}

//* adding the main storyboard for the video page

async function addStoryboard(force = false) {
  if (!location.href.includes('/watch?v=')) return; // 🛑

  const video = await waitFor(`video`);
  if (!video) {
    console.warn('[YT-Storyboard] Video element not found');
    return;
  }

  if (!force && video.duration >= 3600) {
    console.warn(
      '[YT-Storyboard] Video duration exceeds 1 hour, skipping storyboard generation',
    );
    return;
  }

  const storyboardUrl = new URL(location.href);
  storyboardUrl.hash = '';
  const storyboardHref = storyboardUrl.href;
  const existingStoryboard = document.querySelector(`#storyboardParent`);
  if (existingStoryboard?.dataset.storyboardUrl === storyboardHref) return;
  existingStoryboard?.remove();
  document
    .querySelectorAll(`#collapsibleContent > .storyboardControl`)
    .forEach(item => {
      item.remove();
    });

  const sbLocator = await waitFor('#above-the-fold > #top-row');
  if (location.href.replace(location.hash, '') !== storyboardHref) return;
  const sbParent = generateElements(`<div id=storyboardParent></div>`);
  sbParent.dataset.storyboardUrl = storyboardHref;
  sbLocator.after(sbParent);
  const ytHtml = await GMXmlHttpReqResponse(storyboardHref);
  const { allUrls, trueNoOfSlots, samplingFq, horizontal, vertical } =
    generateAllYouTubeSbUrls(ytHtml);

  // Validate storyboard data
  if (!allUrls || allUrls.length === 0) {
    setInnerHTML(
      sbParent,
      '<div style="padding: 10px; color: #ff6b6b;">⚠️ Storyboard not available for this video</div>',
    );
    console.warn('[YT-Storyboard] No storyboard URLs generated');
    return;
  }

  try {
    await storyboardV2({
      video,
      parent: sbParent,
      columns: horizontal || 5,
      rows: vertical || 5,
      interval: samplingFq,
      totalSlots: trueNoOfSlots,
      imageUrls: [...allUrls],
      controls: { enabled: true, pauseOnLocate: true },
    });
  } catch (error) {
    console.log(error);
  }
}

const QUERY = `a[href*='/watch']:not(#allow-play-link)`;
waitForEach('#row-01.btns-container-row', async btnsContainerEl => {
  const peekButton = generateElements(`<button class=peekButton>🫣</button>`);
  btnsContainerEl.append(peekButton);

  peekButton.addEventListener('click', async event => {
    event.preventDefault();

    peekButton.textContent = '🔄';

    try {
      const videoLinkEl = btnsContainerEl
        .closest(`*:has(${QUERY})`)
        .querySelector(QUERY);
      const videoUrl = videoLinkEl.href;

      const ytHtml = await GMXmlHttpReqResponse(videoUrl);
      const { allUrls, trueNoOfSlots, samplingFq, horizontal, vertical } =
        generateAllYouTubeSbUrls(ytHtml);

      // Validate storyboard data
      if (!allUrls || allUrls.length === 0) {
        peekButton.textContent = '❌';
        alert('Storyboard not available for this video');
        setTimeout(() => {
          peekButton.textContent = '🫣';
        }, 2000);
        return;
      }

      const headerLink = generateElements(
        `<a href=${videoUrl} target=_blank> ${videoLinkEl.textContent} </a>`,
      );
      const modalBody = generateElements('<div></div>');

      const modal = new ModalBox({
        width: '95vw',
        backgroundColor: '#f0f0f0',
        headerColor: '#3498db',
        animation: true,
        closeOnEscape: true,
        closeOnOutsideClick: true,
        amplifyWheelScrolling: true,
      });

      modal.setTitle(headerLink);
      modal.setContent(modalBody);

      await storyboardV2({
        parent: modalBody,
        columns: horizontal || 5,
        rows: vertical || 5,
        linkUrl: videoUrl,
        interval: samplingFq,
        totalSlots: trueNoOfSlots,
        imageUrls: [...allUrls],
      });

      peekButton.textContent = '🫣';
      modal.show();
      addHistoryEntry(videoUrl);
    } catch (error) {
      console.error('[YT-Storyboard] Peek error:', error);
      peekButton.textContent = '❌';
      setTimeout(() => {
        peekButton.textContent = '🫣';
      }, 2000);
    }
  });
});
