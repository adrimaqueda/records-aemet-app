import { describe, expect, it } from "vitest";
import {
	latestInFamily,
	ultimoVigenteEnFamilia,
	vigentesEnAnio,
	vigentesPorAnio,
} from "#lib/data/records.js";

const ev = (fecha, tipo, valor, valorAnterior, mes = null) => ({
	fecha,
	tipo,
	mes,
	valor,
	valorAnterior,
});

describe("latestInFamily", () => {
	it("devuelve el evento batido más reciente de la familia", () => {
		const d = {
			eventos: [
				ev("2026-09-06", "mensual-max", 33.1, 32.0, 9),
				ev("2026-08-11", "absoluto-min", 24.5, 24.1),
				ev("2023-08-23", "absoluto-max", 40.2, 39.8),
			],
		};
		expect(latestInFamily(d, "max")).toMatchObject({ fecha: "2026-09-06", tipo: "mensual-max" });
		expect(latestInFamily(d, "min")).toMatchObject({ fecha: "2026-08-11", tipo: "absoluto-min" });
	});
	it("ignora las marcas iniciales (sin valor anterior)", () => {
		const d = {
			eventos: [
				ev("2024-07-01", "mensual-max", 35.0, null, 7),
				ev("2023-08-23", "absoluto-max", 40.2, 39.8),
				ev("2009-07-23", "absoluto-min", 22.0, null),
			],
		};
		expect(latestInFamily(d, "max")).toMatchObject({ fecha: "2023-08-23" });
		expect(latestInFamily(d, "min")).toBeNull();
	});
	it("empata a favor del absoluto cuando un mismo día bate los dos", () => {
		const d = {
			eventos: [
				ev("2026-07-10", "mensual-max", 41.0, 40.0, 7),
				ev("2026-07-10", "absoluto-max", 41.0, 40.5),
			],
		};
		expect(latestInFamily(d, "max").tipo).toBe("absoluto-max");
		expect(latestInFamily({ eventos: [...d.eventos].reverse() }, "max").tipo).toBe("absoluto-max");
	});
	it("tolera una estación sin eventos", () => {
		expect(latestInFamily({ eventos: [] }, "max")).toBeNull();
		expect(latestInFamily({}, "min")).toBeNull();
	});
});

const fila = (ultimoPorTipo) => ({ ultimoPorTipo });

describe("catálogo (stations.json)", () => {
	const s = fila({
		absolutoMax: { fecha: "2023-08-23", valor: 40.2 },
		mensualMax: { fecha: "2026-05-28", valor: 35, mes: 5 },
		absolutoMin: { fecha: "2026-08-11", valor: 24.5 },
		mensualMin: { fecha: "2026-08-11", valor: 24.5, mes: 8 },
		absolutoFrio: { fecha: "2012-02-03", valor: -5.9 },
		mensualFrio: { fecha: "2024-07-04", valor: 12.3, mes: 7 },
	});

	it("se queda con el más reciente y, en empate, con el absoluto", () => {
		expect(ultimoVigenteEnFamilia(s, "max")).toMatchObject({
			fecha: "2026-05-28",
			esAbsoluto: false,
		});
		expect(ultimoVigenteEnFamilia(s, "min")).toMatchObject({
			fecha: "2026-08-11",
			esAbsoluto: true,
		});
	});
	it("devuelve null si la familia no tiene récords batidos", () => {
		expect(ultimoVigenteEnFamilia(fila({ absolutoMax: null, mensualMax: null }), "max")).toBeNull();
		expect(ultimoVigenteEnFamilia({}, "max")).toBeNull();
	});
	it("coincide con latestInFamily sobre los mismos eventos", () => {
		const d = {
			eventos: [
				ev("2026-08-11", "absoluto-min", 24.5, 24.1),
				ev("2026-08-11", "mensual-min", 24.5, 24.1, 8),
				ev("2026-05-28", "mensual-max", 35, 34.2, 5),
				ev("2023-08-23", "absoluto-max", 40.2, 39.8),
				ev("2024-07-04", "mensual-frio", 12.3, 12.8, 7),
				ev("2012-02-03", "absoluto-frio", -5.9, -5.2),
			],
		};
		for (const fam of ["max", "min", "frio"]) {
			const cat = ultimoVigenteEnFamilia(s, fam);
			const det = latestInFamily(d, fam);
			expect(det.fecha).toBe(cat.fecha);
			expect(det.tipo.startsWith("absoluto")).toBe(cat.esAbsoluto);
		}
	});
	it("cuenta cuántos récords de la familia son del año", () => {
		expect(vigentesEnAnio(s, "min", 2026)).toBe(2);
		expect(vigentesEnAnio(s, "max", 2026)).toBe(1);
		expect(vigentesEnAnio(s, "max", 2020)).toBe(0);
	});
	it("agrega por año rellenando los huecos hasta el último año", () => {
		const filas = vigentesPorAnio(
			[s, fila({ absolutoMax: { fecha: "2024-07-01", valor: 39 } })],
			2027,
		);
		expect(filas.map((f) => f.label)).toEqual(["2024", "2025", "2026", "2027"]);
		expect(filas[0]).toMatchObject({ recordsMax: 1, recordsMin: 0, pctMax: 50 });
		expect(filas[0]).toMatchObject({ recordsFrio: 1, pctFrio: 50 });
		expect(filas[2]).toMatchObject({ recordsMax: 1, recordsMin: 1, recordsFrio: 0 });
		expect(filas[3]).toMatchObject({ recordsMax: 0, recordsMin: 0 });
		expect(vigentesPorAnio([])).toEqual([]);
	});
});
