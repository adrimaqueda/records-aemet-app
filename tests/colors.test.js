import { describe, expect, it } from "vitest";
import { highlightPx } from "#lib/og/card.js";
import { proyectar } from "#lib/geo/siluetas.js";
import {
	buildMapboxColorExpr,
	COLOR_FRIO,
	COLOR_MAX,
	COLOR_MIN,
	colorForDays,
	STOPS,
} from "#lib/utils/colors.js";

describe("colores", () => {
	it("devuelve el color exacto de cada parada y el gris final sin récord", () => {
		expect(colorForDays("max", 0)).toBe("hsl(10 95.0% 50.0%)");
		expect(colorForDays("min", 0)).toBe("hsl(35 95.0% 52.0%)");
		expect(colorForDays("frio", 0)).toBe("hsl(210 92.0% 50.0%)");
		expect(colorForDays("max", null)).toBe("hsl(0 0.0% 85.0%)");
		expect(colorForDays("frio", null)).toBe(colorForDays("max", null));
		expect(colorForDays("max", 99999)).toBe(colorForDays("max", null));
	});
	it("interpola entre paradas", () => {
		// A mitad de camino entre el día 30 (S 80, L 55) y el 90 (S 40, L 65).
		expect(colorForDays("max", 60)).toBe("hsl(10 60.0% 60.0%)");
	});
	it.each(["max", "min", "frio"])(
		"genera para MapLibre los mismos colores que colorForDays (%s)",
		(fam) => {
			const expr = buildMapboxColorExpr(STOPS[fam]);
			expect(expr.slice(0, 3)).toEqual(["interpolate", ["linear"], ["get", "daysSinceRecord"]]);
			for (let i = 3; i < expr.length; i += 2) {
				expect(expr[i + 1]).toBe(colorForDays(fam, expr[i]));
			}
		},
	);
	it("mantiene en hex el color plano de cada familia", () => {
		expect(COLOR_MAX).toMatch(/^#[0-9a-f]{6}$/);
		expect(COLOR_MIN).toMatch(/^#[0-9a-f]{6}$/);
		expect(COLOR_FRIO).toMatch(/^#[0-9a-f]{6}$/);
	});
});

describe("proyección de las siluetas", () => {
	it("separa Canarias de la península", () => {
		expect(proyectar(40.41, -3.68).zona).toBe("peninsula"); // Madrid
		expect(proyectar(39.55, 2.74).zona).toBe("peninsula"); // Palma
		expect(proyectar(28.46, -16.26).zona).toBe("canarias"); // Santa Cruz de Tenerife
	});
	it("coloca los puntos dentro del lienzo de la tarjeta OG", () => {
		for (const [lat, lon] of [
			[40.41, -3.68],
			[43.37, -8.42],
			[28.46, -16.26],
			[27.82, -17.89],
		]) {
			const { x, y } = highlightPx(lat, lon);
			expect(x).toBeGreaterThan(600);
			expect(x).toBeLessThan(1200);
			expect(y).toBeGreaterThan(0);
			expect(y).toBeLessThan(630);
		}
	});
});
