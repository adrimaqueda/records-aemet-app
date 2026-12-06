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
		expect(capWords("CASTELL D'ARO")).toBe("Castell D'Aro");
		expect(capWords("VITORIA-GASTEIZ")).toBe("Vitoria-Gasteiz");
		expect(capWords("ARABA/ALAVA")).toBe("Araba/Alava");
		expect(capWords("REUS (AEROPUERTO)")).toBe("Reus (Aeropuerto)");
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
