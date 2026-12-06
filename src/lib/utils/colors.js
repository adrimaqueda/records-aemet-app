// Tabla de colores compartida entre la capa MapLibre y los componentes JS, para
// que el borde del StationPanel coincida exactamente con el del marcador del mapa.
//
// Cada stop es [días desde el récord, color HSL]. La interpolación es lineal
// componente a componente (H, S, L).

/**
 * Color plano de cada familia (máxima / mínima alta / mínima baja). La
 * definición de referencia son los tokens CSS `--max`, `--min` y `--frio` de
 * +layout.svelte, que es lo que usan los componentes; estas constantes son su
 * espejo en hex para donde no llega el CSS (la tarjeta OG, que pinta satori en
 * servidor). Si cambia un token, cambiar también su constante.
 */
export const COLOR_MAX = "#e83317"; // = hsl(8 82% 50%), --max
export const COLOR_MIN = "#e1860e"; // = hsl(34 88% 47%), --min
export const COLOR_FRIO = "#1f6ec1"; // = hsl(211 72% 44%), --frio

// Las tablas STOPS_* de abajo NO son ese color plano sino la rampa de antigüedad
// del mapa: parten de un tono algo más vivo (para que un récord de hoy salte a
// la vista) y se apagan hasta el gris con los años.

/** Récords de "calor diurno" (TMAX más alta): rojo intenso → gris pálido. */
export const STOPS_MAX = [
	[0, [10, 95, 50]],
	[7, [10, 92, 52]],
	[30, [10, 80, 55]],
	[90, [10, 40, 65]],
	[365, [10, 18, 75]],
	[1825, [0, 0, 82]],
	[10950, [0, 0, 85]],
];

/** Récords de "noche cálida" (TMIN más alta): naranja → gris pálido. */
export const STOPS_MIN = [
	[0, [35, 95, 52]],
	[7, [35, 92, 54]],
	[30, [35, 78, 58]],
	[90, [35, 38, 68]],
	[365, [30, 15, 76]],
	[1825, [0, 0, 82]],
	[10950, [0, 0, 85]],
];

/** Récords de "noche fría" (TMIN más baja): azul → gris pálido. */
export const STOPS_FRIO = [
	[0, [210, 92, 50]],
	[7, [210, 88, 52]],
	[30, [210, 72, 58]],
	[90, [210, 38, 68]],
	[365, [210, 15, 76]],
	[1825, [0, 0, 82]],
	[10950, [0, 0, 85]],
];

/** Rampa de antigüedad de cada familia. */
export const STOPS = { max: STOPS_MAX, min: STOPS_MIN, frio: STOPS_FRIO };

/** Color [H, S, L] para `days`, interpolando linealmente entre los stops. */
function interpolate(stops, days) {
	const i = stops.findIndex(([d]) => d >= days);
	if (i === 0) return stops[0][1];
	if (i === -1) return stops[stops.length - 1][1];
	const [d0, c0] = stops[i - 1];
	const [d1, c1] = stops[i];
	const t = (days - d0) / (d1 - d0);
	return c0.map((v, k) => v + (c1[k] - v) * t);
}

function hslToString([h, s, l]) {
	return `hsl(${h.toFixed(0)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`;
}

/**
 * Color HSL del marcador en función de los días desde el último récord.
 * Devuelve exactamente el mismo color que la expresión MapLibre de StationsLayer.
 *
 * @param {"max"|"min"|"frio"} fam  familia del récord.
 * @param {number|null|undefined} days  días desde el récord, null si no hay.
 */
export function colorForDays(fam, days) {
	const stops = STOPS[fam] ?? STOPS_MAX;
	// Sin récord: el gris del último stop.
	return hslToString(interpolate(stops, days ?? Infinity));
}

/**
 * Construye la expresión MapLibre `interpolate` desde una lista de stops.
 * Resultado: ['interpolate', ['linear'], ['get','daysSinceRecord'], 0, 'hsl(...)', 7, 'hsl(...)', …]
 */
export function buildMapboxColorExpr(stops) {
	const out = ["interpolate", ["linear"], ["get", "daysSinceRecord"]];
	for (const [days, hsl] of stops) {
		out.push(days, hslToString(hsl));
	}
	return out;
}
