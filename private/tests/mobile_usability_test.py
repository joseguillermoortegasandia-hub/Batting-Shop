"""Regresión y capturas con el catálogo público real; no modifica inventario."""
from pathlib import Path
import json,sys
from playwright.sync_api import TimeoutError as BrowserTimeout
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'artifacts/mobile-usability';OUT.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome')
 # Capture the real public catalog once; isolate UI checks from network variability.
 bootstrap=browser.new_page()
 bootstrap.goto('http://localhost:8080/')
 bundle=bootstrap.evaluate('async()=>await BattingData.loadCatalogBundle()')
 (OUT/'public-catalog-snapshot.json').write_text(json.dumps(bundle,ensure_ascii=False),encoding='utf-8')
 bootstrap.close()
 for width in ([int(value) for value in sys.argv[1:]] or [320,390,768,1366]):
  ctx=browser.new_context(viewport={'width':width,'height':844},has_touch=width<1024,reduced_motion='reduce')
  ctx.add_init_script("sessionStorage.setItem('batting-shop-public-catalog-v7',JSON.stringify({savedAt:Date.now(),data:"+json.dumps(bundle)+"}));")
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  def visit(url,selector):
   for attempt in range(3):
    page.goto(url)
    try:page.wait_for_selector(selector,timeout=15000);return
    except BrowserTimeout:
     if attempt==2:raise
     print('RETRY catálogo público',width,url,flush=True)
  visit('http://localhost:8080/','.product-card')
  page.locator('.header-search').click();assert page.locator('#siteSearch').evaluate('(e)=>document.activeElement===e')
  page.locator('#siteSearch').fill('Franklin')
  if width==390:page.screenshot(path=str(OUT/'01-busqueda-movil.png'))
  page.locator('#siteSearch').press('Enter');page.wait_for_url('**/catalogo.html?q=Franklin');page.wait_for_selector('#catalogGrid .product-card')
  assert all('Franklin' in t for t in page.locator('#catalogGrid .card-title').all_text_contents())
  visit('http://localhost:8080/','.product-card')
  card=page.locator('.home-category-section .product-card').filter(has=page.locator('.color-help')).first
  card.evaluate("e=>e.scrollIntoView({block:'start'})")
  if width==390:page.screenshot(path=str(OUT/'02-colores-movil.png'))
  color_bounds=card.locator('.color-dot').evaluate_all('(nodes)=>nodes.map(n=>{const a=n.getBoundingClientRect(),b=n.querySelector("svg").getBoundingClientRect();return Math.abs((a.x+a.width/2)-(b.x+b.width/2))<1 && Math.abs((a.y+a.height/2)-(b.y+b.height/2))<1})')
  assert all(color_bounds),color_bounds
  model_href=card.locator('.product-card-link').get_attribute('href')
  page.evaluate("document.querySelector('[data-open-menu]').click()") if width>=768 else None
  page.locator('[data-open-categories]:visible').first.click();page.wait_for_selector('#categorySheet.open')
  counts=page.evaluate('async()=>{const b=await BattingData.loadCatalogBundle();return b.categories.map(c=>({name:c.name,count:BattingUI.colorListings(b.products).filter(p=>BattingData.categorySlug(p)===c.slug).length})).filter(c=>c.count)}')
  for item in counts:assert f'{item["count"]} ' in page.locator('.category-sheet-link').filter(has_text=item['name']).inner_text()
  if width==390:page.screenshot(path=str(OUT/'03-categorias-movil.png'))
  page.locator('[data-close-categories]').click()
  visit('http://localhost:8080/catalogo.html?categoria=guantines','#catalogGrid .product-card')
  page.locator('.header-search').click();assert page.locator('#siteSearch').evaluate('(e)=>document.activeElement===e')
  page.locator('#siteSearch').press('Escape')
  page.locator('#filterOpen').click();page.wait_for_selector('#filtersSheet.open')
  boxes=page.locator('.check-list input[type="checkbox"]').evaluate_all('(nodes)=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.width,r.height]})')
  assert all(abs(w-h)<1 and h==20 for w,h in boxes),boxes
  if width==390:page.screenshot(path=str(OUT/'04-filtros-movil.png'))
  page.locator('#filterClose').click()
  page.goto('http://localhost:8080'+model_href);page.wait_for_selector('#colorOptions button');page.wait_for_selector('#relatedGrid .product-card')
  page.locator('.header-search').click();assert page.locator('#siteSearch').evaluate('(e)=>document.activeElement===e')
  page.locator('#siteSearch').press('Escape')
  page.locator('#colorOptions').scroll_into_view_if_needed()
  if width==390:page.screenshot(path=str(OUT/'05-producto-movil.png'))
  page.locator('#relatedTitle').scroll_into_view_if_needed()
  if page.locator('#relatedNext').is_visible():
   before=page.locator('#relatedGrid').evaluate('(e)=>e.scrollLeft');page.locator('#relatedNext').click();page.wait_for_timeout(300)
   assert page.locator('#relatedGrid').evaluate('(e)=>e.scrollLeft')>before
   assert page.locator('#relatedHint').is_visible()
  if width==390:page.screenshot(path=str(OUT/'06-recomendaciones-movil.png'))
  page.locator('#contacto').scroll_into_view_if_needed();page.wait_for_timeout(300)
  assert page.locator('.social-links [data-config-href="instagram"]').get_attribute('href')=='https://www.instagram.com/battingshop.ve/'
  assert page.locator('.social-links [data-config-href="tiktok"]').get_attribute('href')=='https://www.tiktok.com/@battingshop.ve'
  assert page.locator('.shipping-logos img').count()==1
  assert page.locator('.shipping-logos img').get_attribute('alt')=='MRW'
  assert page.locator('.social-links').inner_text().strip()==''
  assert page.locator('.shipping-logos img').evaluate_all('(nodes)=>nodes.every(n=>n.complete&&n.naturalWidth>0)')
  if width==390:page.screenshot(path=str(OUT/'07-contactos-envios-movil.png'))
  if width==1366:page.screenshot(path=str(OUT/'08-contactos-escritorio.png'))
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert not errors,errors
  print('PASS',width,'búsqueda, círculos centrados, filtros, conteos, recomendaciones, enlaces, logos y overflow',flush=True)
  ctx.close()
 browser.close()
