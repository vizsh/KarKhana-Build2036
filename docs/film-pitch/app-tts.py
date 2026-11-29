"""Neural narration for the in-app film (Watch the story): one clip per chapter and language.
Reads docs/film-pitch/app-narration.json, writes public/narration/{en,hi}/{chapter}.mp3.
Run from the repo root: python docs/film-pitch/app-tts.py"""
import asyncio, inspect, json, os, subprocess, tempfile
import edge_tts.communicate as cm

# the 96 kbps format the service accepts (default is 48 kbps)
_mod = type(cm)("edge_tts_hq"); _mod.__dict__["__package__"] = "edge_tts"
exec(compile(inspect.getsource(cm).replace("audio-24khz-48kbitrate-mono-mp3", "audio-24khz-96kbitrate-mono-mp3"), cm.__file__, "exec"), _mod.__dict__)
VOICES = {"en": ("en-US-AndrewMultilingualNeural", "+4%"), "hi": ("hi-IN-MadhurNeural", "+2%")}
CHAIN = "highpass=f=75,equalizer=f=180:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1.2:g=2,deesser=i=0.35,acompressor=threshold=-22dB:ratio=2.2:attack=6:release=140:makeup=2,loudnorm=I=-16:TP=-1.5:LRA=7,apad=pad_dur=0.25"


async def synth(text, voice, rate, out):
    for attempt in range(12):
        try:
            n = 0
            with open(out, "wb") as f:
                async for ch in _mod.Communicate(text, voice, rate=rate).stream():
                    if ch["type"] == "audio":
                        f.write(ch["data"]); n += len(ch["data"])
            if n:
                return
        except Exception as e:
            print("  retry", attempt, str(e)[:50])
        await asyncio.sleep(3)
    raise RuntimeError("tts failed: " + out)


async def main():
    data = json.load(open("docs/film-pitch/app-narration.json", encoding="utf-8"))
    tmp = tempfile.mkdtemp()
    for lang, chapters in data.items():
        os.makedirs(f"public/narration/{lang}", exist_ok=True)
        voice, rate = VOICES[lang]
        for cid, text in chapters.items():
            raw = os.path.join(tmp, f"{lang}-{cid}.mp3")
            await synth(text, voice, rate, raw)
            out = f"public/narration/{lang}/{cid}.mp3"
            subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", CHAIN, "-ar", "44100", "-ac", "1", "-b:a", "96k", out])
            d = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).decode().strip()
            print(lang, cid, d, "s")


asyncio.run(main())
