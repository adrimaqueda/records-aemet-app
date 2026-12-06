import { describe, expect, it } from "vitest";
import { buscarEstaciones, indiceEstaciones } from "#lib/data/buscar.js";

const st = (indicativo, nombre, provincia) => ({ indicativo, nombre, provincia });
const indice = indiceEstaciones([
	st("3195", "MADRID, RETIRO", "MADRID"),
	st("3129", "MADRID AEROPUERTO", "MADRID"),
	st("4067", "MADRIDEJOS", "TOLEDO"),
	st("9501X", "VALMADRID", "ZARAGOZA"),
	st("3469A", "CÁCERES", "CACERES"),
	st("5783", "SEVILLA AEROPUERTO", "SEVILLA"),
]);
const nombres = (q) => buscarEstaciones(indice, q).map((s) => s.nombre);

describe("buscarEstaciones", () => {
	it("ignora tildes y mayúsculas", () => {
		expect(nombres("caceres")).toEqual(["CÁCERES"]);
		expect(nombres("CÁCERES")).toEqual(["CÁCERES"]);
	});

	it("prefiere la palabra entera y el nombre que empieza por la consulta", () => {
		expect(nombres("madrid")).toEqual([
			"MADRID, RETIRO",
			"MADRID AEROPUERTO",
			"MADRIDEJOS",
			"VALMADRID",
		]);
	});

	it("exige todas las palabras, en cualquier orden", () => {
		expect(nombres("retiro madrid")).toEqual(["MADRID, RETIRO"]);
		expect(nombres("aeropuerto sev")).toEqual(["SEVILLA AEROPUERTO"]);
	});

	it("busca por provincia", () => {
		expect(nombres("toledo")).toEqual(["MADRIDEJOS"]);
	});

	it("busca por indicativo", () => {
		expect(nombres("3195")).toEqual(["MADRID, RETIRO"]);
		expect(nombres("9501x")).toEqual(["VALMADRID"]);
	});

	it("no devuelve nada con la consulta vacía", () => {
		expect(nombres("  ")).toEqual([]);
	});
});
