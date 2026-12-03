import re
import unicodedata

from bs4 import BeautifulSoup

LINK_ATTRIBUTES = ("href", "rel", "target", "title", "download")
BOOK_IDS = ("bx1", "bx2", "bx3", "x1", "x2")


def text(element):
    return element.get_text().strip() if element else ""


def own_text(element):
    return "".join(element.find_all(string=True, recursive=False)).strip()


def attributes(element):
    return {name: " ".join(value) if isinstance(value, list) else value
            for name, value in element.attrs.items() if name in LINK_ATTRIBUTES}


def portal_link(element, label=None):
    if element is None:
        return None
    return {**attributes(element), "label": own_text(element) if label is None else label,
            "note": text(element.select_one(":scope > small"))}


def main_content(original):
    source = re.search(rb"<main(?:\s[^>]*)?>.*?</main>", original, flags=re.S)
    if not source:
        raise ValueError("目录页缺少正式 main 内容")
    return source, BeautifulSoup(source[0].decode(), "html.parser").main


def read_portal(main):
    books = []
    for book in main.select(".book-list > details.book"):
        name = book.select_one(".book-name")
        books.append({
            "number": text(book.select_one(".book-number")),
            "name": own_text(name), "meta": text(name.select_one("small")),
            "link": portal_link(book.select_one(".book-actions a")),
            "chapters": [{
                "title": text(chapter.select_one("h3")),
                "entries": [{"label": text(entry), "link": portal_link(entry.select_one("a")),
                             "optional": bool(entry.select_one(".pilot-link"))}
                            for entry in chapter.select("ul > li")],
            } for chapter in book.select(".chapters > .chapter")],
        })
    if len(books) != len(BOOK_IDS) or any(not book["link"] or not book["chapters"] for book in books):
        raise ValueError("五册总目录缺少分册入口或章节")
    resources = [{**portal_link(link, text(link.select_one("strong"))),
                  "detail": text(link.select_one("small"))} for link in main.select(".tools a[href]")]
    notes = []
    for group in main.select(".foot > div"):
        paragraphs = []
        for paragraph in group.select("p"):
            time = paragraph.select_one("time")
            paragraphs.append({"label": own_text(paragraph), "time": text(time)} if time
                              else {"label": text(paragraph)})
        notes.append({"title": text(group.select_one("strong")), "paragraphs": paragraphs,
                      "links": [portal_link(link, text(link)) for link in group.select("a[href]")]})
    entries = [{**entry, "book": book["name"], "chapter": chapter["title"]}
               for book in books for chapter in book["chapters"] for entry in chapter["entries"]]
    return {"books": books, "resources": resources, "notes": notes,
            "chapterCount": sum(len(book["chapters"]) for book in books),
            "nodeCount": sum(not entry["optional"] for entry in entries)}


def read_volume(main):
    name = text(main.h1)
    chapters = []
    for section in main.find_all("section", recursive=False):
        heading = text(section.h2)
        match = re.fullmatch(r"第(\d+)章\s*(.+)", heading)
        if not match:
            raise ValueError(f"不符合正式章名格式：{name} / {heading}")
        number, title = match.groups()
        entries = []
        for row in section.select(":scope > .row"):
            links = [{"label": text(link), "attributes": attributes(link)} for link in row.select("a[href]")]
            key = links[0]["attributes"]["href"] if links else ""
            index = re.search(r"(?:^|/)[a-z]+\d+-(\d+)-(\d+)/", key)
            section_number = ".".join(index.groups()) if index else ""
            label = text(row.select_one(".title"))
            entries.append({"key": key, "label": label, "links": links, "sectionNumber": section_number,
                            "status": text(row.select_one(".status")), "review": text(row.select_one("small")),
                            "searchKey": unicodedata.normalize("NFKC", f"{heading} {section_number} {label}").lower()})
        if not entries:
            raise ValueError(f"目录没有章节条目：{name} / {heading}")
        chapters.append({"number": number, "title": title, "id": f"volume-chapter-{number}", "entries": entries})
    links = [{"label": text(link), "attributes": attributes(link)} for link in main.select(":scope > p a[href]")]
    entries = [entry for chapter in chapters for entry in chapter["entries"]]
    if (not name or not links or not entries or any(not entry["key"] or not entry["label"] for entry in entries)
            or len({entry["key"] for entry in entries}) != len(entries)
            or len(main.select("a[href]")) != len(links) + sum(len(entry["links"]) for entry in entries)):
        raise ValueError(f"分册目录信息不完整：{name}")
    reviews = {(entry["status"], entry["review"]) for entry in entries}
    common = " · ".join(filter(None, next(iter(reviews)))) if len(reviews) == 1 else ""
    return {"name": name, "chapters": chapters, "links": links, "count": len(entries),
            "commonReview": common, "metrics": text(main.select_one(".metrics")),
            "notice": text(main.select_one(".notice"))}
