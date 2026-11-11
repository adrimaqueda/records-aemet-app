// Edad de un récord: utilidades para etiquetas y comparaciones temporales.

import { createSubscriber } from "svelte/reactivity";

const MS_PER_DAY = 24 * 3600 * 1000;

// Las fechas del dataset son días civiles en España (hora peninsular), así que
// «hoy» también se toma allí y no en UTC ni en la zona del lector: en UTC, un
// récord de ayer seguía saliendo como «hoy» hasta las 2 de la madrugada.
const fechaEnEspana = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Europe/Madrid",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

/** Fecha civil en España de un instante, "yyyy-mm-dd". */
export const fechaCivil = (instante = new Date()) => fechaEnEspana.format(instante);

// Reloj reactivo: quien lea `hoy()` o `ahora()` dentro de un $derived, un
// $effect o la plantilla se recalcula solo cuando cambia el minuto (y, con
// `hoy()`, solo si además cambió el día). Fuera de un contexto reactivo —o en
// servidor— no se suscribe a nada y devuelve el valor del momento.
const alCambiar = (clave) =>
	createSubscriber((update) => {
		let previa = clave();
		const id = setInterval(() => {
			const actual = clave();
			if (actual !== previa) update();
			previa = actual;
		}, 30_000);
		return () => clearInterval(id);
	});
const cadaDia = alCambiar(fechaCivil);
const cadaMinuto = alCambiar(() => Math.floor(Date.now() / 60_000));

/** Fecha civil de hoy en España, "yyyy-mm-dd". Reactiva: cambia a medianoche. */
export function hoy() {
	cadaDia();
	return fechaCivil();
}

/** Instante actual. Reactivo con resolución de un minuto. */
export function ahora() {
	cadaMinuto();
	return new Date();
}

/**
 * Días de calendario entre una fecha (ISO yyyy-mm-dd) y `ref`, otra fecha civil
 * (por defecto, hoy en España). 0 si es el mismo día; nunca negativo.
 */
export function daysSince(fecha, ref = hoy()) {
	if (!fecha) return null;
	// Ambas son fechas civiles: restarlas como medianoches UTC da días exactos.
	const days = Math.round((Date.parse(ref) - Date.parse(fecha.slice(0, 10))) / MS_PER_DAY);
	return Math.max(0, days);
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Duración pura entre dos eventos: "1 día" / "5 días" / "2 meses" / "3 años".
 * Útil para construir frases tipo "X después" o "X antes" sin mezclar
 * referencias absolutas como "ayer" u "hoy".
 */
export function ageDurationLabel(days) {
	if (days == null) return "";
	if (days === 0) return "el mismo día";
	if (days < 60) return plural(days, "día", "días");
	if (days < 730) return plural(Math.round(days / 30), "mes", "meses");
	return plural(Math.round(days / 365), "año", "años");
}

/** Etiqueta larga "hoy" / "ayer" / "hace 3 días" / "hace 5 meses" / "hace 12 años". */
export function ageLongLabel(days) {
	if (days == null) return "";
	if (days < 2) return days === 0 ? "hoy" : "ayer";
	return `hace ${ageDurationLabel(days)}`;
}

/**
 * Etiqueta relativa para un instante ISO con hora (p. ej. la fecha de
 * actualización del dataset, "2026-06-18T09:38:39+02:00"). Cuenta en horas
 * si hace menos de un día, y en días a partir de ahí: "hace 3 horas" /
 * "hace 2 días". Reactiva: se pone al día sola con el paso de los minutos.
 */
export function relativeFromNow(iso, ref = ahora()) {
	if (!iso) return "";
	const ms = ref.getTime() - new Date(iso).getTime();
	if (Number.isNaN(ms)) return "";
	const hours = Math.floor(Math.max(0, ms) / (3600 * 1000));
	if (hours < 1) return "hace menos de una hora";
	if (hours < 24) return `hace ${plural(hours, "hora", "horas")}`;
	return `hace ${plural(Math.floor(hours / 24), "día", "días")}`;
}
