"""Speaks the lines in voices.json with Kokoro-82M (Apache-2.0, runs on a laptop's CPU) into <out>/<voice>-<mood>-<n>.wav.

  pip install numpy onnxruntime
  python3 scripts/sound/voices.py <out>        (the first time it downloads the model, 325 MB, into <out>/model)

A line that is already there is not said again: delete its file to say it anew. `npm run sound -- voices` calls this.
"""
import json, os, sys, urllib.request, wave
import numpy as np
import onnxruntime as ort

OUT = sys.argv[1]
MODEL = os.environ.get('KOKORO', os.path.join(OUT, 'model'))
HUB = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/'


def fetch(name, path):
    f = os.path.join(MODEL, name)
    if not os.path.exists(f):
        os.makedirs(MODEL, exist_ok=True)
        urllib.request.urlretrieve(HUB + path, f + '.part')
        os.rename(f + '.part', f)
    return f


def main():
    book = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'voices.json'), encoding='utf-8'))
    vocab = json.load(open(fetch('tokenizer.json', 'tokenizer.json'), encoding='utf-8'))['model']['vocab']
    model = None
    for name, v in book['voices'].items():
        style = np.fromfile(fetch(v['model'] + '.bin', f"voices/{v['model']}.bin"), np.float32).reshape(-1, 1, 256)
        for mood, pace in v['says'].items():
            for n, line in enumerate(book['lines'][mood]):
                f = os.path.join(OUT, f'{name}-{mood}-{n}.wav')
                if os.path.exists(f):
                    continue
                ids = [vocab[c] for c in line]
                model = model or ort.InferenceSession(fetch('model.onnx', 'onnx/model.onnx'))
                x = model.run(None, {'input_ids': np.array([[0, *ids, 0]], np.int64), 'style': style[len(ids)], 'speed': np.array([pace], np.float32)})[0].squeeze()
                with wave.open(f, 'wb') as w:
                    w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000)
                    w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


main()
