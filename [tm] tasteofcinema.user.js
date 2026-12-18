(function () {
  'use strict';
  if (window.top != window.self) return; //don't run on frames or iframes

  const headerEls = document.querySelectorAll(
    '.entry-content span[style*="font-size: 20px;"]',
  );
  headerEls.forEach(headerEl => {
    const headerText = headerEl.textContent.trim();
    const entryPattern = /^\d+\.\s+(?<title>.+?)(?:\s+\((?<year>\d{4})\))?\s*$/;
    const matches = headerText.match(entryPattern);
    if (!matches) return;
    const title = matches.groups.title || '';
    const year = matches.groups.year || '';
    const query = `${title} ${year}`.replaceAll(/\s+/g, '+');
    const imdbLinkEl = generateElements(`<a>Imdb</a>`, headerEl);
    imdbLinkEl.setAttribute(
      'href',
      `https://www.google.com/search?btnI=1&q=${query}+site:imdb.com/title`,
    );
    imdbLinkEl.setAttribute('target', '_blank');
    style(
      imdbLinkEl,
      `
      margin-left: 10px;
      color: #fff;
    `,
    );
  });
})();
