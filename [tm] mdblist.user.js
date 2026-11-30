'use strict';

waitForEach('#quick-search-bar .results', el => {
  el.style.setProperty('display', 'flex', 'important');
});

if (location.pathname === '/search') {
  const searchQuery = new URLSearchParams(location.search).get('q');
  if (!searchQuery) {
    return;
  }
  const $bar = $('#quick-search-bar');
  const $quickSearch = $('#quick-search');
  // $bar.show();
  // $bar.find('input.prompt').focus().select();
  $quickSearch.search('set value', searchQuery);
  $quickSearch.search('query');
}

//? https://mdblist.com/ajax/quicksearch/?q=batman
