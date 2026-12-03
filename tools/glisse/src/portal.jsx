import React, { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Glass, SearchField } from "glisse";

const text = (element) => element?.textContent.trim() ?? "";
const ownText = (element) => Array.from(element?.childNodes ?? [])
  .filter((node) => node.nodeType === Node.TEXT_NODE)
  .map((node) => node.textContent).join("").trim();

function readLink(element, label = ownText(element)) {
  if (!element) return null;
  return {
    href: element.getAttribute("href"),
    title: element.getAttribute("title") ?? undefined,
    target: element.getAttribute("target") ?? undefined,
    rel: element.getAttribute("rel") ?? undefined,
    download: element.getAttribute("download") ?? undefined,
    label,
    note: text(element.querySelector(":scope > small")),
  };
}

function readCatalog(original) {
  const books = [...original.querySelectorAll(".book-list > details.book")].map((book) => {
    const name = book.querySelector(".book-name");
    return {
      number: text(book.querySelector(".book-number")),
      name: ownText(name),
      meta: text(name?.querySelector("small")),
      link: readLink(book.querySelector(".book-actions a")),
      chapters: [...book.querySelectorAll(".chapters > .chapter")].map((chapter) => ({
        title: text(chapter.querySelector("h3")),
        entries: [...chapter.querySelectorAll("ul > li")].map((entry) => ({
          label: text(entry),
          link: readLink(entry.querySelector("a")),
          optional: Boolean(entry.querySelector(".pilot-link")),
        })),
      })),
    };
  });
  const resources = [...original.querySelectorAll(".tools a[href]")].map((link) => ({
    ...readLink(link, text(link.querySelector("strong"))),
    detail: text(link.querySelector("small")),
  }));
  const notes = [...original.querySelectorAll(".foot > div")].map((group) => ({
    title: text(group.querySelector("strong")),
    paragraphs: [...group.querySelectorAll("p")].map((paragraph) => {
      const time = paragraph.querySelector("time");
      return time ? { label: ownText(paragraph), time: text(time) } : { label: text(paragraph) };
    }),
    links: [...group.querySelectorAll("a[href]")].map((link) => readLink(link, text(link))),
  }));
  const entries = books.flatMap((book) => book.chapters.flatMap((chapter) =>
    chapter.entries.map((entry) => ({ ...entry, book: book.name, chapter: chapter.title }))));
  return {
    books,
    resources,
    notes,
    entries,
    chapterCount: books.reduce((total, book) => total + book.chapters.length, 0),
    nodeCount: entries.filter((entry) => !entry.optional).length,
    featured: entries.find((entry) => /(?:^|\/)x2-7-2\/teacher\.html$/.test(entry.link?.href ?? "")),
  };
}

function Arrow({ diagonal = false }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
      <path d={diagonal ? "M4 12 12 4M6 4h6v6" : "M3.25 8h9.5M9 4.25 12.75 8 9 11.75"} />
    </svg>
  );
}

function CatalogLink({ link, children, ...properties }) {
  const { href, target, rel, title, download, label } = link;
  return <a {...properties} {...{ href, target, rel, title, download }}>{children ?? label}</a>;
}

const curves = Array.from({ length: 20 }, (_, index) => {
  const depth = index / 19;
  const points = Array.from({ length: 81 }, (_, point) => {
    const progress = point / 80;
    const horizontal = -24 + progress * 625;
    const vertical = 203 - progress * 72
      - (56 + 48 * depth) * Math.sin(progress * 6.45 - 0.9 + depth * 1.9)
      + (depth - 0.5) * (83 + 50 * Math.cos(progress * 4.4));
    return `${horizontal.toFixed(1)},${vertical.toFixed(1)}`;
  });
  return `M${points.join(" L")}`;
});

