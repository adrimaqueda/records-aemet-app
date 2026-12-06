// Búsqueda de estaciones por nombre, provincia o indicativo, para el buscador
// del mapa. Sin tildes ni mayúsculas: AEMET escribe unos nombres con tilde y
// otros sin ella, y nadie teclea «Cáceres» para buscar.

const normalizar = (s) =>
	String(s ?? "")
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();

/** Prepara el índice una vez por catálogo: cada estación con sus textos ya
 *  normalizados. */
export function indiceEstaciones(stations) {
	return stations.map((s) => {
		const nombre = normalizar(s.nombre);
		return {
			s,
			nombre,
			palabras: nombre.split(" "),
			provincia: normalizar(s.provincia),
			indicativo: String(s.indicativo).toLowerCase(),
		};
	});
}

/**
 * Estaciones que casan con `consulta`, de más a menos relevantes. Cada palabra
 * de la consulta debe aparecer en el nombre o en la provincia; el indicativo
 * cuenta si se escribe entero o por el principio. Puntúa más que el nombre
 * empiece por la consulta, luego que tenga la palabra entera o alguna que empiece
 * por ella y, al final, que solo case la provincia.
 */
export function buscarEstaciones(indice, consulta, limite = 8) {
	const q = normalizar(consulta);
	if (!q) return [];
	const terminos = q.split(" ");
	const qInd = String(consulta).trim().toLowerCase();

	const resultados = [];
	for (const e of indice) {
		let puntos = 0;
		if (qInd.length >= 2 && e.indicativo.startsWith(qInd)) {
			puntos = e.indicativo === qInd ? 100 : 60;
		} else {
			let ok = true;
			for (const t of terminos) {
				if (e.palabras.includes(t)) puntos += 15;
				else if (e.palabras.some((p) => p.startsWith(t))) puntos += 10;
				else if (e.nombre.includes(t)) puntos += 4;
				else if (e.provincia.split(" ").some((p) => p.startsWith(t))) puntos += 2;
				else {
					ok = false;
					break;
				}
			}
			if (!ok) continue;
			if (e.nombre.startsWith(q)) puntos += 20;
		}
		resultados.push({ e, puntos });
	}
	resultados.sort(
		(a, b) =>
			b.puntos - a.puntos ||
			a.e.nombre.length - b.e.nombre.length ||
			a.e.nombre.localeCompare(b.e.nombre, "es"),
	);
	return resultados.slice(0, limite).map((r) => r.e.s);
}
