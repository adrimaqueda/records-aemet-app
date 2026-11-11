// La app es client-side (SPA): todos los datos se leen por fetch desde
// HuggingFace en el navegador. Por defecto `ssr = false` (maplibre y otras APIs
// solo existen en cliente) y `prerender = true` genera el shell estático de
// cada ruta en build. Excepciones, en su propio +page.js: /datos y /metodologia
// reactivan el SSR para que su HTML prerenderizado lleve contenido indexable, y
// la ruta dinámica /estacion/[indicativo] desactiva el prerender y se sirve por
// función serverless.
export const ssr = false;
export const prerender = true;