function LibraryIllustration() {
  return (
    <svg className="portal-plate" aria-hidden="true" focusable="false" viewBox="0 0 550 322" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="portal-plate-grid" width="27" height="27" patternUnits="userSpaceOnUse">
          <path d="M27 0H0v27" fill="none" stroke="#d7ebdc" strokeOpacity=".18" />
        </pattern>
        <linearGradient id="portal-plate-bg" x2="100%" y2="100%">
          <stop stopColor="#103c34" />
          <stop offset=".57" stopColor="#184f42" />
          <stop offset="1" stopColor="#286759" />
        </linearGradient>
        <radialGradient id="portal-plate-halo" cx=".78" cy=".26" r=".65">
          <stop stopColor="#a1c8a4" stopOpacity=".28" />
          <stop offset="1" stopColor="#a1c8a4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="portal-plate-thread" x2="100%" y2="65%">
          <stop stopColor="#76b7a0" stopOpacity=".36" />
          <stop offset=".5" stopColor="#bde4c6" stopOpacity=".84" />
          <stop offset="1" stopColor="#f5e4b7" stopOpacity=".7" />
        </linearGradient>
      </defs>
      <rect width="550" height="322" fill="url(#portal-plate-bg)" />
      <rect width="550" height="322" fill="url(#portal-plate-halo)" />
      <rect x="27" y="26" width="496" height="270" fill="url(#portal-plate-grid)" stroke="#d7ebdc" strokeOpacity=".22" />
      <path d="M27 162h496M275 26v270" fill="none" stroke="#d7ebdc" strokeOpacity=".30" strokeDasharray="3 6" />
      <g fill="none" stroke="url(#portal-plate-thread)">
        {curves.map((curve, index) => <path key={index} d={curve} strokeWidth={index % 6 === 0 ? 1.35 : 0.75} />)}
      </g>
      <g fill="none" stroke="#f2d6a3" strokeOpacity=".76">
        <path d="M128 114v49h-42m256-8v69h35M443 99h37v-37" strokeDasharray="2 5" />
        <circle cx="128" cy="114" r="7" />
        <circle cx="342" cy="155" r="10" />
        <circle cx="443" cy="99" r="6" />
      </g>
      <g fill="#f2d6a3">
        <circle cx="128" cy="114" r="2.4" />
        <circle cx="342" cy="155" r="3" />
        <circle cx="443" cy="99" r="2.4" />
      </g>
      <g fill="none" stroke="#d7ebdc" strokeOpacity=".62">
        <path d="M37 37h13m-13 0v13m476-13h-13m13 0v13m-476 235h13m-13 0v-13m476 13h-13m13 0v-13" />
        <path d="M75 270h46m-46-4v8m11-6v4m12-6v8m11-6v4m12-6v8" />
      </g>
    </svg>
  );
}

function Masthead() {
  return (
    <header className="portal-masthead">
      <div className="portal-masthead-ink" aria-hidden="true" data-glisse-backdrop="" />
      <div className="portal-brand">
        <span className="portal-brand-mark" aria-hidden="true">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 6.3c-2.5-2-5.2-2.4-8.6-1.7v13c3.3-.7 6.2-.3 8.6 1.7m0-13c2.5-2 5.2-2.4 8.6-1.7v13c-3.3-.7-6.2-.3-8.6 1.7m0-13v13" />
          </svg>
        </span>
        <div><strong>沪教数学</strong><span>教材与教参</span></div>
      </div>
      <Glass className="portal-navigation-glass" variant="regular">
        <nav className="portal-navigation" aria-label="目录页导航">
          <a href="#glisse-catalog">五册目录</a>
          <a href="#glisse-resources">专题资源</a>
        </nav>
      </Glass>
    </header>
  );
}

function FeaturedLesson({ entry }) {
  if (!entry) return null;
  const { link, book } = entry;
  const name = link.label.replace(/^7\.2\s*/, "");
  const anchor = "#x2-7-2-definition-3-1";
  return (
    <aside className="portal-feature" aria-label="7.2 章节直达">
      <span className="portal-feature-number" aria-hidden="true">7.2</span>
      <div className="portal-feature-body">
        <p>章节直达 <span>·</span> {book}</p>
        <h2>{name}</h2>
      </div>
      <div className="portal-feature-links">
        <a className="portal-feature-teacher" href={`${link.href}${anchor}`}>教师版 <Arrow /></a>
        <a href={`${link.href.replace(/teacher\.html$/, "student.html")}${anchor}`}>学生版 <Arrow /></a>
      </div>
    </aside>
  );
}

