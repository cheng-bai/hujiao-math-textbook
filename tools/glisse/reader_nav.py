import re
from html import escape
from html.parser import HTMLParser
from pathlib import PurePosixPath

READER_PATH = re.compile(r"(bx1-(?:(\d+)-(\d+)|chapter-end-\d+))/(teacher|student)\.html")


class VolumeCatalog(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.chapters = []
        self.capture = None
        self.chapter = None
        self.entry = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if tag == "section":
            self.chapter = {"title": "", "entries": []}
            self.chapters.append(self.chapter)
        elif self.chapter is not None:
            if tag == "div" and "row" in classes:
                self.entry = {"title": "", "paths": {}}
                self.chapter["entries"].append(self.entry)
            elif tag == "h2":
                self.capture = (tag, self.chapter)
            elif self.entry is not None:
                if tag == "span" and "title" in classes:
                    self.capture = (tag, self.entry)
                elif tag == "a" and (match := READER_PATH.fullmatch(attrs.get("href", ""))):
                    self.entry["paths"][match[4]] = match[0]
                    self.entry["number"] = f"{match[2]}.{match[3]}" if match[2] else "章末"

    def handle_data(self, data):
        if self.capture:
            self.capture[1]["title"] += data

    def handle_endtag(self, tag):
        if self.capture and tag == self.capture[0]:
            self.capture[1]["title"] = self.capture[1]["title"].strip()
            self.capture = None
        if tag == "div":
            self.entry = None
        if tag == "section":
            self.chapter = self.entry = None


def read_catalog(volume):
    catalog = VolumeCatalog()
    catalog.feed((volume / "index.html").read_text(encoding="utf-8"))
    catalog.close()
    if not catalog.chapters or any(
        not chapter["title"] or not chapter["entries"] for chapter in catalog.chapters
    ):
        raise ValueError("必修第一册目录缺少章名或条目")
    pages = set()
    for chapter in catalog.chapters:
        for entry in chapter["entries"]:
            if not entry["title"] or set(entry["paths"]) != {"teacher", "student"}:
                raise ValueError(f"目录条目缺少标题或师生阅读链接：{entry}")
            paths = {PurePosixPath(path) for path in entry["paths"].values()}
            if len({path.parent for path in paths}) != 1 or pages.intersection(paths):
                raise ValueError(f"目录条目的师生链接不匹配或重复：{entry}")
            pages.update(paths)
    return catalog.chapters, pages


def render_chapters(chapters, current):
    mode = current.stem
    relative = current.as_posix()
    sections = []
    for index, chapter in enumerate(chapters, 1):
        links = []
        for entry in chapter["entries"]:
            path = entry["paths"][mode]
            selected = ' aria-current="page"' if path == relative else ""
            links.append(
                f'<a href="../{escape(path, quote=True)}"{selected}>'
                f'<span class="reader-chapter-number">{escape(entry["number"])}</span>'
                f'<span>{escape(entry["title"])}</span></a>'
            )
        current_chapter = any(entry["paths"][mode] == relative for entry in chapter["entries"])
        expanded, hidden = ("true", "") if current_chapter else ("false", " hidden")
        sections.append(
            f'<div class="reader-chapter"><button type="button" class="reader-chapter-toggle"'
            f' aria-expanded="{expanded}" aria-controls="reader-chapter-{index}">'
            f'{escape(chapter["title"])}</button><div class="reader-chapter-links"'
            f' id="reader-chapter-{index}"{hidden}>{"".join(links)}</div></div>'
        )
    return f'<nav id="reader-volume-nav" aria-label="本册章节" hidden>{"".join(sections)}</nav>'


def decorate_reader(original, chapters, current, assets):
    mode = current.stem
    section_id = current.parent.name
    marker = f'data-mode="{mode}" data-section-id="{section_id}"'.encode()
    sidebar_end = re.compile(rb'(<div class="sidebar-foot">)')
    foot = sidebar_end.search(original)
    if (marker not in original or original.count(b"</head>") != 1 or foot is None
            or b'id="reader-volume-nav"' in original):
        raise ValueError(f"不符合必修第一册阅读页契约：{current}")
    html = original[:foot.start()] + render_chapters(chapters, current).encode() + original[foot.start():]
    return html.replace(b"</head>", assets + b"</head>", 1)
