(async function () {
  'use strict';

  if (
    !document.title.includes(
      'VOE | Content Delivery Network (CDN) & Video Cloud',
    )
  ) {
    return;
  }

  GM_addStyle(`
    * {
      pointer-events: auto !important;
    }
    `);

  disableConsoleClear();

  //* ads
  waitForEach('iframe', iframeEl => {
    console.log('test');
    iframeEl.remove();
  });

  //* body overflow
  document.body.querySelector('style').remove();
  document.body.style.overflow = 'scroll !important';

  //* overlay
  // (async function () {
  //   'use strict';
  //   const overlayEl = await waitFor('.navbar-brand');
  //   overlayEl.parentElement.parentElement.remove();
  // })();

  //* video title
  const newTitleEl = generateElements(`<div>${document.title}</div>`);
  document.body.prepend(newTitleEl);

  //* setting video height
  const videoContainerQuery =
    '[style="display: block;position:relative;width:100%;height:100%;max-height:100%;"]';
  const videoContainer = document.querySelector(videoContainerQuery);
  if (videoContainer) videoContainer.style.height = '75vh';

  //* fixing scroll
  document.body.style.overflow = 'scroll !important';

  //* auto play
  const posterEl = document.querySelector(`.plyr__poster`);
  posterEl?.click();
  posterEl?.click();
  posterEl?.click();

  //* storyboard
  let videoId;
  const paths = location.pathname.split('/');
  if (document.querySelector('input[name=fileCode]'))
    videoId = document.querySelector('input[name=fileCode]')?.value;
  else if (paths.includes('e')) videoId = paths[paths.indexOf('e') + 1];
  else videoId = paths[paths.length - 1];
  // else {
  //   videoId = document
  //     .querySelector('.jw-preview')
  //     .style.backgroundImage.match(/\/cache\/(.+?)_/)[1];
  // }

  // https://caseyseemavoid.com/cache/pd46jkmwxlrn_storyboard_L0.jpg

  const locationHost = location.host;
  const imageUrl = `https://${locationHost}/cache/${videoId}_storyboard_L0.jpg`;
  // const imageUrl = `https://i.voe.sx/cache/${videoId}_storyboard_L0.jpg`;
  // const imageUrl = `https://${locationHost}/cache/${videoId}?autoplay=1&autostart=1_storyboard_L0.jpg`;

  //https://caseyseemavoid.com/cache/pd46jkmwxlrn_storyboard_L0.jpg
  const vidOnPage = await waitFor('video');
  const sbParentEl = generateElements(
    `<div id=sbParent></div>`,
    document.querySelector(`.stream`) || document.body,
  );
  storyboardV2({
    parent: sbParentEl,
    video: vidOnPage,
    imageUrls: [imageUrl],
    columns: 10,
    rows: 10,
    totalSlots: 100,
    controls: { enabled: true },
  });
})();
