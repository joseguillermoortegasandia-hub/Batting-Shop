// Helpers shared by the build and the public Worker. Only public catalog fields.
export function seoEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
export function structuredScript(value) {
  return `<script type="application/ld+json">${JSON.stringify(value).replace(/[<>&]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4,'0'))}</script>`;
}
export function businessSchema(origin) {
  return {'@context':'https://schema.org','@graph':[
    {'@type':'OnlineStore','@id':`${origin}/#store`,name:'Batting Shop',alternateName:['Battingshop','Batting Shop Venezuela','battingshop.ve'],url:`${origin}/`,description:'Tienda online de béisbol en Venezuela, con base en Maracaibo y sin local físico de atención al público. Guantines de bateo, guantes y accesorios originales. Delivery en Maracaibo y envíos a toda Venezuela.',logo:`${origin}/assets/images/logo-small.webp`,telephone:'+584120354375',areaServed:{'@type':'Country',name:'Venezuela'},sameAs:['https://www.instagram.com/battingshop.ve/','https://www.tiktok.com/@battingshop.ve'],contactPoint:{'@type':'ContactPoint',telephone:'+584120354375',contactType:'customer service',availableLanguage:'es',areaServed:'VE'}},
    {'@type':'WebSite','@id':`${origin}/#website`,url:`${origin}/`,name:'Batting Shop',alternateName:['Battingshop','Batting Shop Venezuela','battingshop.com'],description:'Batting Shop, también conocida como Battingshop, es una tienda online de béisbol en Venezuela.',inLanguage:'es-VE',publisher:{'@id':`${origin}/#store`}}
  ]};
}
export function publicVariants(product) {
  return [...(product.variants || []), ...(product.colors || []).flatMap(c => c.variants || [])];
}
export function publicPrice(product) {
  const prices=publicVariants(product).filter(v=>v.available).map(v=>v.salePrice ?? product.price).filter(p=>p!==null && p!=='' && Number(p)>0).map(Number);
  if(!prices.length && Number(product.price)>0)prices.push(Number(product.price));
  return prices.length?{min:Math.min(...prices),max:Math.max(...prices)}:null;
}
export function publicImage(product, origin, supabaseUrl) {
  const photo=[...(product.images || []), ...(product.colors || []).flatMap(c=>c.images || [])][0];
  const path=photo?.storagePath;
  if(!path)return `${origin}/assets/images/og-cover-v2.jpg`;
  return path.startsWith('/')?new URL(path,origin).href:`${supabaseUrl}/storage/v1/object/public/product-images/${path.split('/').map(encodeURIComponent).join('/')}`;
}
export function productSchema(product, origin, supabaseUrl) {
  const url=`${origin}/producto/${encodeURIComponent(product.slug)}/`;
  const price=publicPrice(product), available=publicVariants(product).some(v=>v.available);
  const result={'@context':'https://schema.org','@type':'Product','@id':`${url}#product`,name:product.name,url,description:product.description || `${product.name} en Batting Shop, Venezuela.`,image:[publicImage(product,origin,supabaseUrl)]};
  if(product.brand)result.brand={'@type':'Brand',name:product.brand};
  if(price)result.offers=price.min===price.max?{'@type':'Offer',url,price:price.min,priceCurrency:'USD',availability:`https://schema.org/${available?'InStock':'OutOfStock'}`,seller:{'@id':`${origin}/#store`}}:{'@type':'AggregateOffer',url,lowPrice:price.min,highPrice:price.max,priceCurrency:'USD',seller:{'@id':`${origin}/#store`}};
  return result;
}
export function catalogCards(products, origin, supabaseUrl) {
  return products.map(p=>{
    const href=`/producto/${encodeURIComponent(p.slug)}/`,price=publicPrice(p);
    return `<article class="product-card"><a class="product-card-link" href="${href}"><div class="card-image"><img src="${seoEscape(publicImage(p,origin,supabaseUrl))}" alt="${seoEscape(p.name)}" width="1000" height="1000" loading="lazy"></div></a><div class="card-body"><h3 class="card-title"><a class="card-title-link" href="${href}">${seoEscape(p.name)}</a></h3><div class="card-meta">${seoEscape(p.brand || '')}</div><div class="price">${price?`${price.min!==price.max?'Desde ':''}$${price.min.toFixed(2)}`:'Consultar precio'}</div></div></article>`;
  }).join('');
}
