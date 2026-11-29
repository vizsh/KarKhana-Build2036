"""Narration v2: one continuous take per scene (natural prosody), 96 kbps voice, word timings
mapped back to caption lines, then a light voice-processing chain.
Writes narration.wav, narration.mp3 and timeline.json."""
import asyncio, inspect, json, os, subprocess, sys
import edge_tts, edge_tts.communicate as cm

VOICE = sys.argv[1] if len(sys.argv) > 1 else "en-US-AndrewMultilingualNeural"
RATE = sys.argv[2] if len(sys.argv) > 2 else "-4%"
# use the 96 kbps format the service accepts instead of the 48 kbps default
_mod = type(cm)("edge_tts_hq"); _mod.__dict__["__package__"] = "edge_tts"
exec(compile(inspect.getsource(cm).replace("audio-24khz-48kbitrate-mono-mp3", "audio-24khz-96kbitrate-mono-mp3"), cm.__file__, "exec"), _mod.__dict__)
Communicate = _mod.Communicate

lines = json.load(open("script.json", encoding="utf-8"))
scenes = []
for l in lines:
    if not scenes or scenes[-1]["scene"] != l["scene"]:
        scenes.append({"scene": l["scene"], "lines": []})
    scenes[-1]["lines"].append(l)
GAP_AFTER = {"story": 1.3, "scale": 0.8, "urgency": 1.1, "brand": 0.7, "sensors": 0.5, "decision": 0.5, "owner": 0.8, "tech": 0.5, "proof": 0.6, "adopt": 0.7, "nation": 1.3, "close": 0.9}
LEAD, TAIL = 2.0, 4.0


async def synth(text, out):
    for attempt in range(12):
        words = []
        try:
            c = Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
            with open(out, "wb") as f:
                async for ch in c.stream():
                    if ch["type"] == "audio":
                        f.write(ch["data"])
                    elif ch["type"] == "WordBoundary":
                        words.append((ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7, ch["text"]))
            return words
        except Exception as e:
            print("retry", attempt, str(e)[:60])
            await asyncio.sleep(3)
    raise RuntimeError("tts failed")


async def main():
    os.makedirs("clips", exist_ok=True)
    for f in os.listdir("clips"):
        os.remove("clips/" + f)
    t = LEAD
    out_lines, place = [], []
    for k, sc in enumerate(scenes):
        para = " ".join(l["text"] for l in sc["lines"])
        bounds, pos = [], 0
        for l in sc["lines"]:
            bounds.append((pos, pos + len(l["text"])))
            pos += len(l["text"]) + 1
        path = f"clips/{k:02d}.mp3"
        words = await synth(para, path)
        cur, per_line = 0, [[] for _ in sc["lines"]]
        low = para.lower()
        for a, b, w in words:
            i = low.find(w.lower(), cur)
            if i < 0:
                i = cur
            cur = i + len(w)
            li = next((j for j, (s0, s1) in enumerate(bounds) if s0 <= i < s1 + 1), len(bounds) - 1)
            per_line[li].append([round(t + a, 3), round(t + b, 3), w])
        for l, ws in zip(sc["lines"], per_line):
            out_lines.append({"id": l["id"], "scene": l["scene"], "text": l["text"], "cap": l["cap"], "start": ws[0][0], "end": round(ws[-1][1] + 0.1, 3), "words": ws})
        speech_end = words[-1][1] + 0.12
        place.append((path, t))
        t += speech_end + GAP_AFTER.get(sc["scene"], 0.6)
    total = round(t + TAIL, 2)
    inputs, filt = [], []
    for i, (p, st) in enumerate(place):
        inputs += ["-i", p]
        ms = int(st * 1000)
        filt.append(f"[{i}:a]aresample=48000,adelay={ms}|{ms}[a{i}]")
    filt.append("".join(f"[a{i}]" for i in range(len(place))) + f"amix=inputs={len(place)}:normalize=0,apad=whole_dur={total}[m]")
    filt.append("[m]highpass=f=75,equalizer=f=180:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1.2:g=2,deesser=i=0.35,acompressor=threshold=-22dB:ratio=2.2:attack=6:release=140:makeup=2,loudnorm=I=-17:TP=-1.5:LRA=7[o]")
    subprocess.check_call(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(filt), "-map", "[o]", "-ac", "2", "-ar", "48000", "narration.wav"])
    subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-i", "narration.wav", "-ac", "1", "-b:a", "192k", "narration.mp3"])
    json.dump({"voice": VOICE, "duration": total, "lines": out_lines}, open("timeline.json", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print("duration", total, "s")
    for l in out_lines:
        print(l["id"], l["start"], l["end"], len(l["words"]))


asyncio.run(main())
