# Mozhi-TTS synthesis helper for Mythora Studio. Speaks the given text in the
# requested Mozhi voice. Mozhi-TTS (nuhmanpk/mozhi-tts-v1) is a Malayalam model;
# Arjun/Nila are Malayalam voices used as the studio's only voices. No video.
import sys
import json
import os

def main():
    job = json.loads(sys.argv[1])
    os.environ.setdefault("MOZHI_HOME", r"E:\MalayalamTTS\models")
    os.environ.setdefault("HF_HOME", r"E:\MalayalamTTS\models\hf")
    import mozhi_tts
    tts = mozhi_tts.load(threads=4)
    text = job.get("text", "")
    voice = job.get("voice", "Arjun") or "Arjun"
    style = job.get("style") or "narration"
    audio, sr = tts(text, voice=voice, style=style)
    out = job["out"]
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    mozhi_tts.save(audio, sr, out)
    print(json.dumps({"ok": True, "sample_rate": sr, "voice": voice, "out": out}))

if __name__ == "__main__":
    main()
