(async function () {
  'use strict';

  const playerEl = await waitFor(`.jwplayer`);

  window.close = () => {};

  const videoTitle = document.title.replace(' • [Browser:Private-profile]', '');
  if (location.href.includes('/e/'))
    setupYtDlpBtn(null, videoTitle, '#titleM3u8Link');
  if (location.href.includes('/f/')) {
    // const downloadUrl = document.querySelector(`.submit-btn`).href;
    setupYtDlpBtn(null, videoTitle, '.submit-btn');
  }

  (async function () {
    ('use strict');

    const mediaPlayerElQuery = `#media-player, #vplayer`;

    GmAddStyle(`
      div:has(>${mediaPlayerElQuery}) {
        overflow: auto !important;
      }
      ${mediaPlayerElQuery} {
        height: 70vh !important; 
      }
    `);

    const videoEl = await waitFor(`video`);
    videoEl.volume = 0.01;

    const mediaPlayerEl = await waitFor(mediaPlayerElQuery);
    const storyboardParent = generateElements(
      `<div></div>`,
      mediaPlayerEl.parentElement,
    );

    const videoId = location.pathname.split('/').pop();
    const storyboardHost = await getStoryboardHost();

    // const storyboardUrl = `https://65s.io/img/4ouuqugv/29vdr/sprite.jpg`;
    // https://65s.io/img/4ouuqugv/29vdr/sprite.jpg
    const storyboardUrl = `https://${storyboardHost}/${videoId}0000.jpg`;
    //  const storyboardUrl = getStoryboardUrl();
    console.log(storyboardUrl);

    await storyboardV2({
      parent: storyboardParent,
      columns: 10,
      rows: 10,
      video: videoEl,
      totalSlots: 100,
      imageUrls: [storyboardUrl],
      controls: { enabled: true },
    });
  })();
})();

function getStoryboardUrl() {
  const posterEl = document.querySelector(`#player-button-container`);
  const previewEl = document.querySelector(`.jw-preview.jw-reset`);
  const previewImgUrl = (
    previewEl.style.backgroundImage || posterEl.style.backgroundImage
  )
    .match(/['"](.*)['"]/)[1]
    .replace('/poster.jpg', '/sprite.jpg');
  return previewImgUrl;
}

async function getStoryboardHost() {
  const query = [
    `#player-button-container`,
    `.jw-preview.jw-reset`,
    `.jw-time-thumb`,
  ]
    .map(selector => `${selector}[style*="background-image"]`)
    .join(', ');
  console.log('Waiting for an element containing storyboard images...', query);
  const foundEl = await waitFor(query);
  const previewImgUrl = foundEl.style.backgroundImage.match(/['"](.*)['"]/)[1];
  console.log(previewImgUrl);
  const urlObj = new URL(previewImgUrl);
  return urlObj.hostname;
}
