document.addEventListener('DOMContentLoaded', () => {
  const sidebar = document.getElementById('page-sidebar');
  const section = sidebar?.querySelector('.page-toc');
  const volume = document.getElementById('reader-volume-nav');
  const tools = sidebar?.querySelector('.toc-tools');
  const search = document.getElementById('toc-search');
  const filter = document.getElementById('toc-filter');
  if (!section || !volume || !tools || !search || !filter) return;
  if (getComputedStyle(sidebar).getPropertyValue('--reader-nav-ready').trim() !== 'yes') return;

  section.id = 'reader-section-nav';
  tools.id = 'reader-section-tools';
  tools.querySelector('label[for="toc-search"]')?.replaceChildren('查找本节内容');
  const modes = document.createElement('div');
  modes.className = 'reader-nav-modes';
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', '目录范围');

  function modeButton(label, controls) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-controls', controls);
    modes.append(button);
    return button;
  }

  const sectionButton = modeButton('本节目录', `${section.id} ${tools.id}`);
  const volumeButton = modeButton('本册章节', volume.id);
  function showVolume(show) {
    section.hidden = tools.hidden = show;
    volume.hidden = !show;
    sectionButton.setAttribute('aria-pressed', String(!show));
    volumeButton.setAttribute('aria-pressed', String(show));
  }
  sectionButton.addEventListener('click', () => showVolume(false));
  volumeButton.addEventListener('click', () => showVolume(true));
  document.getElementById('toc-toggle')?.addEventListener('click', () => {
    if (section.hidden && document.body.classList.contains('toc-open')) volumeButton.focus();
  });
  tools.before(modes);
  showVolume(false);

  function setExpanded(button, panel, expanded) {
    button.setAttribute('aria-expanded', String(expanded));
    panel.hidden = !expanded;
  }

  volume.querySelectorAll('.reader-chapter-toggle').forEach(button => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => setExpanded(button, panel, panel.hidden));
  });

  const groups = [];
  let heading;
  let children = [];
  function finishGroup() {
    if (!heading || !children.length) return;
    const group = document.createElement('div');
    const row = document.createElement('div');
    const panel = document.createElement('div');
    const button = document.createElement('button');
    const context = document.createElement('span');
    group.className = 'reader-toc-group';
    row.className = 'reader-toc-row';
    panel.className = 'reader-toc-children';
    panel.id = `reader-toc-children-${groups.length + 1}`;
    button.className = 'reader-toc-toggle';
    button.type = 'button';
    context.className = 'reader-toc-context';
    context.textContent = heading.textContent.trim();
    button.setAttribute('aria-label', `${context.textContent}的子目录`);
    button.setAttribute('aria-controls', panel.id);
    const entry = { group, heading, panel, button, manualOpen: false };
    setExpanded(button, panel, false);
    button.addEventListener('click', () => {
      entry.manualOpen = panel.hidden;
      setExpanded(button, panel, entry.manualOpen);
    });
    heading.before(group);
    row.append(heading, context, button);
    panel.append(...children);
    group.append(row, panel);
    groups.push(entry);
  }
  for (const item of [...section.children]) {
    if (item.matches('.toc-heading, .toc-section, .toc-search-results')) {
      finishGroup();
      heading = item.matches('.toc-heading') ? item : null;
      children = [];
    } else if (heading) {
      children.push(item);
    }
  }
  finishGroup();

  function syncGroups() {
    const filtering = Boolean(search.value.trim()) || filter.value !== 'all';
    groups.forEach(({ group, heading, panel, button, manualOpen }) => {
      const matches = [...panel.children].some(item => !item.hidden);
      group.hidden = heading.hidden && !matches;
      setExpanded(button, panel, filtering ? matches : manualOpen);
    });
  }
  search.addEventListener('input', syncGroups);
  filter.addEventListener('change', syncGroups);
  addEventListener('book-layout-updated', syncGroups);

  function expandAnchor() {
    if (!location.hash) return;
    const link = [...section.querySelectorAll('.toc-link')].find(item => item.hash === location.hash);
    if (!link) return;
    const group = groups.find(entry => entry.group.contains(link));
    if (group) {
      group.manualOpen = true;
      setExpanded(group.button, group.panel, true);
    }
    const review = link.closest('.review-toc-children');
    if (review?.hidden) review.closest('.review-toc-group').querySelector('.review-toc-toggle').click();
  }
  syncGroups();
  expandAnchor();
  addEventListener('hashchange', expandAnchor);
});
