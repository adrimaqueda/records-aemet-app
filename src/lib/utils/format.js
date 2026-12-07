export const MESES = [
	"",
	"enero",
	"febrero",
	"marzo",
	"abril",
	"mayo",
	"junio",
	"julio",
	"agosto",
	"septiembre",
	"octubre",
	"noviembre",
	"diciembre",
];

/** Número con 1 decimal en formato español: 23.5 → "23,5"; −10.1 → "−10,1",
 *  con el signo menos tipográfico (U+2212) y no el guion, que en las cifras
 *  grandes de los récords de frío se ve corto y desalineado. */
export function fmtNum(v) {
	return v
		.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
		.replace("-", "−");
}

export function fmtTemp(v) {
	return v == null ? "—" : `${fmtNum(v)} °C`;
}

/** Mejora de un récord sobre el anterior: "+0,3 °C sobre 40,4 °C" cuando sube;
 *  "1,1 °C por debajo de −4,0 °C" cuando baja (récords de frío). */
export function fmtSubida(valor, anterior) {
	const d = valor - anterior;
	if (d < 0) return `${fmtTemp(-d)} por debajo de ${fmtTemp(anterior)}`;
	return `+${fmtTemp(d)} sobre ${fmtTemp(anterior)}`;
}

// Las fechas del dataset son civiles (yyyy-mm-dd); new Date() las interpreta como
// medianoche UTC. Formateamos también en UTC para que un lector en otra zona
// horaria (p. ej. América) no vea el día anterior.
const dateFormat = (opts) => {
	const f = new Intl.DateTimeFormat("es-ES", { ...opts, timeZone: "UTC" });
	return (s) => f.format(new Date(s));
};

/** "2026-06-18" → "18 de junio de 2026". */
export const fmtDate = dateFormat({ day: "numeric", month: "long", year: "numeric" });
/** "2026-06-18" → "18 jun 2026". */
export const fmtDateShort = dateFormat({ day: "numeric", month: "short", year: "numeric" });
/** "2026-06-18" → "18 jun". */
export const fmtDayMonth = dateFormat({ day: "numeric", month: "short" });

// Partículas que van en minúscula dentro de un nombre («Barco de Ávila»,
// «Pl. de la Feria»). Los artículos solo detrás de «de»/«del»: al empezar un
// topónimo van en mayúscula («Pantano El Vado», «Madrid, El Goloso»).
const PARTICULAS = new Set(["de", "del", "y", "do", "da", "dos", "das"]);
const ARTICULOS = new Set(["el", "la", "los", "las"]);

/** "MADRID, RETIRO" → "Madrid, Retiro"; "BARCO DE AVILA" → "Barco de Avila";
 *  "CASTELL D'ARO" → "Castell d'Aro". Las partículas van en minúscula salvo al
 *  empezar el nombre o tras una coma. */
export function capWords(s) {
	const palabras = String(s)
		.toLowerCase()
		.replace(/(^|[\s/(.,'’-])\p{L}/gu, (c) => c.toUpperCase())
		.split(" ");
	return palabras
		.map((w, i) => {
			const prev = palabras[i - 1];
			// Primera palabra del nombre o de un tramo tras coma: se queda como está.
			if (!prev || prev.endsWith(",")) return w;
			const low = w.toLowerCase();
			if (PARTICULAS.has(low)) return low;
			if (ARTICULOS.has(low) && /^del?$/i.test(prev)) return low;
			// Elisión catalana: «d'Aro», «d'Empúries».
			if (/^d['’]\p{L}/iu.test(w)) return "d" + w.slice(1);
			return w;
		})
		.join(" ");
}

// AEMET da las provincias en mayúsculas y sin tildes, y dos de ellas con dos
// grafías. Aquí van solo las que capWords no deja bien; son los mismos nombres
// que publica el pipeline en los grupos de stats.json.
const PROVINCIAS = {
	ALMERIA: "Almería",
	"ARABA/ALAVA": "Araba/Álava",
	AVILA: "Ávila",
	BALEARES: "Illes Balears",
	CACERES: "Cáceres",
	CADIZ: "Cádiz",
	CASTELLON: "Castellón",
	CORDOBA: "Córdoba",
	JAEN: "Jaén",
	LEON: "León",
	MALAGA: "Málaga",
	"SANTA CRUZ DE TENERIFE": "Santa Cruz de Tenerife",
	"STA. CRUZ DE TENERIFE": "Santa Cruz de Tenerife",
};

/** Nombre presentable de una provincia de AEMET: "CORDOBA" → "Córdoba". */
export function fmtProvincia(p) {
	if (!p) return "";
	return PROVINCIAS[String(p).trim().toUpperCase()] ?? capWords(p);
}

export function tipoLabel(tipo, mes) {
	if (tipo === "absoluto-max") return "Récord absoluto de máxima";
	if (tipo === "absoluto-min") return "Récord de noche más cálida";
	if (tipo === "mensual-max") return `Récord de máxima de ${MESES[mes ?? 0]}`;
	if (tipo === "mensual-min") return `Noche más cálida de ${MESES[mes ?? 0]}`;
	if (tipo === "absoluto-frio") return "Récord de noche más fría";
	if (tipo === "mensual-frio") return `Noche más fría de ${MESES[mes ?? 0]}`;
	return tipo;
}
