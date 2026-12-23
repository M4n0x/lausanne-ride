cd "$(dirname "$0")/../../.."
VITE_CACHE_DIR=node_modules/.vite-5219 npx vite build --outDir /tmp/props-build --emptyOutDir >/dev/null 2>&1
VITE_CACHE_DIR=node_modules/.vite-5219 nohup npx vite preview --outDir /tmp/props-build --port 5219 --strictPort > /tmp/vite-5219.log 2>&1 &
sleep 2
node tools/shot.mjs --url "http://127.0.0.1:5219/" --views reports/props/w9/views.json --outdir reports/props/w9/ | grep -E "PERF|pageerror|setCamera" | cut -c1-1500
pkill -f "port 5219"; rm -rf /tmp/props-build reports/props/w9/*-setup.png
