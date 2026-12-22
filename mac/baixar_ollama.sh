#!/bin/bash
# Baixa o Ollama para Mac (MIT) e deixa só a parte do Apple Silicon em vendor/ollama, que o electron-builder põe
# dentro do app (Resources/ollama). Rode antes do "npm run dist": npm run ollama
set -euo pipefail
cd "$(dirname "$0")"
rm -rf vendor/ollama && mkdir -p vendor/ollama
curl -fL https://github.com/ollama/ollama/releases/latest/download/ollama-darwin.tgz | tar xz -C vendor/ollama
cd vendor/ollama
rm -f libggml* libllama* libmtmd* llama-quantize ._* mlx_metal_v*/._*   # bibliotecas só do Mac Intel e o quantizador
for f in ollama llama-server mlx_metal_v*/*.dylib; do lipo "$f" -thin arm64 -output "$f.arm64" 2>/dev/null && mv "$f.arm64" "$f" || true; done
echo "Ollama pronto em mac/vendor/ollama"
