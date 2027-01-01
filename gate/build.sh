#!/bin/sh
# Cloudflare Pages 빌드: 화면에 쓰는 파일만 dist로. review/, preview.html은 올리지 않는다.
set -eu
cd "$(dirname "$0")/.."
rm -rf dist && mkdir dist
cp index.html member-tree.css member-tree.js monthly-charts.css monthly-charts.js worktime.css worktime.js wtstats.js gate/404.html gate/_routes.json dist/
test -s dist/index.html && test -s dist/404.html
