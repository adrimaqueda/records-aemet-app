// Utilidades de récords por estación compartidas entre el mapa, la ficha de
// estación y /datos.

import { FAMILIAS, FAMILIA_TIPOS } from "./data.js";

/**
 * Devuelve el último récord BATIDO de una familia ("max", "min" o "frio"), absoluto o
 * mensual: el evento más reciente de `eventos` que superó una marca anterior.
 * Empata a favor del absoluto (cuando un mismo día bate ambos).
 *
 * Las marcas iniciales (las que la estación fija durante su primer año, o al
 * reanudarse tras un parón largo; llegan sin `valorAnterior`) no cuentan como
 * batidas, igual que en `ultimoPorTipo` del catálogo. Así el panel y la ficha
 * dicen lo mismo que el punto del mapa: antes se miraban los récords vigentes
 * (`vigentes` y `mensuales`, que sí incluyen esas marcas) y una estación sin
 * récords batidos salía en gris en el mapa pero con «último récord» en su panel.
 *
 * @param {any} d  detalle de estación (stations/<indicativo>.json).
 * @param {"max"|"min"|"frio"} fam  familia de récord.
 */
export function latestInFamily(d, fam) {
	let best = null;
	for (const e of d.eventos ?? []) {
		if (e.valorAnterior == null || !e.tipo.endsWith(`-${fam}`)) continue;
		// Las fechas son ISO (yyyy-mm-dd): el orden lexicográfico es el cronológico.
		if (
			!best ||
			e.fecha > best.fecha ||
			(e.fecha === best.fecha && e.tipo.startsWith("absoluto") && !best.tipo.startsWith("absoluto"))
		)
			best = e;
	}
	return best;
}

// ---------------------------------------------------------------------------
// Récords VIGENTES por año (usado por el filtro de año del mapa y por la vista
// "Vigentes" de /datos).
//
// `stations.json` trae, por estación, `ultimoPorTipo`: el último récord batido
// de cada tipo (absolutoMax, mensualMax, absolutoMin, mensualMin, absolutoFrio,
// mensualFrio), que es además
// el vigente salvo que la marca siga siendo la inicial de la estación (las del
// primer año no cuentan como batidas y ahí el campo llega a null). No trae los
// 12 mensuales vigentes —eso vive en stations/<indicativo>.json, un fetch por
// estación—, así que la unidad que podemos contar de forma exacta para toda la
// red es la ESTACIÓN: el año de su récord vigente más reciente por familia.
// Por eso mapa y gráfica hablan de "estaciones cuyo récord actual es de X".
// ---------------------------------------------------------------------------

const anioDe = (fecha) => +fecha.slice(0, 4);

/**
 * Último récord vigente de una familia para una fila de `stations.json`,
 * comparando el absoluto con el mensual y quedándose con el más reciente
 * (empate a favor del absoluto). Equivale a `latestInFamily` pero sobre el
 * catálogo ligero en vez del detalle completo.
 *
 * @param {any} s  fila de stations.json.
 * @param {"max"|"min"|"frio"} fam
 * @returns {{fecha: string, valor: number, provisional?: boolean, esAbsoluto: boolean} | null}
 */
export function ultimoVigenteEnFamilia(s, fam) {
	const { absoluto, mensual } = FAMILIA_TIPOS[fam];
	const a = s.ultimoPorTipo?.[absoluto];
	const m = s.ultimoPorTipo?.[mensual];
	if (a && (!m || a.fecha >= m.fecha)) return { ...a, esAbsoluto: true };
	return m ? { ...m, esAbsoluto: false } : null;
}

/** Año del récord vigente más reciente de la familia, o null si no hay. */
export function anioDeVigente(s, fam) {
	const u = ultimoVigenteEnFamilia(s, fam);
	return u ? anioDe(u.fecha) : null;
}

/**
 * Cuántos de los récords vigentes conocidos de la familia (el absoluto y el
 * mensual más reciente) están fechados en `anio`. Sirve para el badge "×2" del
 * listado: 2 = ese año la estación fijó tanto su absoluto como su mensual.
 */
export function vigentesEnAnio(s, fam, anio) {
	const { absoluto, mensual } = FAMILIA_TIPOS[fam];
	return [absoluto, mensual].filter((k) => {
		const r = s.ultimoPorTipo?.[k];
		return r && anioDe(r.fecha) === anio;
	}).length;
}

/**
 * Filas para la gráfica de /datos: por año, cuántas estaciones tienen ahí su
 * récord vigente más reciente de cada familia. Rellena todos los años del
 * rango (incluidos los que quedan a cero) para que el eje no tenga saltos.
 *
 * @param {any[]} stations  estaciones del ámbito (red completa o provincia).
 * @param {number|null} anioMax  último año del dataset, para que la serie llegue
 *        hasta hoy aunque el año en curso aún no tenga récords.
 */
export function vigentesPorAnio(stations, anioMax = null) {
	const porAnio = new Map();
	for (const s of stations) {
		for (const fam of FAMILIAS) {
			const y = anioDeVigente(s, fam);
			if (y == null) continue;
			if (!porAnio.has(y)) porAnio.set(y, { max: 0, min: 0, frio: 0 });
			porAnio.get(y)[fam]++;
		}
	}
	if (porAnio.size === 0) return [];

	const years = [...porAnio.keys()];
	const y0 = Math.min(...years);
	const y1 = Math.max(anioMax ?? -Infinity, ...years);
	// Denominador del tooltip: estaciones del ámbito.
	const total = stations.length;
	const out = [];
	for (let y = y0; y <= y1; y++) {
		const c = porAnio.get(y) ?? { max: 0, min: 0, frio: 0 };
		out.push({
			label: String(y),
			labelLong: `Año ${y}`,
			recordsMax: c.max,
			recordsMin: c.min,
			recordsFrio: c.frio,
			estacionesConDatos: total,
			pctMax: (c.max / total) * 100,
			pctMin: (c.min / total) * 100,
			pctFrio: (c.frio / total) * 100,
		});
	}
	return out;
}
