'use strict';
const imgEl = await waitFor('.vjs-thumb img');
const src = imgEl.src;
const video = await waitFor('video');
const duration = video.duration;
const parent = document.querySelector(`.chw-full`);
storyboardV2({
  parent,
  video,
  imageUrls: [src],
  duration,
  // interval: 25,
  totalSlots: 65,
  columns: 1,
  controls: { enabled: true },
});
