import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative assets work both locally and under the repository's Pages path.
export default defineConfig({ base: './', plugins: [react()] });
