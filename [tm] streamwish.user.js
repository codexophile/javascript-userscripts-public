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
    const { sbHost, sbUrlCandidate } = await getStoryboardHost();

    // const storyboardUrl = `https://65s.io/img/4ouuqugv/29vdr/sprite.jpg`;
    // https://65s.io/img/4ouuqugv/29vdr/sprite.jpg
    const sbUrlCandidate2 = `https://${sbHost}/${videoId}0000.jpg`;
    // https://38x.io/img/ke43lago/enx4a/sprite.jpg
    // https://38x.io/8rji0000.jpg
    console.log({ sbUrlCandidate, sbUrlCandidate2 });
    const result = await checkImageUrls([sbUrlCandidate2, sbUrlCandidate]);

    //  const storyboardUrl = getStoryboardUrl();
    console.log(result, result[0]);

    await storyboardV2({
      parent: storyboardParent,
      columns: 10,
      rows: 10,
      video: videoEl,
      totalSlots: 100,
      imageUrls: [sbUrlCandidate2],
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
  const urlObj = new URL(previewImgUrl);
  const obj = { sbHost: urlObj.hostname, sbUrlCandidate: previewImgUrl };
  console.log(obj);
  return obj;
}
