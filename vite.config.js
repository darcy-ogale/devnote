import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { configProblem, settingsFrom } from './src/backend/config.js';

export default defineConfig(({ mode }) => {
  // The key is published with the app, so a wrong one, above all a secret one, must stop the build.
  const problem = configProblem(settingsFrom(loadEnv(mode, process.cwd())));
  if (problem) throw new Error(problem);
  return {
    // Relative paths work at the top of a site and inside a folder, as on GitHub Pages.
    base: './',
    plugins: [react()],
    server: { port: 5173, strictPort: true },
  };
});
