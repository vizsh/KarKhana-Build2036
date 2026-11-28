"""Inlines timeline, fonts, images and narration into pitch.html."""
import base64, json, os
s = open("template.html", encoding="utf-8").read()
imgs = {os.path.splitext(f)[0].replace("-", "_") if False else os.path.splitext(f)[0]: "data:image/jpeg;base64," + base64.b64encode(open("img/" + f, "rb").read()).decode() for f in os.listdir("img")}
s = s.replace("__FONTS__", open("fonts.css").read())
s = s.replace("__TIMELINE__", json.dumps(json.load(open("timeline.json", encoding="utf-8")), ensure_ascii=False))
s = s.replace("__IMAGES__", json.dumps(imgs))
s = s.replace("__AUDIO__", base64.b64encode(open("narration.mp3", "rb").read()).decode())
open("pitch.html", "w", encoding="utf-8").write(s)
print("pitch.html", os.path.getsize("pitch.html") // 1024, "KB")
