import re
from html import escape
from pathlib import PurePosixPath

from bs4 import BeautifulSoup, Tag

READER_PATH = re.compile(r"((?:bx[123]|x[12])-(?:(\d+)-(\d+)|chapter-end-\d+))/(teacher|student)\.html")
SIDEBAR = re.compile(rb'<aside\b[^>]*\bid="page-sidebar"[^>]*>.*?</aside>', re.S)
TOC_BOUNDARY = {"toc-heading", "toc-section", "toc-search-results"}
MODE_SWITCH = '''<div class="reader-nav-modes" role="group" aria-label="目录范围">
<input type="radio" name="reader-nav-mode" id="reader-mode-section" checked>
<label for="reader-mode-section">本节目录</label>
<input type="radio" name="reader-nav-mode" id="reader-mode-volume">
<label for="reader-mode-volume">本册章节</label></div>'''


def read_catalog(book, volume):
    chapters = []
    pages = set()
    for source in volume["chapters"]:
        chapter = {"title": f'第{source["number"]}章 {source["title"]}', "entries": []}
        chapters.append(chapter)
        for entry in source["entries"]:
            paths = {}
            for link in entry["links"]:
                match = READER_PATH.fullmatch(link["attributes"]["href"])
                if match:
                    if not match[1].startswith(f"{book}-") or match[4] in paths:
                        raise ValueError(f"目录条目的阅读链接跨册或重复：{entry}")
                    paths[match[4]] = match[0]
            chapter["entries"].append({"title": entry["label"], "paths": paths,
                                       "number": entry["sectionNumber"] or "章末"})
        for entry in chapter["entries"]:
            if not entry["title"] or set(entry["paths"]) != {"teacher", "student"}:
                raise ValueError(f"目录条目缺少标题或师生阅读链接：{entry}")
            paths = {PurePosixPath(path) for path in entry["paths"].values()}
            if len({path.parent for path in paths}) != 1 or pages.intersection(paths):
                raise ValueError(f"目录条目的师生链接不匹配或重复：{entry}")
            pages.update(paths)
    return chapters, pages


def render_chapters(chapters, current):
    mode = current.stem
    relative = current.as_posix()
    sections = []
    for chapter in chapters:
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
        opened = ' open' if current_chapter else ''
        sections.append(
            f'<details class="reader-chapter"{opened}><summary class="reader-chapter-toggle">'
            f'{escape(chapter["title"])}</summary><div class="reader-chapter-links">'
            f'{"".join(links)}</div></details>'
        )
    return f'<nav id="reader-volume-nav" aria-label="本册章节">{"".join(sections)}</nav>'


def group_toc(soup, toc):
    heading = None
    children = []

    def wrap_group():
        if heading is None or not children:
            return
        group = soup.new_tag("details", attrs={"class": "reader-toc-group"})
        row = soup.new_tag("summary", attrs={"class": "reader-toc-row",
                                            "aria-label": f"展开或收起：{heading.get_text(strip=True)}"})
        context = soup.new_tag("span", attrs={"class": "reader-toc-context"})
        context.string = heading.get_text(strip=True)
        panel = soup.new_tag("div", attrs={"class": "reader-toc-children"})
        heading.insert_before(group)
        row.append(heading)
        row.append(context)
        for item in children:
            panel.append(item)
        group.extend((row, panel))

    for item in list(toc.children):
        if not isinstance(item, Tag):
            continue
        classes = set(item.get("class", ()))
        if classes & TOC_BOUNDARY:
            wrap_group()
            heading = item if "toc-heading" in classes else None
            children = []
        elif heading is not None:
            children.append(item)
    wrap_group()


def decorate_reader(original, chapters, current, assets):
    mode = current.stem
    section_id = current.parent.name
    marker = f'data-mode="{mode}" data-section-id="{section_id}"'.encode()
    match = SIDEBAR.search(original)
    if (marker not in original or original.count(b"</head>") != 1 or match is None
            or b'id="reader-volume-nav"' in original):
        raise ValueError(f"不符合阅读页契约：{current}")
    soup = BeautifulSoup(match[0].decode(), "html.parser")
    sidebar = soup.aside
    toc = sidebar.select_one(".page-toc")
    tools = sidebar.select_one(".toc-tools")
    foot = sidebar.select_one(".sidebar-foot")
    if toc is None or tools is None or foot is None:
        raise ValueError(f"阅读页侧栏节点不齐：{current}")
    toc["id"] = "reader-section-nav"
    tools["id"] = "reader-section-tools"
    tools.select_one('label[for="toc-search"]').string = "查找本节内容"
    tools.insert_before(BeautifulSoup(MODE_SWITCH, "html.parser").div)
    foot.insert_before(BeautifulSoup(render_chapters(chapters, current), "html.parser").nav)
    group_toc(soup, toc)
    html = original[:match.start()] + str(sidebar).encode() + original[match.end():]
    return html.replace(b"</head>", assets + b"</head>", 1)
