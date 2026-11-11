// Imagen OG dinámica por estación: GET /estacion/[indicativo]/og → PNG 1200×630.
// La tarjeta (nombre, récords vigentes y punto resaltado) la pinta @vercel/og.
import { read } from "$app/server";
import { ImageResponse } from "@vercel/og";
import { ogElement, highlightPx } from "#lib/og/card.js";
import { DATA_BASE } from "#lib/data/data.js";
import inter400 from "#lib/og/assets/inter-400.woff";
import inter700 from "#lib/og/assets/inter-700.woff";
import basemap from "#lib/og/assets/basemap.png";

// Tope para la ida a HuggingFace: mejor un error rápido (que no se cachea) que
// una función colgada hasta su timeout.
const TIMEOUT_MS = 8000;

// Fuentes y mapa base: van empaquetados con la función y se leen del disco con
// `read` (antes se pedían por HTTP a la propia web en cada arranque en frío).
// Se cargan una vez por instancia; si la carga falla no se guarda el fallo.
let assets;
function loadAssets() {
	assets ??= Promise.all([inter400, inter700, basemap].map((asset) => read(asset).arrayBuffer()))
		.then(([regular, bold, png]) => ({
			fonts: [
				{ name: "Inter", data: regular, weight: 400, style: "normal" },
				{ name: "Inter", data: bold, weight: 700, style: "normal" },
			],
			basemapSrc: `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
		}))
		.catch((err) => {
			assets = undefined;
			throw err;
		});
	return assets;
}

const fallo = (mensaje, status) =>
	new Response(mensaje, { status, headers: { "cache-control": "no-store" } });

export async function GET({ params, fetch }) {
	let st;
	try {
		const res = await fetch(`${DATA_BASE}/stations/${encodeURIComponent(params.indicativo)}.json`, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (res.status === 404) return fallo("Estación no encontrada", 404);
		if (!res.ok) throw new Error(`respuesta ${res.status}`);
		st = await res.json();
	} catch (err) {
		// Sin red, timeout, error de HuggingFace o JSON ilegible.
		console.error(`OG ${params.indicativo}: no se pudo leer la estación`, err);
		return fallo("No se pudieron cargar los datos de la estación", 502);
	}

	const hl =
		Number.isFinite(st.lat) && Number.isFinite(st.lon) ? highlightPx(st.lat, st.lon) : null;

	try {
		const { fonts, basemapSrc } = await loadAssets();
		// ImageResponse pinta en diferido, al leer su cuerpo: se consume aquí para
		// que un fallo de render sea un 500 sin caché y no un PNG roto cacheado.
		const png = await new ImageResponse(ogElement(st, basemapSrc, hl), {
			width: 1200,
			height: 630,
			fonts,
		}).arrayBuffer();

		return new Response(png, {
			headers: {
				"content-type": "image/png",
				// Cacheable en el CDN de Vercel; se regenera como mucho a diario.
				"cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
			},
		});
	} catch (err) {
		console.error(`OG ${params.indicativo}: fallo al generar la imagen`, err);
		return fallo("No se pudo generar la imagen", 500);
	}
}
