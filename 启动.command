#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=20?0:1)'; then
 echo "请安装 Node.js 20 或更高版本。也可以直接打开 CS2.html。"
 exit 1
fi
node server.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..90}; do
 if ! kill -0 "$pid" 2>/dev/null; then exit 1; fi
 if /usr/bin/curl -fsS --max-time 1 http://127.0.0.1:17362/status >/dev/null 2>&1; then
  open http://127.0.0.1:17362/
  break
 fi
 sleep 0.25
done
wait "$pid"
