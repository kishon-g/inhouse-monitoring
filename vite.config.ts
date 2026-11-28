import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { resolveAppVersion } from "./src/lib/app-version";

const appVersion = resolveAppVersion();

const config = defineConfig({
	resolve: { tsconfigPaths: true },
	define: {
		__APP_VERSION__: JSON.stringify(appVersion),
	},
	plugins: [
		devtools(),
		nitro(),
		tailwindcss(),
		tanstackStart({
			router: {
				routeFileIgnorePattern: "\\.(test|spec)\\.(ts|tsx|js|jsx)$",
			},
		}),
		viteReact(),
	],
});

export default config;
