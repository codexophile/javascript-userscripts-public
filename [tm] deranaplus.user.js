'use strict';

window.addEventListener('onurlchange', () => {
  renderStoryboard();
});
renderStoryboard();

async function renderStoryboard() {
  if (!location.pathname.split('/').includes('watch')) return;
  const video = await waitFor('video');
  const vttEl = await waitFor('track[label="vtt"]');
  const parent = await waitFor(`.h-screen`);

  let webvtt = await fetch(vttEl.src);
  webvtt = await webvtt.text();
  console.log(parent);
  storyboardV2({
    parent,
    video,
    webvtt,
    controls: { enabled: true },
  });
}
