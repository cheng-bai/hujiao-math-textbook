import React, { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Glass, SearchField } from "glisse";

const normalize = (value) => value.normalize("NFKC").trim().toLowerCase();
const linkKinds = { "教师阅读": "teacher", "学生预览": "student", "学生包": "download" };
const icons = {
  back: "M13 8H3m4-4L3 8l4 4",
  arrow: "M3 8h10M9 4l4 4-4 4",
  download: "M8 2.75v7m-3-3 3 3 3-3M3 10v3.25h10V10",
};

function Icon({ name }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

function Chapter({ chapter, showReview }) {
  return (
    <section className="volume-chapter" id={chapter.id} tabIndex={-1} aria-labelledby={`${chapter.id}-title`}>
      <header className="volume-chapter-heading">
        <span className="volume-chapter-index" aria-hidden="true">{chapter.number.padStart(2, "0")}</span>
        <h3 id={`${chapter.id}-title`} aria-label={`第${chapter.number}章 ${chapter.title}`}>{chapter.title}</h3>
        <span className="volume-chapter-count">{chapter.entries.length} 项</span>
      </header>
      <ul className="volume-lessons">
        {chapter.entries.map((entry) => (
          <li className="volume-lesson" key={entry.key}>
            <span className="volume-lesson-index">{entry.sectionNumber || (entry.key.includes("chapter-end") ? "章末" : "")}</span>
            <div className="volume-lesson-title">
              <strong>{entry.label}</strong>
              {showReview && (entry.status || entry.review) && <small>{[entry.status, entry.review].filter(Boolean).join(" · ")}</small>}
            </div>
            <div className="volume-lesson-links">
              {entry.links.map(({ label, attributes }) => {
                const kind = linkKinds[label];
                const caption = kind === "download" ? "学生 ZIP" : label;
                return <a key={attributes.href} {...attributes} data-kind={kind} aria-label={`${entry.label} · ${caption}`}>
                  {kind === "download" && <Icon name="download" />}{caption}{kind === "teacher" && <Icon name="arrow" />}
                </a>;
              })}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Volume({ volume }) {
  const [query, setQuery] = useState("");
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  const chapters = searching ? volume.chapters.map((chapter) => ({
    ...chapter, entries: chapter.entries.filter((entry) => terms.every((term) => entry.searchKey.includes(term))),
  })).filter((chapter) => chapter.entries.length) : volume.chapters;
  const matches = chapters.reduce((sum, chapter) => sum + chapter.entries.length, 0);
  const [parent, ...resources] = volume.links;

  useEffect(() => {
    const revealChapter = () => {
      if (/^#volume-chapter-\d+$/.test(location.hash)) {
        document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
      }
    };
    window.addEventListener("site-access-granted", revealChapter);
    if (document.documentElement.dataset.accessState === "granted") revealChapter();
    return () => window.removeEventListener("site-access-granted", revealChapter);
  }, []);

  function jumpChapter(event) {
    if (searching && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      flushSync(() => setQuery(""));
    }
  }

  return (
    <>
      <a className="volume-skip" href="#volume-directory">跳到本册目录</a>
      <header className="volume-masthead">
        <a className="volume-back" {...parent.attributes}><Icon name="back" />{parent.label.replace(/^←\s*/, "")}</a>
        <nav className="volume-resources" aria-label="教材资源">
          {resources.map(({ label, attributes }) => <a key={attributes.href} {...attributes}>{label}</a>)}
        </nav>
      </header>
      <section className="volume-cover" aria-labelledby="volume-title">
        <div>
          <p className="volume-eyebrow">沪教版 · 高中数学</p>
          <h1 id="volume-title">{volume.name}</h1>
          <p className="volume-cover-meta">{volume.chapters.length} 章 <span>·</span> {volume.count} 个条目，含章末复习</p>
        </div>
        <div className="volume-cover-mark" aria-hidden="true" />
      </section>
      <p className="volume-reminder">发给学生时，请选各节的 <strong>学生 ZIP</strong>；教师页与整册目录仅供教师使用。</p>
      <div className="volume-layout">
        <aside className="volume-sidebar">
          <div className="volume-glass-backing" aria-hidden="true" data-glisse-backdrop="" />
          <Glass className="volume-sidebar-glass" variant="regular">
            <nav aria-label="本册章节直达">
              <p className="volume-nav-label">章节直达</p>
              {volume.chapters.map((chapter) => <a key={chapter.id} href={`#${chapter.id}`} onClick={jumpChapter}>
                <span aria-hidden="true">{chapter.number.padStart(2, "0")}</span>{chapter.title}
              </a>)}
            </nav>
          </Glass>
        </aside>
        <section className="volume-directory" id="volume-directory" aria-labelledby="volume-directory-title" tabIndex={-1}>
          <header className="volume-directory-heading">
            <h2 id="volume-directory-title">本册目录</h2>
            <SearchField aria-label="搜索本册目录" placeholder="搜索节名或节号（如 2.3）" value={query} onValueChange={setQuery} />
          </header>
          <p className="volume-search-status" role="status">{searching && `找到 ${matches} 项`}</p>
          {searching && !matches && <p className="volume-empty">没有符合条件的条目。试试更短的节名，或直接输入节号。</p>}
          {chapters.map((chapter) => <Chapter key={chapter.id} chapter={chapter} showReview={!volume.commonReview} />)}
          <details className="volume-review">
            <summary>构建与复核状态</summary>
            {volume.metrics && <p>{volume.metrics}</p>}
            {volume.commonReview && <p>全部 {volume.count} 项：{volume.commonReview}</p>}
            {volume.notice && <p>{volume.notice}</p>}
          </details>
        </section>
      </div>
    </>
  );
}
