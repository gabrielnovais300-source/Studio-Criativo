#!/usr/bin/env python3
"""Servidor local do VoxCPM2 para o Estúdio de Criativos (Mac, Apple Silicon via MPS; também CPU/CUDA).

A mesma API do Nano-vLLM-VoxCPM que o estúdio já fala:
  GET  /info                → {"model": ..., "device": ...}
  POST /generate            → {"target_text", "cfg_value", "ref_audio_wav_base64"?, "prompt_wav_base64"?, "prompt_text"?}
                              devolve audio/wav (48 kHz)
  POST /asr                 → {"wav_base64"} → {"text"}  (usa o whisper local se existir; senão 501)
Instalação: ./instalar_voxcpm.sh (cria ~/.estudio-voxcpm com python + torch + voxcpm).
"""
import argparse, base64, json, os, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8765
modelo = None; lock = threading.Lock(); DEVICE = 'cpu'

def carregar():
    global modelo, DEVICE
    import torch
    from voxcpm import VoxCPM
    DEVICE = 'mps' if getattr(torch.backends, 'mps', None) and torch.backends.mps.is_available() else ('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'[voxcpm] carregando openbmb/VoxCPM2 em {DEVICE}…', flush=True)
    try:
        modelo = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, device=DEVICE)
    except TypeError:
        modelo = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False)
    print('[voxcpm] PRONTO', flush=True)

def wav_bytes(y, sr):
    import io, soundfile as sf
    b = io.BytesIO(); sf.write(b, y, sr, format='WAV', subtype='PCM_16'); return b.getvalue()

class H(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', 'content-type, authorization'); self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    def _json(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code); self._cors(); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self): self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        if self.path == '/info': self._json(200, {'model': 'openbmb/VoxCPM2', 'device': DEVICE, 'pronto': modelo is not None})
        else: self._json(404, {'error': 'rota desconhecida'})
    def do_POST(self):
        n = int(self.headers.get('content-length', 0)); body = json.loads(self.rfile.read(n) or b'{}')
        if self.path == '/generate':
            if modelo is None: self._json(503, {'error': 'O modelo ainda está carregando.'}); return
            texto = str(body.get('target_text', '')).strip()
            if not texto: self._json(400, {'error': 'Faltou o texto.'}); return
            ref = body.get('prompt_wav_base64') or body.get('ref_audio_wav_base64'); prompt_text = body.get('prompt_text') or None
            tmp = None
            try:
                if ref:
                    tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.wav'); tmp.write(base64.b64decode(ref)); tmp.close()
                with lock:
                    t0 = time.time()
                    # com o texto da referência: continuação (clone fiel); só com o áudio: clonagem controlável
                    kw = dict(cfg_value=float(body.get('cfg_value', 2.0)), inference_timesteps=int(body.get('inference_timesteps', 10)), normalize=False, denoise=False)
                    if tmp and prompt_text: kw.update(prompt_wav_path=tmp.name, prompt_text=prompt_text)
                    elif tmp: kw.update(reference_wav_path=tmp.name)
                    y = modelo.generate(text=texto, **kw)
                    sr = getattr(getattr(modelo, 'tts_model', None), 'sample_rate', None) or getattr(modelo, 'sample_rate', None) or 48000
                    print(f'[voxcpm] {len(texto)} caracteres → {len(y) / sr:.1f} s em {time.time() - t0:.1f} s', flush=True)
                data = wav_bytes(y, int(sr))
                self.send_response(200); self._cors(); self.send_header('content-type', 'audio/wav'); self.send_header('content-length', str(len(data))); self.end_headers(); self.wfile.write(data)
            except Exception as e:
                self._json(500, {'error': f'{type(e).__name__}: {e}'})
            finally:
                if tmp: 
                    try: os.unlink(tmp.name)
                    except OSError: pass
        elif self.path == '/asr':
            try:
                import whisper  # opcional: pip install openai-whisper
            except Exception:
                self._json(501, {'error': 'Transcrição local não instalada (pip install openai-whisper). O estúdio usa a transcrição dele mesmo.'}); return
            tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.wav'); tmp.write(base64.b64decode(body.get('wav_base64', ''))); tmp.close()
            try:
                m = getattr(self.server, 'whisper', None) or whisper.load_model('base'); self.server.whisper = m
                r = m.transcribe(tmp.name, language='pt'); self._json(200, {'text': r.get('text', '').strip()})
            except Exception as e: self._json(500, {'error': str(e)})
            finally: os.unlink(tmp.name)
        else: self._json(404, {'error': 'rota desconhecida'})
    def log_message(self, *a): pass

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--port', type=int, default=PORT); a = ap.parse_args()
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), H)
    threading.Thread(target=carregar, daemon=True).start()
    print(f'[voxcpm] servidor em http://127.0.0.1:{a.port}', flush=True)
    srv.serve_forever()
