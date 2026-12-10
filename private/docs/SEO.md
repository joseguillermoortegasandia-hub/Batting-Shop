# SEO de Batting Shop

La tienda pública usa https://battingshop.com/ como origen canónico de producción. El build añade títulos, descripciones, idioma regional, datos JSON-LD de OnlineStore/WebSite y texto visible que identifica una tienda online con base en Maracaibo, Venezuela, pedidos por WhatsApp y envíos nacionales. No hay local físico de atención al público ni se publica una dirección postal como local comercial. No se inventan dirección de calle, horarios, valoraciones ni condiciones de entrega.

El Worker entrega nombres, descripciones, fotos, precios y Product JSON-LD en las fichas antes de ejecutar JavaScript. Corrige las imágenes OG que ya tienen ruta local. El catálogo entrega enlaces y tarjetas HTML usando únicamente get_public_catalog; el navegador conserva sus filtros y opciones habituales. La caché pública de datos dura 60 segundos. Ante un fallo del catálogo se conserva el HTML base. Las fichas sin datos llevan noindex para evitar indexar una plantilla vacía.

El sitemap en tiempo de ejecución contiene inicio, catálogo, tallas y productos públicos actuales. El sitemap estático sirve como respaldo. Favoritos y filtros de catálogo no se incluyen; favoritos y 404 llevan noindex. Las previews conservan noindex. robots.txt permite rastreo público y anuncia el sitemap; llms.txt resume hechos y enlaces oficiales como fuente adicional, sin garantizar que un asistente lo utilice.

## Verificación

- node private/tests/seo_test.mjs: precios por variante, schema, escape y datos de Venezuela.
- python private/tests/pages_runtime_test.py: HTMLRewriter nativo, catálogo sin JS, sitemap actual y fichas indexables.
- python private/tests/verify.py y python private/tests/browser_smoke.py: build, seguridad y compra.
- Tras publicar, comprobar el HTML de inicio, catálogo y una ficha en el dominio real; revisar robots.txt, sitemap.xml, llms.txt y que las rutas privadas sigan devolviendo 404.

## Indexación y seguimiento externo

Preparación del 9 de diciembre de 2026: el inicio incorpora la etiqueta de verificación de Search Console emitida para la cuenta del propietario abierta en Chrome. Después de desplegar, completar «Verificar» para https://battingshop.com/, enviar sitemap.xml e inspeccionar el inicio. La presencia de la etiqueta por sí sola no confirma la propiedad ni solicita indexación. Los enlaces oficiales de Instagram, TikTok y WhatsApp y los datos de ubicación y envíos en cabecera/pie se entregan también en HTML, antes de ejecutar JavaScript.

Dar de alta o abrir la propiedad battingshop.com en Google Search Console y Bing Webmaster Tools con la cuenta del propietario; verificar la propiedad si se solicita y enviar https://battingshop.com/sitemap.xml. Inspeccionar inicio y una ficha para solicitar indexación y revisar cobertura. Esto requiere acceso a esas cuentas y no ocurre por añadir archivos al sitio. Mantener Instagram y otros perfiles oficiales con el mismo nombre, ubicación y enlace.

Publicar estos cambios permite que buscadores y asistentes consulten información real. No equivale a enviar datos a los modelos ni garantiza indexación, posición, resultados enriquecidos o recomendaciones. Revisar impresiones y consultas con datos reales de Search Console antes de ampliar contenido.
