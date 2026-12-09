// El build inserta solo el origen público y la política CSP; nunca credenciales secretas.
const CSP = __BUILD_CSP__;
const NOINDEX = __BUILD_NOINDEX__;
const MEDIA = __BUILD_PRODUCT_MEDIA__;
// __SEO_HELPERS__
const CANONICAL_ORIGIN = __BUILD_CANONICAL_ORIGIN__;
function secured(response) {
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', CSP);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Strict-Transport-Security', 'max-age=31536000');
  if (NOINDEX) headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(response.body, {status: response.status, headers});
}
async function productFromSupabase(env, slug, origin) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  const cache = globalThis.caches?.default;
  const key = new Request(`${origin}/__product-cache/${encodeURIComponent(env.SUPABASE_URL)}/${encodeURIComponent(slug)}`);
  const hit = await cache?.match(key);
  if (hit) return hit.json();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/get_public_product`, {
      method: 'POST', signal: controller.signal,
      headers: {apikey: env.SUPABASE_ANON_KEY, ...(env.SUPABASE_ANON_KEY.startsWith('eyJ')?{Authorization:`Bearer ${env.SUPABASE_ANON_KEY}`}:{ }), 'Content-Type': 'application/json'},
      body: JSON.stringify({p_slug: slug})
    });
    if (!response.ok) throw new Error(`Supabase ${response.status}`);
    const product = await response.json();
    if (product) await cache?.put(key, new Response(JSON.stringify(product), {headers: {'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60'}}));
    return product;
  } finally { clearTimeout(timeout); }
}
function initialPhoto(product, requestedColor) {
  const normalize = value => String(value ?? '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const colors = [...(product.colors || [])].sort((a, b) =>
    (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
    String(a.label || a.displayName || a.name || '').localeCompare(String(b.label || b.displayName || b.name || ''), 'es'));
  const defaultColor = colors.find(color => (color.variants || []).some(variant =>
    variant.available && (variant.maxAvailableQuantity == null || Number(variant.maxAvailableQuantity) > 0))) || colors[0];
  const color = colors.find(item => normalize(item.name) === normalize(requestedColor)) || defaultColor;
  return color?.images?.[0] || product.images?.[0] || defaultColor?.images?.[0];
}
function photoAttributes(photo, env) {
  const path = String(photo?.storagePath || '').trim();
  if (!path || path.startsWith('//')) return {};
  const local = MEDIA.overrides[path] || (path.startsWith('/') ? path : '');
  const variants = MEDIA.responsive[local];
  if (variants) return {
    src: variants[960],
    srcset: Object.entries(variants).map(([width, url]) => `${url} ${width}w`).join(', '),
    sizes: MEDIA.detailSizes
  };
  return {src: local || `${env.SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/public/product-images/${path.split('/').map(encodeURIComponent).join('/')}`};
}
async function productHtml(request, env, slug) {
  const url = new URL(request.url);
  const productRequest = productFromSupabase(env, slug, url.origin).catch(() => null);
  let base = await env.ASSETS.fetch(new Request(new URL('/producto/', url), {method:'GET'}));
  if (base.status >= 300 && base.status < 400) {
    const next = new URL(base.headers.get('Location') || '/producto/', url);
    if (next.origin !== url.origin) return secured(new Response('Redirección de asset inválida', {status:502}));
    base = await env.ASSETS.fetch(new Request(next, {method:'GET'}));
  }
  if (base.status >= 300 && base.status < 400) return secured(new Response('No se pudo cargar la ficha', {status:502}));
  const product = await productRequest;
  if (!product) {
    const headers=new Headers(base.headers);headers.set('X-Robots-Tag','noindex, follow');
    return secured(new Response(base.body,{status:base.status,headers}));
  }
  const productPath = `/producto/${encodeURIComponent(product.slug)}/`;
  if (product.slug !== slug) {
    const target = new URL(productPath, url.origin);
    if (url.searchParams.get('color')) target.searchParams.set('color', url.searchParams.get('color'));
    return secured(Response.redirect(target.href, 301));
  }
  const canonicalOrigin = CANONICAL_ORIGIN || url.origin;
  const canonical = new URL(productPath, canonicalOrigin).href;
  const title = `${product.name} | Batting Shop`;
  const description = String(product.description || 'Consulta disponibilidad en Batting Shop.').slice(0, 220);
  const images = [...(product.images || []), ...(product.colors || []).flatMap(c => c.images || [])];
  const image = images.find(i => i.ogStoragePath)?.ogStoragePath;
  // Imágenes legacy sin JPG confirmado usan la portada JPG; nunca se inventa una URL.
  const ogImage = image ? (image.startsWith('/')?new URL(image,canonicalOrigin).href:`${env.SUPABASE_URL}/storage/v1/object/public/product-images/${image.split('/').map(encodeURIComponent).join('/')}`) : new URL('/assets/images/og-cover-v2.jpg', canonicalOrigin).href;
  const values = {'og:title':title, 'og:description':description, 'og:url':canonical, 'og:image':ogImage};
  const photo = initialPhoto(product, url.searchParams.get('color'));
  const photoAttrs = photoAttributes(photo, env);
  const payload = JSON.stringify(product).replace(/[&<>]/g, char =>
    '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
  let rewriter = new HTMLRewriter().on('title', {element(e){e.setInnerContent(title)}})
    .on('#productRoot', {element(e){e.removeAttribute('data-product-loading')}})
    .on('head', {element(e){e.append(structuredScript(productSchema(product,canonicalOrigin,env.SUPABASE_URL)),{html:true})}})
    .on('meta[name="robots"]', {element(e){e.setAttribute('content',NOINDEX?'noindex,follow':'index,follow,max-image-preview:large')}})
    .on('#productName', {element(e){e.setInnerContent(product.name)}})
    .on('#productBrand', {element(e){e.setInnerContent(product.brand || '')}})
    .on('#productDescription', {element(e){e.setInnerContent(product.description || '')}})
    .on('.product-details', {element(e){e.removeAttribute('hidden')}})
    .on('#productPrice', {element(e){const price=publicPrice(product);e.setInnerContent(price?`${price.min!==price.max?'Desde ':''}$${price.min.toFixed(2)}`:'Consultar precio')}})
    .on('span[id="breadcrumbProduct"]', {element(e){e.setInnerContent(product.name)}})
    .on('img[id="mainProductImage"]', {element(e){
      for (const [name, value] of Object.entries(photoAttrs)) e.setAttribute(name, value);
      if (photoAttrs.src) e.setAttribute('alt', photo.alt || product.name);
    }})
    .on('template[id="initialProduct"]', {element(e){e.setInnerContent(payload, {html:true})}})
    .on('meta[name="description"]', {element(e){e.setAttribute('content',description)}})
    .on('link[rel="canonical"]', {element(e){e.setAttribute('href',canonical)}});
  for (const [name,value] of Object.entries(values)) rewriter = rewriter.on(`meta[property="${name}"]`, {element(e){e.setAttribute('content',value)}});
  for (const [name,value] of [['title',title],['description',description],['image',ogImage]]) rewriter = rewriter.on(`meta[name="twitter:${name}"]`, {element(e){e.setAttribute('content',value)}});
  return secured(rewriter.transform(base));
}
async function catalogBundle(env, origin) {
  if(!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY)return null;
  const cache=globalThis.caches?.default;
  const key=new Request(`${origin}/__catalog-seo-cache/${encodeURIComponent(env.SUPABASE_URL)}`);
  const hit=await cache?.match(key);if(hit)return hit.json();
  const response=await fetch(`${env.SUPABASE_URL.replace(/\/+$/,'')}/rest/v1/rpc/get_public_catalog`,{method:'POST',headers:{apikey:env.SUPABASE_ANON_KEY,...(env.SUPABASE_ANON_KEY.startsWith('eyJ')?{Authorization:`Bearer ${env.SUPABASE_ANON_KEY}`}:{ }),'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(2500)});
  if(!response.ok)throw new Error(`Catalog ${response.status}`);
  const bundle=await response.json();
  if(!Array.isArray(bundle?.products))throw new Error('Invalid public catalog');
  await cache?.put(key,new Response(JSON.stringify(bundle),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=60'}}));
  return bundle;
}
async function catalogHtml(request,env) {
  const url=new URL(request.url),origin=CANONICAL_ORIGIN || url.origin;
  const [base,bundle]=await Promise.all([env.ASSETS.fetch(request),catalogBundle(env,url.origin).catch(()=>null)]);
  if(!bundle || base.status!==200)return secured(base);
  const categorySlug=url.searchParams.get('categoria');
  const category=(bundle.categories || []).find(c=>c.slug===categorySlug || c.aliases?.includes(categorySlug));
  const products=bundle.products.filter(p=>!category || p.category_id===category.id || p.category?.slug===category.slug);
  // Filters retain the base catalog canonical; only actual product URLs enter the sitemap.
  return secured(new HTMLRewriter().on('#catalogGrid',{element(e){e.setInnerContent(catalogCards(products,origin,env.SUPABASE_URL),{html:true})}}).transform(base));
}
async function liveSitemap(request,env) {
  const url=new URL(request.url),origin=CANONICAL_ORIGIN || url.origin;
  const bundle=await catalogBundle(env,url.origin).catch(()=>null);
  if(!bundle)return secured(await env.ASSETS.fetch(request));
  const paths=['/','/catalogo','/tallas','/sobre-batting-shop','/como-elegir-guantines',...bundle.products.filter(p=>/^[a-z0-9-]{1,160}$/.test(p.slug)).map(p=>`/producto/${p.slug}/`)];
  const xml=`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map(p=>`<url><loc>${seoEscape(origin+p)}</loc></url>`).join('')}</urlset>`;
  return secured(new Response(xml,{headers:{'Content-Type':'application/xml; charset=utf-8',...(NOINDEX?{'X-Robots-Tag':'noindex'}:{})}}));
}
export default {async fetch(request, env) {
  const url = new URL(request.url);
  if(url.pathname==='/catalogo' || url.pathname==='/catalogo.html')return catalogHtml(request,env);
  if(url.pathname==='/sitemap.xml')return liveSitemap(request,env);
  if (url.pathname === '/producto/' && url.searchParams.get('slug')) {
    const target = new URL(`/producto/${encodeURIComponent(url.searchParams.get('slug'))}/`, url.origin);
    if (url.searchParams.get('color')) target.searchParams.set('color',url.searchParams.get('color'));
    return secured(Response.redirect(target.href,301));
  }
  const match = url.pathname.match(/^\/producto\/([^/]+)\/?$/);
  if (match && match[1] !== 'index.html') {
    let slug;try {slug=decodeURIComponent(match[1]);}catch{return new Response('Slug inválido',{status:400})}
    if (!/^[a-z0-9-]{1,160}$/.test(slug)) return new Response('Slug inválido',{status:400});
    return productHtml(request,env,slug);
  }
  return secured(await env.ASSETS.fetch(request));
}};