function BookPanel({ book, selected }) {
  return (
    <section className="portal-book-panel" role="tabpanel" id={`portal-book-${book.number}`} aria-labelledby={`portal-tab-${book.number}`} hidden={!selected} tabIndex={0}>
      <div className="portal-book-heading">
        <div><h3>{book.name}</h3><p>节名打开教师版，学生版与离线包见整册目录。</p></div>
        {book.link && <CatalogLink link={book.link} className="portal-book-route">打开整册目录 <Arrow diagonal /></CatalogLink>}
      </div>
      <div className="portal-chapters">
        {book.chapters.map((chapter) => {
          const [, number, title] = chapter.title.match(/^(第\d+章)\s*(.*)$/) ?? [];
          return (
            <section className="portal-chapter" key={chapter.title}>
              <h4>{number && <span>{number}</span>}{title ?? chapter.title}</h4>
              <ul>
                {chapter.entries.map((entry) => (
                  <li key={entry.link?.href ?? entry.label}>
                    {entry.link ? (
                      <CatalogLink link={entry.link} className="portal-section-link">
                        <span>{entry.link.label}{entry.link.note && <small>{entry.link.note}</small>}</span><Arrow diagonal />
                      </CatalogLink>
                    ) : <span className="portal-section-unavailable">{entry.label}</span>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

const normalize = (value) => value.normalize("NFKC").toLowerCase();

function LibraryCatalog({ books, entries }) {
  const [selected, setSelected] = useState(0);
  const [query, setQuery] = useState("");
  const tabList = useRef(null);
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  const matches = searching ? entries.filter((entry) => {
    if (!entry.link) return false;
    const key = normalize(`${entry.book} ${entry.chapter} ${entry.link.label} ${entry.link.note}`);
    return terms.every((term) => key.includes(term));
  }) : [];

  function switchTab(event) {
    let next;
    if (event.key === "ArrowRight") next = (selected + 1) % books.length;
    else if (event.key === "ArrowLeft") next = (selected + books.length - 1) % books.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = books.length - 1;
    else return;
    event.preventDefault();
    setSelected(next);
    tabList.current.querySelectorAll('[role="tab"]')[next]?.focus();
  }

  function openResult(event) {
    event.preventDefault();
    if (matches.length === 1) window.location.assign(matches[0].link.href);
  }

  return (
    <section className="portal-catalog" id="glisse-catalog" aria-labelledby="portal-catalog-title">
      <div className="portal-section-heading">
        <div><p className="portal-kicker">必修三册 · 选择性必修两册</p><h2 id="portal-catalog-title">五册目录</h2></div>
        <form className="portal-search" role="search" aria-label="五册目录" onSubmit={openResult}>
          <div className="portal-search-ink" aria-hidden="true" data-glisse-backdrop="" />
          <SearchField size="lg" id="portal-search-input" value={query} onValueChange={setQuery} aria-label="按册、章或节名查找目录" aria-controls="portal-search-results" placeholder="找册、章或节名，如 7.2" autoComplete="off" />
        </form>
      </div>
      <div className="portal-search-results" id="portal-search-results" hidden={!searching}>
        <p className="portal-search-count" role="status">
          {matches.length ? `找到 ${matches.length} 个目录入口 · ${matches.length === 1 ? "回车打开" : "用 Tab 键移到结果后回车"}` : "没有匹配的目录入口。试试节号，或缩短关键词。"}
        </p>
        {matches.length > 0 && <ul>
          {matches.map(({ book, chapter, link }) => (
            <li key={link.href}>
              <CatalogLink link={link} className="portal-result-link">
                <span><strong>{link.label}{link.note}</strong><small>{book} · {chapter}</small></span><Arrow diagonal />
              </CatalogLink>
            </li>
          ))}
        </ul>}
      </div>
      <div hidden={searching}>
        <div className="portal-shelf" role="tablist" aria-label="切换册次" ref={tabList} onKeyDown={switchTab}>
          {books.map((book, index) => (
            <button type="button" role="tab" key={book.number} id={`portal-tab-${book.number}`} aria-controls={`portal-book-${book.number}`} aria-selected={index === selected} tabIndex={index === selected ? 0 : -1} onClick={() => setSelected(index)}>
              <span className="portal-shelf-number" aria-hidden="true">{book.number}</span>
              <strong>{book.name}</strong>
              <small>{book.meta}</small>
            </button>
          ))}
        </div>
        {books.map((book, index) => <BookPanel key={book.number} book={book} selected={index === selected} />)}
      </div>
    </section>
  );
}

function ResourceShelf({ resources, notes }) {
  return (
    <>
      <section className="portal-resources" id="glisse-resources" aria-labelledby="portal-resources-title">
        <div className="portal-section-heading"><h2 id="portal-resources-title">专题资源</h2></div>
        <ul>
          {resources.map((resource) => (
            <li key={resource.href}>
              <CatalogLink link={resource}>
                <span><strong>{resource.label}</strong><small>{resource.detail}</small></span><Arrow diagonal />
              </CatalogLink>
            </li>
          ))}
        </ul>
      </section>
      <footer className="portal-footnotes">
        {notes.map((group) => (
          <section key={group.title}>
            <h2>{group.title}</h2>
            {group.paragraphs.map(({ label, time }) => <p key={label}>{label}{time && <> <time dateTime={time}>{time}</time></>}</p>)}
            {group.links.length > 0 && <div className="portal-footlinks">{group.links.map((link) => <CatalogLink key={link.href} link={link} />)}</div>}
          </section>
        ))}
      </footer>
    </>
  );
}

function Portal({ catalog, ready }) {
  useLayoutEffect(ready, [ready]);
  return (
    <>
      <a className="portal-skip" href="#glisse-catalog">跳到五册目录</a>
      <Masthead />
      <section className="portal-hero" aria-labelledby="portal-title">
        <div className="portal-hero-copy">
          <p className="portal-kicker">沪教版 · 高中数学</p>
          <h1 id="portal-title">教材与教参，<br />一起读。</h1>
          <p className="portal-hero-description">沿着教材的章节脉络，找到原题、原图与教师视角。</p>
          <p className="portal-hero-count"><strong>{catalog.books.length}</strong> 册 <span>·</span> <strong>{catalog.chapterCount}</strong> 章 <span>·</span> <strong>{catalog.nodeCount}</strong> 个目录节点</p>
        </div>
        <LibraryIllustration />
      </section>
      <FeaturedLesson entry={catalog.featured} />
      <LibraryCatalog books={catalog.books} entries={catalog.entries} />
      <ResourceShelf resources={catalog.resources} notes={catalog.notes} />
    </>
  );
}

function mountPortal() {
  const original = document.querySelector("body > main");
  if (!original || document.getElementById("glisse-portal")) return;
  if (getComputedStyle(document.documentElement).getPropertyValue("--glisse-portal-css").trim() !== "ready") return;
  const catalog = readCatalog(original);
  if (!catalog.books.length || !catalog.entries.length) return;

  const container = document.createElement("main");
  container.id = "glisse-portal";
  container.className = "glisse-portal";
  container.dataset.theme = "light";
  container.tabIndex = -1;
  container.hidden = true;
  original.before(container);

  const ready = () => {
    const hadFocus = original.contains(document.activeElement);
    original.setAttribute("data-portal-fallback", "");
    const printStyle = document.createElement("style");
    printStyle.media = "print";
    printStyle.textContent = '#glisse-portal{display:none!important}html[data-access-state="granted"] main[data-portal-fallback]{display:block!important}';
    document.head.append(printStyle);
    original.hidden = true;
    container.hidden = false;
    if (hadFocus) container.focus({ preventScroll: true });
  };
  createRoot(container).render(<Portal catalog={catalog} ready={ready} />);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountPortal, { once: true });
} else {
  mountPortal();
}
