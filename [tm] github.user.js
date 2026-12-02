(function () {
  'use strict';

  //* code section toggle
  waitForEach(
    ':not([class^="contentWrapper__"]) > div > [data-hpc=true]:not([class])',
    codeSectionEl => {
      codeSectionEl.style.display = 'none';
      const toggleBtnEl = generateElements(`<button>toggle</button>`);
      codeSectionEl.before(toggleBtnEl);
      toggleBtnEl.addEventListener('click', () => {
        toggle(codeSectionEl);
      });
    },
  );
})();
