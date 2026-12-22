// Post agent's test server: same as vite.config.js but no HMR / live reload (other agents edit files all the time).
import { defineConfig, mergeConfig } from 'vite';
import base from '../../vite.config.js';
export default mergeConfig(base, defineConfig({ root: process.cwd(), server: { hmr: false, watch: null } }));
