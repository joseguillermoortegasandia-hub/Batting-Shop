"""Comprueba lectura sin JS, enlaces, metadatos y diseño de las páginas informativas."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'artifacts/discovery'
OUT.mkdir(parents=True, exist_ok=True)
PAGES = ['sobre-batting-shop.html', 'como-elegir-guantines.html']
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    for width in [320, 390, 1366]:
        context = browser.new_context(viewport={'width': width, 'height': 844}, java_script_enabled=False)
        page = context.new_page()
        for name in PAGES:
            response = page.goto('http://localhost:8080/' + name)
            assert response.status == 200
            assert page.locator('h1').count() == 1
            assert page.locator('h1').is_visible()
            assert 'no tenemos local físico' in page.locator('main').inner_text() or 'sin local físico' in page.locator('main').inner_text()
            assert page.locator('meta[name="robots"]').get_attribute('content').startswith('index,follow')
            assert page.locator('link[rel="canonical"]').get_attribute('href').endswith('/' + name)
            schemas = [json.loads(s) for s in page.locator('script[type="application/ld+json"]').all_text_contents()]
            assert any(s.get('@type') in ['AboutPage', 'WebPage'] for s in schemas)
            for href in set(page.locator('main a[href^="/"]').evaluate_all('(nodes)=>nodes.map(n=>n.getAttribute("href"))')):
                assert page.request.get('http://localhost:8080' + href).status == 200, href
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), (name, width)
            if width in [390, 1366]:
                page.screenshot(path=str(OUT / f'{name[:-5]}-{width}.png'), full_page=True)
        page.goto('http://localhost:8080/')
        assert page.locator('h1').count() == 1
        for name in PAGES:
            assert page.locator(f'footer a[href="/{name}"]').count() == 1
        print(f'PASS contenido accesible sin JavaScript y sin desbordamiento: {width}px', flush=True)
        context.close()
    browser.close()
for name in PAGES:
    assert '/' + name in (ROOT / 'dist/sitemap.xml').read_text(encoding='utf-8')
print('PASS páginas informativas enlazadas e incluidas en sitemap')
