'use strict';

waitForEach('#quick-search-bar .results', el => {
  el.style.setProperty('display', 'flex', 'important');
});

window.addEventListener('load', async () => {
  if (location.pathname === '/search') {
    await search();
  }
});

async function search() {
  const searchQuery = new URLSearchParams(location.search).get('q');
  if (!searchQuery) {
    return;
  }

  const $bar = $('#quick-search-bar');
  const $quickSearch = $('#quick-search');
  $bar.show();

  $quickSearch.search('set value', searchQuery);
  $quickSearch.search('query');
}

//? https://mdblist.com/ajax/quicksearch/?q=batman
