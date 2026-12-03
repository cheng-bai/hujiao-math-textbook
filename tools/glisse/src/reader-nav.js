const section = document.getElementById('reader-section-nav');
const search = document.getElementById('toc-search');
const filter = document.getElementById('toc-filter');
const volumeMode = document.getElementById('reader-mode-volume');

if (section && search && filter && volumeMode) {
  const groups = [...section.querySelectorAll('.reader-toc-group')].map(group => {
    const summary = group.querySelector('summary');
    const heading = summary.querySelector('a');
    const panel = group.querySelector('.reader-toc-children');
    const entry = { group, heading, panel, manualOpen: group.open };
    summary.addEventListener('click', event => {
      if (!event.target.closest('a')) entry.manualOpen = !group.open;
    });
    return entry;
  });

  function syncGroups() {
    const filtering = Boolean(search.value.trim()) || filter.value !== 'all';
    for (const { group, heading, panel, manualOpen } of groups) {
      const matches = [...panel.children].some(item => !item.hidden);
      group.hidden = heading.hidden && !matches;
      group.open = filtering ? matches : manualOpen;
    }
  }

  function expandAnchor() {
    if (!location.hash) return;
    const link = [...section.querySelectorAll('.toc-link')].find(item => item.hash === location.hash);
    if (!link) return;
    const entry = groups.find(({ panel }) => panel.contains(link));
    if (entry) {
      entry.manualOpen = true;
      entry.group.open = true;
    }
    const review = link.closest('.review-toc-children');
    if (review?.hidden) review.closest('.review-toc-group').querySelector('.review-toc-toggle').click();
  }

  search.addEventListener('input', syncGroups);
  filter.addEventListener('change', syncGroups);
  addEventListener('book-layout-updated', syncGroups);
  addEventListener('hashchange', expandAnchor);
  document.getElementById('toc-toggle')?.addEventListener('click', () => {
    if (volumeMode.checked && document.body.classList.contains('toc-open')) volumeMode.focus();
  });
  syncGroups();
  expandAnchor();
}
