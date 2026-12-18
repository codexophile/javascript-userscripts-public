(function () {
  'use strict';
  if (window.top != window.self) return; //don't run on frames or iframes

  waitForEach('[data-is-streaming="false"]', el => {
    if (!document.hidden) return;
    GM_notification({
      title: 'DeepSeek',
      highlight: true,
      text: 'Ready',
      timeout: 1000,
    });
  });
})();
