import argparse
from hashlib import sha256
import json
from pathlib import Path
from shutil import copyfile
from subprocess import run
from tempfile import TemporaryDirectory

from catalog import BOOK_IDS, main_content, read_portal, read_volume
from reader_nav import decorate_reader, read_catalog

HERE = Path(__file__).resolve().parent
CATALOG = Path("outputs", "五册教材教参整合")


def digest(content):
    return sha256(content).hexdigest()


def asset_tags(assets, entry, script_name, prefix=""):
    style = f"{entry}.css"
    script = f"{script_name}.js"
    css_version = digest((assets / style).read_bytes())[:12]
    js_version = digest((assets / script).read_bytes())[:12]
    return (
        f'<link rel="stylesheet" media="screen" href="{prefix}_glisse/{style}?v={css_version}">'
        f'<script defer src="{prefix}_glisse/{script}?v={js_version}"></script>'
    ).encode()


def decorate_index(original, tags, source, rendered, entry, data):
    if original.count(b"</head>") != 1 or b"_glisse/" in original:
        raise ValueError("目录页必须是尚未增强的正式产物")
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    main = (f'<main id="glisse-{entry}" class="glisse-{entry}" data-glisse-catalog="{entry}">{rendered}</main>'
            f'<script type="application/json" id="glisse-catalog-data">{payload}</script>').encode()
    print_main = source[0].replace(b"<main", b'<main class="glisse-print-catalog"', 1)
    print_styles = (b'<style>.glisse-print-catalog{display:none}'
                    b'@media print{main[data-glisse-catalog]{display:none}.glisse-print-catalog{display:block}}</style>')
    html = original[:source.start()] + main + print_main + original[source.end():]
    return html.replace(b"</head>", tags + print_styles + b"</head>", 1)


def build(site, book_ids=BOOK_IDS):
    if (site / "scripts").exists() or not (site / "index.html").is_file():
        raise ValueError("请指定独立的静态部署暂存目录，不要修改仓库原件")
    catalog = site / CATALOG
    indexes = []
    readers = {}
    for book in (None, *book_ids):
        folder = catalog / book if book else catalog
        index = folder / "index.html"
        original = index.read_bytes()
        source, main = main_content(original)
        entry = "volume" if book else "portal"
        data = read_volume(main) if book else read_portal(main)
        indexes.append((index, original, source, entry, data))
        if book:
            chapters, pages = read_catalog(book, data)
            actual = {page.relative_to(folder) for edition in ("teacher", "student")
                      for page in folder.glob(f"*/{edition}.html")}
            if pages != actual:
                raise ValueError(f"{book} 目录与阅读页不一致：{sorted(pages ^ actual)}")
            readers.update({folder / path: (chapters, path) for path in pages})

    reports = {}
    for page in sorted(readers):
        page_hash = digest(page.read_bytes())
        for name in ("build.json", "metadata.json"):
            report = page.with_name(name)
            if report not in reports:
                reports[report] = json.loads(report.read_text(encoding="utf-8"))
            if reports[report]["artifact_hashes"][page.name] != page_hash:
                raise ValueError(f"阅读页散列不符合正式构建记录：{page.relative_to(catalog)}")

    with TemporaryDirectory(prefix="hujiao-glisse-") as temporary:
        assets = Path(temporary)
        run(["node", str(HERE / "bundle.mjs"), str(assets)], check=True)
        for name in ("reader-nav.css", "reader-nav.js"):
            copyfile(HERE / "src" / name, assets / name)
        renderer = run(["node", str(assets / "render.cjs")], check=True, stdout=-1, encoding="utf-8",
                       input=json.dumps([{"entry": entry, "data": data}
                                         for _, _, _, entry, data in indexes], ensure_ascii=False))
        rendered_pages = json.loads(renderer.stdout)

        pending = {}
        for (index, original, source, entry, data), rendered in zip(indexes, rendered_pages, strict=True):
            tags = asset_tags(assets, entry, "catalog", "../" if entry == "volume" else "")
            pending[index] = decorate_index(original, tags, source, rendered, entry, data)

        tags = asset_tags(assets, "reader-nav", "reader-nav", "../../")
        for page, (chapters, relative) in sorted(readers.items()):
            revised = decorate_reader(page.read_bytes(), chapters, relative, tags)
            pending[page] = revised
            for name in ("build.json", "metadata.json"):
                reports[page.with_name(name)]["artifact_hashes"][page.name] = digest(revised)

        destination = catalog / "_glisse"
        destination.mkdir()
        for name in ("portal.css", "volume.css", "catalog.js", "reader-nav.css", "reader-nav.js",
                     "THIRD-PARTY-LICENSES.txt"):
            copyfile(assets / name, destination / name)

        for target, content in pending.items():
            target.write_bytes(content)
        for report, data in reports.items():
            report.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已预渲染总目录、{len(book_ids)} 个分册目录，增强 {len(readers)} 个阅读页")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="为静态部署副本应用 Glisse 导航")
    parser.add_argument("site_root", type=Path)
    build(parser.parse_args().site_root.resolve())
