#!/bin/bash
# Instala o VoxCPM2 num ambiente próprio (~/.estudio-voxcpm) para o app do Mac usar. Precisa de Python 3.10–3.12.
set -e
PY=""
for c in python3.12 python3.11 python3.10 /opt/homebrew/bin/python3.12 /opt/homebrew/bin/python3.11 /opt/homebrew/bin/python3.10 python3; do
  if command -v "$c" >/dev/null 2>&1; then v=$("$c" -c 'import sys;print("%d.%d"%sys.version_info[:2])'); case "$v" in 3.10|3.11|3.12) PY="$c"; break;; esac; fi
done
if [ -z "$PY" ]; then echo "Preciso do Python 3.10, 3.11 ou 3.12. Instale com: brew install python@3.11"; exit 1; fi
echo "Usando $PY ($($PY --version))"
"$PY" -m venv "$HOME/.estudio-voxcpm"
source "$HOME/.estudio-voxcpm/bin/activate"
pip install --upgrade pip
pip install torch torchaudio            # no Apple Silicon vem com MPS (Metal)
pip install voxcpm soundfile
echo
echo "Pronto. Abra o app do estúdio: ele liga o servidor sozinho (menu Estúdio → VoxCPM)."
echo "Na primeira vez o modelo (~4 GB) é baixado do Hugging Face."
