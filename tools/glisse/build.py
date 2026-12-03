import argparse
from hashlib import sha256
import json
from pathlib import Path
from shutil import copyfile
from subprocess import run
from tempfile import TemporaryDirectory

from reader_nav import decorate_reader, read_catalog

HERE = Path(__file__).resolve().parent
CATALOG = Path("outputs", "五册教材教参整合")


def digest(content):
    return sha256(content).hexdigest()


def asset_tags(assets, entry, prefix=""):
    style = f"{entry}.css"
    script = f"{entry}.js"
    css_version = digest((assets / style).read_bytes())[:12]
    js_version = digest((assets / script).read_bytes())[:12]
    return (
        f'<link rel="stylesheet" media="screen" href="{prefix}_glisse/{style}?v={css_version}">'
        f'<script defer src="{prefix}_glisse/{script}?v={js_version}"></script>'
    ).encode()


def decorate_index(original, tags):
    if original.count(b"</head>") != 1 or b"_glisse/" in original:
        raise ValueError("目录页必须是尚未增强的正式产物")
    return original.replace(b"</head>", tags + b"</head>", 1)


def build(site):
    if (site / "scripts").exists() or not (site / "index.html").is_file():
        raise ValueError("请指定独立的静态部署暂存目录，不要修改仓库原件")
    catalog = site / CATALOG
    volume = catalog / "bx1"
    chapters, pages = read_catalog(volume)
    reports = {}
    for relative in sorted(pages):
        page = volume / relative
        page_hash = digest(page.read_bytes())
        for name in ("build.json", "metadata.json"):
            report = page.with_name(name)
            if report not in reports:
                reports[report] = json.loads(report.read_text(encoding="utf-8"))
            if reports[report]["artifact_hashes"][page.name] != page_hash:
                raise ValueError(f"阅读页散列不符合正式构建记录：{relative}")

    with TemporaryDirectory(prefix="hujiao-glisse-") as temporary:
        assets = Path(temporary)
        run(["node", str(HERE / "bundle.mjs"), str(assets), "portal", "volume"], check=True)
        for name in ("reader-nav.css", "reader-nav.js"):
            copyfile(HERE / "src" / name, assets / name)

        pending = {}
        for folder, entry in ((catalog, "portal"), (volume, "volume")):
            index = folder / "index.html"
            pending[index] = decorate_index(index.read_bytes(), asset_tags(assets, entry))

        tags = asset_tags(assets, "reader-nav", "../")
        for relative in sorted(pages):
            page = volume / relative
            revised = decorate_reader(page.read_bytes(), chapters, relative, tags)
            pending[page] = revised
            for name in ("build.json", "metadata.json"):
                reports[page.with_name(name)]["artifact_hashes"][page.name] = digest(revised)

        for folder, names in (
            (catalog, ("portal.css", "portal.js")),
            (volume, ("volume.css", "volume.js", "reader-nav.css", "reader-nav.js")),
        ):
            destination = folder / "_glisse"
            destination.mkdir()
            for name in (*names, "THIRD-PARTY-LICENSES.txt"):
                copyfile(assets / name, destination / name)

        for target, content in pending.items():
            target.write_bytes(content)
        for report, data in reports.items():
            report.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已增强五册总目录、必修第一册目录及 {len(pages)} 个阅读页")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="为静态部署副本应用 Glisse 导航")
    parser.add_argument("site_root", type=Path)
    build(parser.parse_args().site_root.resolve())
