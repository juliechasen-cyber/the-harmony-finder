"""Bundle src/ into the single-file app: python3 _app/build.py"""
from pathlib import Path
here = Path(__file__).resolve().parent; src = here / "src"
html = (src / "page.html").read_text()
for tag, name in (("/*MODEL*/", "model.js"), ("/*HARMONY*/", "harmony.js"), ("/*DSP*/", "dsp.js"), ("/*LAME*/", "lame.js")):
    code = (src / name).read_text()
    assert "</script" not in code and "<!--" not in code, name
    assert html.count(tag) == 1, tag
    html = html.replace(tag, code)
out = here.parent / "harmony-finder.html"; out.write_text(html)
print(out.name, len(html) // 1024, "KB")
