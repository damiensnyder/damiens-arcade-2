import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	// Mutant Manager's loads the tables it needs one at a time
	worker: { format: 'es' },
	server: {
		proxy: {
			'/ws': {
				target: 'ws://localhost:3001',
				ws: true
			}
		}
	}
});
