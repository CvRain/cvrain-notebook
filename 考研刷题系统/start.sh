#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

PORT="${1:-${PORT:-8765}}"

if [ ! -d "node_modules" ]; then
  echo "📦 首次运行，正在安装依赖..."
  pnpm install
fi

if [ ! -f "dist/server/main.js" ] || [ ! -f "dist/public/index.html" ]; then
  echo "🔨 正在构建 NestJS 后端与 React 前端..."
  pnpm run build
fi

PORT="$PORT" exec node dist/server/main.js
