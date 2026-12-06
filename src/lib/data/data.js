import { browser } from "$app/env";

// Los JSONs los publica el pipeline (`extremos-publish`) en un dataset de
// HuggingFace; la app los lee de ahí por defecto, en dev y en producción (y
// también el servidor: hooks, sitemap y tarjeta OG). Para desarrollar contra
// outputs locales, define VITE_DATA_BASE_URL (p. ej. sirviendo
// pipeline/outputs/ en un estático y apuntando ahí).
export const DATA_BASE =
	import.meta.env.VITE_DATA_BASE_URL ??
	"https://huggingface.co/datasets/adrimaqueda/records-aemet/resolve/main";

// Caché en memoria (solo en el navegador) de las promesas de cada JSON. Como la
// app es SPA, ir del mapa a una ficha y volver, o de /datos al mapa, volvía a
// descargar los mismos ficheros; así se reutilizan y dos componentes que piden
// lo mismo a la vez comparten la petición. Caduca a los 30 min porque el
// pipeline publica datos nuevos dos veces al día; los errores no se guardan.
const TTL_MS = 30 * 60 * 1000;
const cache = new Map();

// `fetchFn` deja que un `load` pase el fetch de SvelteKit (lo pide así para
// poder seguir la petición; con window.fetch avisa en dev).
function fetchJson(path, fetchFn = fetch) {
	const hit = cache.get(path);
	if (hit && Date.now() - hit.t < TTL_MS) return hit.p;
	const p = fetchFn(`${DATA_BASE}/${path}`).then((res) => {
		if (!res.ok) {
			// `status` deja a quien lo recoja distinguir «no existe» (404) de un fallo.
			throw Object.assign(new Error(`${path}: ${res.status}`), { status: res.status });
		}
		return res.json();
	});
	if (browser) {
		cache.set(path, { t: Date.now(), p });
		p.catch(() => {
			if (cache.get(path)?.p === p) cache.delete(path);
		});
	}
	return p;
}

/** Catálogo ligero de estaciones activas (lo que pinta el mapa). */
export const fetchStations = (fetchFn) => fetchJson("stations.json", fetchFn);
/** Detalle completo de una estación: vigentes, mensuales, eventos y huecos. */
export const fetchStationDetail = (indicativo, fetchFn) =>
	fetchJson(`stations/${encodeURIComponent(indicativo)}.json`, fetchFn);
/** Precarga el detalle (p. ej. al pasar el ratón por una fila) para que el
 *  panel o la ficha abran al instante. Ignora errores: ya los mostrará quien
 *  lo pida de verdad. */
export const prefetchStationDetail = (indicativo) =>
	void fetchStationDetail(indicativo).catch(() => {});
/** Agregados por año/mes y grupo (provincia) para /datos. */
export const fetchStats = () => fetchJson("stats.json");
/** Clasificaciones precalculadas para /datos: tops absolutos y por mes,
 *  récords recientes, longevos, mayor salto y estaciones más activas. */
export const fetchRankings = () => fetchJson("rankings.json");
/** Momento (ISO) en que el pipeline generó los datos publicados. Sale de
 *  rankings.json y no de stats.json —los dos llevan `generadoEn` y se generan
 *  en la misma pasada— porque pesa ~40 kB frente a 1,2 MB. */
export const fetchGeneradoEn = () => fetchRankings().then((r) => r.generadoEn);

// Familias de récord. Cada una agrupa el récord absoluto y el mensual; el
// indicador visual diferencia cuál fue el último realmente batido.
//   max  → TMAX más alta: el día más caluroso.
//   min  → TMIN más alta: la noche más cálida.
//   frio → TMIN más baja: la noche más fría (un récord "hacia abajo").
// El id de cada familia es también el sufijo de sus tipos de evento
// ("absoluto-frio", "mensual-frio") y el nombre de su token CSS (--frio).

export const FAMILIAS = ["max", "min", "frio"];

/** Nombre corto, el del selector: simétrico y fiel al dato. */
export const FAMILIA_SHORT = {
	max: "Máxima",
	min: "Mín. alta",
	frio: "Mín. baja",
};

/** Complemento para frases: «último récord de máxima», «… de mínima alta». */
export const FAMILIA_DE = {
	max: "de máxima",
	min: "de mínima alta",
	frio: "de mínima baja",
};

/** Nombre largo, el de las fichas: lo que el récord significa. */
export const FAMILIA_LARGO = {
	max: "Día más caluroso",
	min: "Noche más cálida",
	frio: "Noche más fría",
};

/** Definición de una línea de cada familia. */
export const FAMILIA_DEF = {
	max: "la temperatura máxima más alta",
	min: "la temperatura mínima más alta",
	frio: "la temperatura mínima más baja",
};

/** Opciones del selector de familia (<Segmented>), con su icono. */
export const FAMILIA_OPCIONES = FAMILIAS.map((id) => ({ id, label: FAMILIA_SHORT[id], icon: id }));

/** Para una familia, las claves de tipo en ultimoPorTipo / recientes15d / vigentes. */
export const FAMILIA_TIPOS = {
	max: { absoluto: "absolutoMax", mensual: "mensualMax" },
	min: { absoluto: "absolutoMin", mensual: "mensualMin" },
	frio: { absoluto: "absolutoFrio", mensual: "mensualFrio" },
};

/** Familia de un tipo de evento: "mensual-frio" → "frio". */
export const familiaDeTipo = (tipo) => tipo.slice(tipo.indexOf("-") + 1);

/** ¿El récord de la familia mejora hacia abajo (frío)? */
export const esDescendente = (fam) => fam === "frio";
