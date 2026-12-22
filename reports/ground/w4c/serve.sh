#!/bin/sh
# Snapshot build + preview on 5222 (dev-server HMR reloads from other agents' edits break shot runs).
pkill -f "vite preview --port 5222" 2>/dev/null
VITE_CACHE_DIR=node_modules/.vite-5222 npx vite build --outDir /tmp/w4c-dist --emptyOutDir > /tmp/w4c-build.log 2>&1 || { tail -20 /tmp/w4c-build.log; exit 1; }
nohup npx vite preview --outDir /tmp/w4c-dist --port 5222 --strictPort > /tmp/vite-5222.log 2>&1 &
sleep 2
