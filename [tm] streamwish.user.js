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
    'use strict';
    console.log('streamwi');

    // GmAddStyle(`
    //   body {
    //     /* flex-direction: column; */
    //     overflow: auto;

    //     #media-player {
    //       height: 70vh !important;
    //       &, & * {
    //         overflow: auto !important;
    //         position: relative !important;
    //       }
    //     }

    //     div:has(>#media-player) {
    //       position: relative;
    //       overflow: auto !important;
    //     }
    //   }
    // `);

    const mediaPlayerElQuery = `#media-player, #vplayer`;

    GmAddStyle(`
      div:has(>${mediaPlayerElQuery}) {
        overflow: auto !important;
      }
      ${mediaPlayerElQuery} {
        height: 70vh !important; 
      }
    `);

    const videoEl = document.querySelector(`video[src]`);
    videoEl.volume = 0.01;
    // playerEl.style.height = '70vh';

    const mediaPlayerEl = await waitFor(mediaPlayerElQuery);
    const storyboardParent = generateElements(
      `<div></div>`,
      mediaPlayerEl.parentElement,
    );

    const videoId = location.pathname.split('/').pop();
    const storyboardHost = await getStoryboardHost();
    const storyboardUrl = `https://${storyboardHost}/${videoId}0000.jpg`;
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

async function getStoryboardHost() {
  const previewEl = document.querySelector(`.jw-preview.jw-reset`);
  const previewImgUrl =
    previewEl.style.backgroundImage.match(/['"](.*)['"]/)[1];
  const urlObj = new URL(previewImgUrl);
  return urlObj.hostname;
  const storyboardUrl = previewImgUrl
    .replace(/\/thumbs\//, '/storyboards/')
    .replace(/\/thumbs\//, '/storyboards/');
  return storyboardUrl;
  console.log('before');
  let thumbEl;
  try {
    thumbEl = await waitFor('.jw-time-thumb[style*="background-image"]');
  } catch (error) {
    console.log(error.message);
  }
  console.log('after', thumbEl);
  const storybo_ardUrl = thumbEl.style.backgroundImage.match(/['"](.*)['"]/)[1];
}
