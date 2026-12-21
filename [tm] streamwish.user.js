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

    if (attemptStoryboardWithPlayerApi(storyboardParent, videoEl)) return;

    const videoId = location.pathname.split('/').pop();
    const { sbHost, sbUrlCandidate } = await getStoryboardHost();

    // const storyboardUrl = `https://65s.io/img/4ouuqugv/29vdr/sprite.jpg`;
    // https://65s.io/img/4ouuqugv/29vdr/sprite.jpg
    const sbUrlCandidate2 = `https://${sbHost}/${videoId}0000.jpg`;
    // https://38x.io/img/ke43lago/enx4a/sprite.jpg
    // https://38x.io/8rji0000.jpg

    // https://38x.io/img/m5ies7el/sgkpm/sprite.jpg
    // https://38x.io/img/m5ies7el/sgkpm/sprite.jpg
    const result = await checkImageUrls([sbUrlCandidate2, sbUrlCandidate]);
    if (!result.length) {
      console.log('No working storyboard images found.');
      return;
    }

    const chosenImgUrl = result[0].imageUrl;

    await storyboardV2({
      parent: storyboardParent,
      columns: 10,
      rows: 10,
      video: videoEl,
      totalSlots: 100,
      imageUrls: [chosenImgUrl],
      controls: { enabled: true },
    });
  })();
})();

async function attemptStoryboardWithPlayerApi(storyboardParent, videoEl) {
  console.log('xxx');
  const tracks = jwplayer().getConfig().tracks;
  if (!tracks || !tracks.length) {
    console.log('No storyboard tracks found in player API.');
    return;
  }
  const thumbnailFileUrls = tracks
    .filter(item => item.kind === 'thumbnails')
    .map(item => item.file);
  if (!thumbnailFileUrls.length) {
    console.log('No thumbnail file URLs found in player API tracks.');
    return;
  }

  const chosenUrl = thumbnailFileUrls[0];
  const searchParaObj = new URLSearchParams(chosenUrl);
  if (searchParaObj && searchParaObj.has('url')) {
    const sbUrl = searchParaObj.get('url');
    await storyboardV2({
      parent: storyboardParent,
      columns: 10,
      rows: 10,
      video: videoEl,
      totalSlots: 100,
      imageUrls: [sbUrl],
      controls: { enabled: true },
    });
    return true;
  }

  const arr = chosenUrl.split('/');
  arr.pop();
  const baseUrl = arr.join('/') + '/';
  console.log(chosenUrl, baseUrl);

  try {
    await storyboardV2({
      webvtt: await fetch(chosenUrl).then(res => res.text()),
      baseUrl,
      parent: storyboardParent,
      video: videoEl,
      controls: { enabled: true },
    });
  } catch (error) {
    return false;
  }
  return true;
}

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
