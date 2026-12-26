import { defineConfig } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';

/** Lets tools/bake.html save its finished stills into public/stills. Dev server only. */
const stills = {
	name: 'stills',
	apply: 'serve',
	configureServer(server) {
		server.middlewares.use('/__still', async (req, res) => {
			const name = new URL(req.url, 'http://x').searchParams.get('name') || '';
			if (req.method !== 'POST' || !/^[a-z0-9-]+$/.test(name)) return (res.statusCode = 400), res.end();
			const parts = [];
			for await (const c of req) parts.push(c);
			await mkdir('public/stills', { recursive: true });
			await writeFile(`public/stills/${name}.webp`, Buffer.concat(parts));
			res.end('ok');
		});
	},
};
export default defineConfig({ plugins: [stills], build: { chunkSizeWarningLimit: 900, assetsInlineLimit: 0 }, server: { watch: { ignored: ['**/public/stills/**', '**/*.mp4'] } } });
