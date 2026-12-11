"""Local, offline voice generation for Mythora Studio.

Hindi and English run on Piper (VITS, CPU, real time). Malayalam runs on Meta's
MMS-TTS (facebook/mms-tts-mal), which is the only open local model with
Malayalam. Every voice can be pitched down with ffmpeg without changing its
speed, so one model yields several deep and light characters.

Usage:
  python local_tts.py --voice deep-male --text "..." --out file.wav
  python local_tts.py --list
"""
import argparse
import json
import os
import subprocess
import sys
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, 'models')

# id -> engine, language, source model, base pitch shift in semitones, label
VOICES = {
    'deep-male':       {'engine': 'piper', 'lang': 'hi', 'model': 'hi_IN-pratham-medium', 'pitch': -4, 'label': 'Hindi · deep male'},
    'warm-male':       {'engine': 'piper', 'lang': 'hi', 'model': 'hi_IN-pratham-medium', 'pitch': -2, 'label': 'Hindi · warm male'},
    'soft-female':     {'engine': 'piper', 'lang': 'hi', 'model': 'hi_IN-priyamvada-medium', 'pitch': -2, 'label': 'Hindi · soft female'},
    'narrator-deep':   {'engine': 'piper', 'lang': 'en', 'model': 'en_US-ryan-low', 'pitch': -5, 'label': 'English · deep narrator'},
    'narrator-warm':   {'engine': 'piper', 'lang': 'en', 'model': 'en_US-joe-medium', 'pitch': -3, 'label': 'English · warm male'},
    'british-male':    {'engine': 'piper', 'lang': 'en', 'model': 'en_GB-alan-medium', 'pitch': -3, 'label': 'English · British male'},
    'bright-female':   {'engine': 'piper', 'lang': 'en', 'model': 'en_US-lessac-medium', 'pitch': 0, 'label': 'English · clear female'},
    'ml-deep':         {'engine': 'mms', 'lang': 'ml', 'model': 'facebook/mms-tts-mal', 'pitch': -5, 'label': 'Malayalam · deep male'},
    'ml-warm':         {'engine': 'mms', 'lang': 'ml', 'model': 'facebook/mms-tts-mal', 'pitch': -2, 'label': 'Malayalam · warm'},
    'ml-light':        {'engine': 'mms', 'lang': 'ml', 'model': 'facebook/mms-tts-mal', 'pitch': 2, 'label': 'Malayalam · light'},
}

_piper = {}
_mms = {}


def load_piper(name):
    if name not in _piper:
        try:
            from piper_tts import PiperVoice
        except ImportError:
            from piper import PiperVoice
        _piper[name] = PiperVoice.load(os.path.join(MODELS, name + '.onnx'))
    return _piper[name]


def load_mms(repo):
    if repo not in _mms:
        import torch
        from transformers import AutoTokenizer, VitsModel
        tok = AutoTokenizer.from_pretrained(repo, cache_dir=MODELS)
        model = VitsModel.from_pretrained(repo, cache_dir=MODELS).eval()
        _mms[repo] = (tok, model, torch)
    return _mms[repo]


def synth_raw(voice, text):
    """Return (int16 mono samples, sample_rate)."""
    if voice['engine'] == 'piper':
        pv = load_piper(voice['model'])
        chunks = [c.audio_int16_array for c in pv.synthesize(text)]
        return np.concatenate(chunks), pv.config.sample_rate
    tok, model, torch = load_mms(voice['model'])
    inputs = tok(text, return_tensors='pt')
    with torch.no_grad():
        wav = model(**inputs).waveform[0].cpu().numpy()
    peak = max(1e-6, float(np.abs(wav).max()))
    return (wav / peak * 0.9 * 32767).astype(np.int16), model.config.sampling_rate


def pitch_shift(path, semitones, sr):
    """Shift pitch by semitones while keeping duration (ffmpeg asetrate + atempo)."""
    if not semitones:
        return
    factor = 2 ** (semitones / 12.0)
    tempo = 1.0 / factor
    filters = [f'asetrate={int(sr * factor)}', f'aresample={sr}']
    # atempo accepts 0.5..2.0 per filter; chain when needed.
    while tempo > 2.0:
        filters.append('atempo=2.0'); tempo /= 2.0
    while tempo < 0.5:
        filters.append('atempo=0.5'); tempo /= 0.5
    filters.append(f'atempo={tempo:.6f}')
    tmp = path + '.tmp.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-af', ','.join(filters), tmp], check=True)
    os.replace(tmp, path)


def write_wav(path, samples, sr):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with wave.open(path, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(np.asarray(samples, dtype='<i2').tobytes())


def speak(voice_id, text, out, pitch=None):
    voice = VOICES.get(voice_id)
    if not voice:
        raise SystemExit(f'unknown voice: {voice_id}')
    samples, sr = synth_raw(voice, text)
    write_wav(out, samples, sr)
    shift = voice['pitch'] if pitch is None else pitch
    pitch_shift(out, shift, sr)
    return {'file': out, 'voice': voice_id, 'lang': voice['lang'], 'engine': voice['engine'], 'pitch': shift, 'sampleRate': sr}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voice', default='narrator-warm')
    ap.add_argument('--text')
    ap.add_argument('--out')
    ap.add_argument('--pitch', type=float, default=None)
    ap.add_argument('--jobs', help='JSON file: [{voice,text,out,pitch?}, ...]; models load once')
    ap.add_argument('--list', action='store_true')
    a = ap.parse_args()
    if a.list:
        print(json.dumps({k: {'lang': v['lang'], 'engine': v['engine'], 'pitch': v['pitch'], 'label': v['label']} for k, v in VOICES.items()}, ensure_ascii=False))
        return
    if a.jobs:
        with open(a.jobs, encoding='utf-8') as f:
            jobs = json.load(f)
        print(json.dumps([speak(j.get('voice', a.voice), j['text'], j['out'], j.get('pitch')) for j in jobs], ensure_ascii=False))
        return
    if not a.text or not a.out:
        raise SystemExit('--text and --out are required')
    print(json.dumps(speak(a.voice, a.text, a.out, a.pitch), ensure_ascii=False))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
