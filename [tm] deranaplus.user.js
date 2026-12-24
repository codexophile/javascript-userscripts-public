'use strict';

window.addEventListener('urlchange', event => {
  main(event);
});
main();

makeMarkable({
  mainSelector: '[class^="jsx-"].relative',
  dynamic: true,
  normalizeId: id => {
    const url = 'https://' + location.hostname + id;
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;
    const slug = pathname.split('/').pop();
    return slug;
  },
});

async function main(event) {
  const nextData = await getNextData();
  console.log(nextData);
  if (location.pathname.split('/').includes('watch')) {
    //  if (event) window.location.reload();
    renderStoryboard(nextData);

    if (!nextData) return;
    handleYtdlpButton(nextData);
  }
}

async function handleYtdlpButton(nextData) {
  const ytdlpBtnEl = await waitFor('#yt-dlp-Btn');
  const title = `deranaplus - ${nextData.title.titleEn} - ${nextData.seasonNo ? `S${nextData.seasonNo}` : ''}${nextData.episodeNo ? `E${nextData.episodeNo}` : ''}`;
  ytdlpBtnEl.addEventListener('click', () => {
    ytdlpBtnEl.url = nextData.hlsUrl || nextData.videoUrl || location.href;
    ytdlpBtnEl.title = title || document.title;
  });
}

async function getNextData() {
  const slug = location.pathname.split('/').pop();
  let nextData = await fetch(
    `https://deranaplus.lk/api/content-details/by-slug/${slug}?mr=R`,
  );
  nextData = await nextData.json();
  return nextData;
}

async function renderStoryboard(nextData) {
  const video = await waitFor('video');
  const parent = await waitFor(`.h-screen`);
  const vttEl = document.querySelector('track[label="vtt"]');

  const vttUrl = nextData?.vttUrl || vttEl?.src;
  if (vttUrl) {
    let webvtt = await fetch(vttUrl);
    webvtt = await webvtt.text();
    storyboardV2({
      parent,
      video,
      webvtt,
      controls: { enabled: true },
      urlTracking: false,
    });
    return;
  }
  console.log('No vtt file found');
  //   const thumbEl = document.querySelector('[style*="/sprites/"]');
  //   const posterEl = document.querySelector(`img[alt="poster"]`);
  //   console.log(thumbEl, posterEl);
  // https://d126jq6a1mo2v5.cloudfront.net/assets/posters/3420/source.webp
  // https://d126jq6a1mo2v5.cloudfront.net/rs/videos/590/sprites/image_00259.jpg
}
