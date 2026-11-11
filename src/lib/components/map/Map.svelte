<!--
@component
Map.svelte — mapa MapLibre GL JS con tiles vectoriales de OpenFreeMap. Ocupa
todo su contenedor.

Expone un contexto ("maplibre-map") para que los hijos (<StationsLayer>,
<MapControls>) trabajen sobre la misma instancia; los hijos se montan cuando
el primer estilo ha cargado.

Tema inicial con la prop `theme` (ids en mapThemes.js). A partir de ahí lo
cambia el usuario desde MapControls; con `themeKey`, la elección se recuerda
en el navegador (localStorage) bajo esa clave.

Uso:
<Map longitude={-3.7} latitude={40.2} zoom={5.2} onReady={(m) => (mapRef = m)}>
  <StationsLayer data={geojson} onClick={…} />
</Map>
-->
<script>
	import { setContext, untrack } from "svelte";
	import "maplibre-gl/dist/maplibre-gl.css";
	import { MAP_THEMES, DEFAULT_THEME } from "#lib/utils/mapThemes.js";

	let {
		longitude = -3.7,
		latitude = 40.2,
		zoom = 5.2,
		minZoom = 4,
		maxZoom = 15,
		maxBounds = [
			[-20, 25],
			[10, 48],
		],
		theme = DEFAULT_THEME,
		themeKey = null,
		interactive = true,
		// Control de atribución de MapLibre (esquina inferior derecha). Se puede
		// apagar en minimapas decorativos, donde no cabe; en ese caso la
		// atribución debe aparecer en algún otro sitio de la página.
		attribution = true,
		onReady = null,
		children,
	} = $props();

	const THEME_URLS = Object.fromEntries(MAP_THEMES.map((t) => [t.id, t.url]));

	let map = $state(null);
	let mapReady = $state(false);
	// Estilo que tiene cargado la instancia (no reactivo: solo lo lee el effect).
	let appliedStyleUrl = null;
	// Última vista (props) que se le ha aplicado a la instancia; ídem.
	let appliedView = null;

	// Tema activo. Se inicializa con la prop `theme` y a partir de ahí lo
	// controla el selector de MapControls vía `setTheme` (contexto).
	let currentTheme = $state(untrack(() => temaGuardado(themeKey) ?? theme));

	// localStorage puede no existir o lanzar (ventana privada, datos bloqueados):
	// en ese caso simplemente no se recuerda.
	function temaGuardado(key) {
		if (!key) return null;
		try {
			const id = localStorage.getItem(key);
			return id && THEME_URLS[id] ? id : null;
		} catch {
			return null;
		}
	}
	const styleUrl = $derived(THEME_URLS[currentTheme] ?? THEME_URLS[DEFAULT_THEME]);

	setContext("maplibre-map", {
		getMap: () => map,
		onStyleLoad: (fn) => map?.on("style.load", fn),
		offStyleLoad: (fn) => map?.off("style.load", fn),
		themes: MAP_THEMES,
		get theme() {
			return currentTheme;
		},
		setTheme: (id) => {
			if (!THEME_URLS[id]) return;
			currentTheme = id;
			if (themeKey) {
				try {
					localStorage.setItem(themeKey, id);
				} catch {
					/* sin almacenamiento: no se recuerda */
				}
			}
		},
	});

	/**
	 * Attachment del contenedor del mapa: crea la instancia MapLibre cuando el
	 * <div> se monta y la destruye cuando se desmonta. Usamos `untrack` para
	 * que el attachment NO se re-ejecute al cambiar props (zoom/longitude…);
	 * esas reactividades se manejan con los `$effect` de más abajo.
	 */
	function mapAttachment(node) {
		let mounted = true;
		let instance = null;

		untrack(() => {
			// MapLibre 6 es solo ESM y su worker va en un fichero aparte que por
			// defecto busca junto a su propio módulo; al empaquetarlo, esa ruta
			// deja de existir. `?url` hace que Vite publique el worker como asset
			// y `setWorkerUrl` le dice a MapLibre dónde ha quedado.
			Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl-worker.mjs?url")])
				.then(([{ Map: MaplibreMap, setWorkerUrl }, { default: workerUrl }]) => {
					if (!mounted) return;
					setWorkerUrl(workerUrl);
					instance = new MaplibreMap({
						// MapLibre mezcla opciones con Object.assign, así que la clave
						// solo puede aparecer cuando queremos apagar el control: pasarla
						// como `undefined` pisaría el valor por defecto.
						...(attribution ? {} : { attributionControl: false }),
						container: node,
						style: styleUrl,
						center: [longitude, latitude],
						zoom,
						minZoom,
						maxZoom,
						maxBounds,
						interactive,
					});
					instance.on("style.load", () => {
						if (mounted) mapReady = true;
					});
					map = instance;
					appliedStyleUrl = styleUrl;
					appliedView = { longitude, latitude, zoom };
					onReady?.(instance);
				})
				.catch((err) => {
					console.error("Map: failed to load maplibre-gl", err);
				});
		});

		return () => {
			mounted = false;
			instance?.remove();
			map = null;
			mapReady = false;
		};
	}

	// Cambios reactivos de centro/zoom. Solo reacciona a un cambio de las PROPS
	// respecto a la última vista aplicada, no a dónde esté la cámara: si se
	// comparase con la cámara, el primer pase (al crearse la instancia) desharía
	// cualquier movimiento hecho en `onReady` y devolvería el mapa a la vista
	// inicial.
	$effect(() => {
		const view = { longitude, latitude, zoom };
		if (!map || !appliedView) return;
		if (
			view.longitude === appliedView.longitude &&
			view.latitude === appliedView.latitude &&
			view.zoom === appliedView.zoom
		)
			return;
		appliedView = view;
		map.flyTo({ center: [longitude, latitude], zoom, essential: true });
	});

	// Cambio reactivo de tema. NO tocamos `mapReady`: así los hijos (capas de
	// estaciones y la botonera) no se desmontan durante la transición. MapLibre
	// vacía el estilo y, al disparar `style.load`, cada capa se re-registra por
	// su cuenta a través de `ctx.onStyleLoad`.
	$effect(() => {
		const url = styleUrl;
		if (!map || url === appliedStyleUrl) return;
		appliedStyleUrl = url;
		map.setStyle(url);
	});
</script>

<div
	class="map"
	{@attach mapAttachment}
	role={interactive ? "application" : "img"}
	aria-label={interactive ? "Mapa interactivo de estaciones" : "Mapa de situación"}
></div>

{#if mapReady && children}
	{@render children()}
{/if}

<style>
	.map {
		width: 100%;
		height: 100%;
	}
</style>
