import argparse
from functools import partial
from html import escape
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import sys
from threading import Thread
from urllib.parse import quote

import fitz
from playwright.sync_api import sync_playwright

from build import CATALOG, HERE, digest
from catalog import BOOK_IDS

sys.path.insert(0, str(HERE.parents[1] / 'scripts'))
from project_paths import launch_browser


STYLES = '''<fieldset class="print-styles"><legend>04 / 纸面样式</legend><div class="print-modes">
<label class="print-choice"><input type="radio" name="print-style" value="simple" checked><span>简洁版<small>白底细线 · 日常复印</small></span></label>
<label class="print-choice"><input type="radio" name="print-style" value="color"><span>彩色版<small>分色标记 · 备课与讲评</small></span></label>
</div></fieldset>'''


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def prepare_reader(reader, tags):
    original = reader.read_bytes()
    controls = b'<div class="print-options">'
    if original.count(controls) != 1 or b'name="print-style"' in original:
        raise ValueError(f'打印选项契约不匹配：{reader}')
    html, count = re.subn(rb'(<script defer src="\.\./_shared/book\.js\?v=[0-9a-f]+"></script>)',
                          lambda _: tags, original)
    if count != 1:
        raise ValueError(f'打印脚本契约不匹配：{reader}')
    reader.write_bytes(html.replace(controls, STYLES.encode() + controls, 1))


def render_pdf(page, url, reader):
    page.goto(url, wait_until='domcontentloaded')
    page.evaluate('async () => { await window.__mathRendered; if (window.__mathErrors.length) throw Error(window.__mathErrors.join("; ")); }')
    is_student = reader.stem == 'student'
    if page.locator('html').get_attribute('data-mode') != reader.stem:
        raise ValueError('阅读页与导出版别不一致')
    body = page.locator('.book-body')
    expected = body.locator('.question').count()
    answers = body.locator('details.answer').count()
    if is_student and (answers or body.locator('.teacher,.editor,.question-analysis,.teacher-only').count()):
        raise ValueError('学生页包含教师载荷')
    page.locator('#print-open').click()
    page.locator('[name="print-style"][value="color"]').check()
    page.locator('#print-preview').click()
    output = page.locator('#print-output[data-style="color"]')
    if output.locator('.question').count() != expected or output.locator('.print-answer').count() != answers:
        raise ValueError('打印题目或答案数与阅读页不一致')
    if output.locator('.math-error,.katex-error').count():
        raise ValueError('存在未正确排版的公式')
    output.evaluate('''async output => {
      await document.fonts.ready;
      await Promise.all([...output.querySelectorAll('img')].map(async img => {
        await img.decode();
        if (!img.naturalWidth) throw Error(img.src);
      }));
    }''')
    content = page.pdf(prefer_css_page_size=True, print_background=False)
    with fitz.open(stream=content, filetype='pdf') as pdf:
        pages = len(pdf)
        if not pages or not any(drawing['fill'] and all(abs(channel - target / 255) < .01
                                                       for channel, target in zip(drawing['fill'], (237, 244, 252)))
                               for drawing in pdf[0].get_drawings()):
            raise ValueError('PDF 缺少彩色标题背景')
        for sheet in pdf:
            if abs(sheet.rect.width - 595.3) > 2 or abs(sheet.rect.height - 841.9) > 2:
                raise ValueError(f'非 A4 页：{sheet.number + 1}')
            if not any(word[1] < 795 for word in sheet.get_text('words')) and not sheet.get_image_info():
                raise ValueError(f'空白页：{sheet.number + 1}')
    return content, pages


def attach_download(reader, content):
    pdf_name = f'{reader.stem}-color.pdf'
    edition = '学生版' if reader.stem == 'student' else '教师版'
    filename = escape(f'{reader.parent.name}-{edition}-彩色.pdf', quote=True)
    button = b'<button id="print-open">'
    html = reader.read_bytes()
    if html.count(button) != 1:
        raise ValueError(f'阅读工具栏契约不匹配：{reader}')
    link = (f'<a class="mode-link color-download" href="{pdf_name}?v={digest(content)[:12]}" '
            f'download="{filename}" title="下载本节{edition}完整内容（不受打印筛选影响）">下载彩色 PDF</a>').encode()
    reader.with_name(pdf_name).write_bytes(content)
    html = html.replace(button, link + button, 1)
    reader.write_bytes(html)
    for name in ('build.json', 'metadata.json'):
        report = reader.with_name(name)
        data = json.loads(report.read_text(encoding='utf-8'))
        data['artifact_hashes'].update({reader.name: digest(html), pdf_name: digest(content)})
        report.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def export(site, sections):
    catalog = site / CATALOG
    assets = catalog / '_glisse'
    if (site / 'scripts').exists() or not (assets / 'reader-nav.js').is_file():
        raise ValueError('请传入完成 Glisse 构建的独立发布目录')
    readers = sorted(path for book in BOOK_IDS for edition in ('student', 'teacher')
                     for path in (catalog / book).glob(f'*/{edition}.html')
                     if not sections or path.parent.name in sections)
    if not readers or sections - {path.parent.name for path in readers}:
        raise ValueError('没有找到所选章节')
    tags = []
    for source, filename, template in (
        (HERE / 'src/print-color.css', 'print-color.css', '<link rel="stylesheet" href="../../_glisse/{}?v={}">'),
        (HERE.parents[1] / 'scripts/book.js', 'print-book.js', '<script defer src="../../_glisse/{}?v={}"></script>'),
    ):
        content = source.read_bytes()
        (assets / filename).write_bytes(content)
        tags.append(template.format(filename, digest(content)[:12]))

    total_pages = total_bytes = 0
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(site))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f'http://127.0.0.1:{server.server_port}'
        try:
            with sync_playwright() as playwright:
                browser = launch_browser(playwright, headless=True)
                page = browser.new_page(viewport={'width': 1440, 'height': 1000}, reduced_motion='reduce')
                for reader in readers:
                    try:
                        prepare_reader(reader, ''.join(tags).encode())
                        content, pages = render_pdf(page, origin + '/' + quote(reader.relative_to(site).as_posix()), reader)
                        attach_download(reader, content)
                    except Exception as error:
                        raise RuntimeError(f'{reader.relative_to(catalog)}：{error}') from error
                    total_bytes += len(content)
                    total_pages += pages
                    print(f'{reader.relative_to(catalog)}: {pages} 页，{len(content) // 1024} KiB', flush=True)
                browser.close()
        finally:
            server.shutdown()
    print(f'{len(readers)} 份，{total_pages} 页，{total_bytes / 1024**2:.1f} MiB')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='在 Glisse 发布目录中生成整节彩色 PDF 与下载链接')
    parser.add_argument('site_root', type=Path)
    parser.add_argument('--section', action='append', default=[], help='仅生成指定章节，可重复传入')
    args = parser.parse_args()
    export(args.site_root.resolve(), set(args.section))
