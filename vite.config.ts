import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
			},
			// Despliegue en Vercel. La app es un SPA que lee los datos por fetch desde
			// HuggingFace en cliente: los shells estáticos (/, /datos, /metodologia) se
			// prerenderizan (ver src/routes/+layout.js) y /estacion/[indicativo] se
			// sirve por función serverless. El runtime se fija a mano porque el
			// adaptador lo deduce de la versión local de Node y aún no admite Node 26.
			adapter: adapter({ runtime: "nodejs24.x" }),
		}),
	],
	// Solo afecta a `vite dev` en local: respeta PORT si está definido; si no, usa
	// el de Vite (5173). En Vercel no aplica (sirve la salida de adapter-vercel).
	server: { port: process.env.PORT ? Number(process.env.PORT) : undefined },
});
