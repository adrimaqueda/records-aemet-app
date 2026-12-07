import { describe, expect, it } from "vitest";
import {
	capWords,
	fmtDate,
	fmtDayMonth,
	fmtProvincia,
	fmtSubida,
	fmtTemp,
	tipoLabel,
} from "#lib/utils/format.js";

describe("capWords", () => {
	it("pasa a minúsculas con inicial mayúscula", () => {
		expect(capWords("MADRID, RETIRO")).toBe("Madrid, Retiro");
	});
	it("pone mayúscula tras apóstrofo, guion, barra y paréntesis", () => {
		expect(capWords("L'ESTARTIT")).toBe("L'Estartit");
		expect(capWords("VITORIA-GASTEIZ")).toBe("Vitoria-Gasteiz");
		expect(capWords("ARABA/ALAVA")).toBe("Araba/Alava");
		expect(capWords("REUS (AEROPUERTO)")).toBe("Reus (Aeropuerto)");
	});
	it("deja en minúscula las partículas dentro del nombre", () => {
		expect(capWords("BARCO DE AVILA")).toBe("Barco de Avila");
		expect(capWords("LEÓN, VIRGEN DEL CAMINO")).toBe("León, Virgen del Camino");
		expect(capWords("LAS PALMAS DE GRAN CANARIA, PL. DE LA FERIA")).toBe(
			"Las Palmas de Gran Canaria, Pl. de la Feria",
		);
		expect(capWords("SAN SEBASTIÁN DE LOS REYES")).toBe("San Sebastián de los Reyes");
		expect(capWords("CASTELL D'ARO")).toBe("Castell d'Aro");
		expect(capWords("ESTERRI D'ÀNEU")).toBe("Esterri d'Àneu");
	});
	it("respeta el artículo que abre un topónimo y el inicio tras una coma", () => {
		expect(capWords("PANTANO EL VADO")).toBe("Pantano El Vado");
		expect(capWords("MADRID, EL GOLOSO")).toBe("Madrid, El Goloso");
		expect(capWords("MURO, S'ALBUFERA")).toBe("Muro, S'Albufera");
		expect(capWords("LA MOLA, MAÓ")).toBe("La Mola, Maó");
		expect(capWords("A CORUÑA")).toBe("A Coruña");
		expect(capWords("SAN CRISTÓBAL DE LA LAGUNA,LLANO DE LOS LOROS")).toBe(
			"San Cristóbal de la Laguna,Llano de los Loros",
		);
	});
});

describe("fmtProvincia", () => {
	it("devuelve el nombre con tildes de las provincias que AEMET da sin ellas", () => {
		expect(fmtProvincia("CORDOBA")).toBe("Córdoba");
		expect(fmtProvincia("LEON")).toBe("León");
		expect(fmtProvincia("ARABA/ALAVA")).toBe("Araba/Álava");
	});
	it("unifica las dos grafías de Baleares y de Santa Cruz de Tenerife", () => {
		expect(fmtProvincia("BALEARES")).toBe("Illes Balears");
		expect(fmtProvincia("ILLES BALEARS")).toBe("Illes Balears");
		expect(fmtProvincia("STA. CRUZ DE TENERIFE")).toBe("Santa Cruz de Tenerife");
		expect(fmtProvincia("SANTA CRUZ DE TENERIFE")).toBe("Santa Cruz de Tenerife");
	});
	it("deja el resto en manos de capWords y tolera valores vacíos", () => {
		expect(fmtProvincia("A CORUÑA")).toBe("A Coruña");
		expect(fmtProvincia("CIUDAD REAL")).toBe("Ciudad Real");
		expect(fmtProvincia(null)).toBe("");
	});
});

describe("temperaturas y fechas", () => {
	it("formatea con coma decimal y raya para los nulos", () => {
		expect(fmtTemp(40.7)).toBe("40,7 °C");
		expect(fmtTemp(35)).toBe("35,0 °C");
		expect(fmtTemp(null)).toBe("—");
	});
	it("describe la subida sobre el récord anterior", () => {
		expect(fmtSubida(40.7, 40.4)).toBe("+0,3 °C sobre 40,4 °C");
	});
	it("describe la bajada de un récord de frío", () => {
		expect(fmtSubida(-5.1, -4)).toBe("1,1 °C por debajo de −4,0 °C");
	});
	it("no desplaza el día: las fechas civiles se leen en UTC", () => {
		expect(fmtDate("2026-06-18")).toBe("18 de junio de 2026");
		expect(fmtDate("2026-01-01")).toBe("1 de enero de 2026");
		expect(fmtDayMonth("2026-06-18")).toBe("18 jun");
	});
	it("etiqueta cada tipo de récord", () => {
		expect(tipoLabel("absoluto-max")).toBe("Récord absoluto de máxima");
		expect(tipoLabel("mensual-min", 8)).toBe("Noche más cálida de agosto");
		expect(tipoLabel("absoluto-frio")).toBe("Récord de noche más fría");
		expect(tipoLabel("mensual-frio", 1)).toBe("Noche más fría de enero");
	});
});
