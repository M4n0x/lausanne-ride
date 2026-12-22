pkill -f "vite.nohmr.config.js --port 5251"; sleep 1
cd "$(dirname "$0")/../.."
(VITE_CACHE_DIR=node_modules/.vite-5251 npx vite --config reports/post/vite.nohmr.config.js --port 5251 --strictPort > /tmp/vite-5251.log 2>&1 &); sleep 3
