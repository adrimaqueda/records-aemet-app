import { describe, expect, it } from "vitest";
import {
	ageDurationLabel,
	ageLongLabel,
	daysSince,
	fechaCivil,
	relativeFromNow,
} from "#lib/utils/age.js";

describe("fechaCivil", () => {
	it("da el día de España, no el de UTC", () => {
		// 23:30 UTC del 18 de junio = 01:30 del 19 en la península (CEST).
		expect(fechaCivil(new Date("2026-06-18T23:30:00Z"))).toBe("2026-06-19");
		// 22:30 UTC del 31 de diciembre = 23:30 del 31 en la península (CET).
		expect(fechaCivil(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12-31");
		expect(fechaCivil(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
	});
});

describe("daysSince", () => {
	it("cuenta días de calendario entre dos fechas civiles", () => {
		expect(daysSince("2026-06-18", "2026-06-18")).toBe(0);
		expect(daysSince("2026-06-17", "2026-06-18")).toBe(1);
		expect(daysSince("2025-06-18", "2026-06-18")).toBe(365);
	});
	it("pasada la medianoche española, lo de ayer ya es de ayer", () => {
		const madrugada = fechaCivil(new Date("2026-06-18T22:30:00Z")); // 00:30 del 19
		expect(daysSince("2026-06-18", madrugada)).toBe(1);
	});
	it("no se desajusta con el cambio de hora", () => {
		expect(daysSince("2026-03-28", "2026-03-30")).toBe(2);
		expect(daysSince("2026-10-24", "2026-10-26")).toBe(2);
	});
	it("nunca es negativo y devuelve null sin fecha", () => {
		expect(daysSince("2026-06-20", "2026-06-18")).toBe(0);
		expect(daysSince(null)).toBeNull();
		expect(daysSince(undefined, "2026-06-18")).toBeNull();
	});
});

describe("etiquetas de antigüedad", () => {
	it("usa días, meses o años según la distancia", () => {
		expect(ageDurationLabel(0)).toBe("el mismo día");
		expect(ageDurationLabel(1)).toBe("1 día");
		expect(ageDurationLabel(59)).toBe("59 días");
		expect(ageDurationLabel(60)).toBe("2 meses");
		expect(ageDurationLabel(730)).toBe("2 años");
	});
	it("habla de hoy y ayer en la etiqueta larga", () => {
		expect(ageLongLabel(0)).toBe("hoy");
		expect(ageLongLabel(1)).toBe("ayer");
		expect(ageLongLabel(3)).toBe("hace 3 días");
		expect(ageLongLabel(null)).toBe("");
	});
	it("cuenta horas y luego días desde un instante", () => {
		const ref = new Date("2026-06-18T12:00:00+02:00");
		expect(relativeFromNow("2026-06-18T11:30:00+02:00", ref)).toBe("hace menos de una hora");
		expect(relativeFromNow("2026-06-18T09:00:00+02:00", ref)).toBe("hace 3 horas");
		expect(relativeFromNow("2026-06-16T09:00:00+02:00", ref)).toBe("hace 2 días");
		expect(relativeFromNow("no es una fecha", ref)).toBe("");
	});
});
