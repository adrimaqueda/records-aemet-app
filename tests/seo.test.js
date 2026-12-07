import { describe, expect, it } from "vitest";
import { stationMeta } from "#lib/seo.js";

const st = (extra) => ({
	nombre: "MADRID, RETIRO",
	provincia: "MADRID",
	datosDesde: "1920-01-01",
	vigentes: {
		absolutoMax: { fecha: "2019-06-28", valor: 40.7 },
		absolutoMin: { fecha: "2022-07-14", valor: 26.2 },
		absolutoFrio: { fecha: "1945-01-16", valor: -10.1 },
	},
	...extra,
});

describe("stationMeta", () => {
	it("no repite la provincia si ya va en el nombre", () => {
		expect(stationMeta(st()).title).toBe(
			"Récords de temperatura en Madrid, Retiro · Estación de AEMET",
		);
	});
	it("compara nombre y provincia sin tildes", () => {
		const conTilde = stationMeta(st({ nombre: "CÓRDOBA AEROPUERTO", provincia: "CORDOBA" }));
		expect(conTilde.title).toContain("en Córdoba Aeropuerto ·");
		const sinTilde = stationMeta(st({ nombre: "LEON, VIRGEN DEL CAMINO", provincia: "LEON" }));
		expect(sinTilde.title).toContain("en Leon, Virgen del Camino ·");
	});
	it("añade la provincia, con su nombre presentable, cuando aporta", () => {
		const m = stationMeta(st({ nombre: "CASTELL D'ARO", provincia: "GIRONA" }));
		expect(m.title).toContain("en Castell d'Aro (Girona) ·");
		expect(stationMeta(st({ nombre: "LA RAMBLA", provincia: "CORDOBA" })).title).toContain(
			"en La Rambla (Córdoba) ·",
		);
	});
	it("resume los récords vigentes y el inicio de la serie en la descripción", () => {
		const { description } = stationMeta(st());
		expect(description).toContain(
			"día más caluroso 40,7 °C, noche más cálida 26,2 °C, noche más fría −10,1 °C.",
		);
		expect(description).toContain("Serie de AEMET desde 1920.");
	});
	it("no rompe con una estación sin récords ni provincia", () => {
		const m = stationMeta({ nombre: "ESTACION NUEVA" });
		expect(m.title).toBe("Récords de temperatura en Estacion Nueva · Estación de AEMET");
		expect(m.description).not.toContain("undefined");
	});
});
