"""Stages the private iPad copy of the PSX look in handheld/dist/ipad: solo, always 3D, always PSX, no links that leave the page.
Run: python3 handheld/ipad.py   (the live game's files are only read, never changed)"""
import pathlib, re, shutil
root = pathlib.Path(__file__).resolve().parent.parent; out = root / 'handheld/dist/ipad'
shutil.rmtree(out, ignore_errors=True)
for d in ('src', 'styles', 'assets'):
    shutil.copytree(root / 'mp' / d, out / 'mp' / d, ignore=shutil.ignore_patterns('*.md', 'art', 'trystero.min.js', 'hero.bin', 'weapons.bin') if d == 'assets' else shutil.ignore_patterns('*.md', 'trystero.min.js'))
(out / 'vendor').mkdir(); shutil.copy(root / 'vendor/three.module.min.js', out / 'vendor')

def edit(name, *pairs):
    p = out / name; s = p.read_text()
    for a, b in pairs:
        s, n = re.subn(a, lambda m: b, s, flags=re.S); assert n == 1, (name, a, n)
    p.write_text(s)
edit('mp/src/render/renderer.js', (r"let mode = typeof location[^\n]*;", "let mode = 'loading';"))
edit('mp/src/render3d/psx.js', (r"export const PSX = [^\n]*;", 'export const PSX = true;'))
edit('mp/src/ui/panels.js', (r"      button\(G\.room \? [^\n]*\n", ''), (r"      \.\.\.\(G\.dg \? \[\] : \[button\(renderer\.is3d\(\)[^\n]*\n", ''), (r"      classic,\n", ''), (r"      button\('Play the older turn-based 3D game'[^\n]*\n", ''))
shutil.copy(root / 'mp/index.html', out / 'index.html')
edit('index.html', (r'<title>[^<]*</title>', '<title>Circumference PSX test</title>\n<meta name="claude:search" content="Circumference in a PlayStation 1 style: a low-poly 3D action role-playing game with paper cutout enemies on a small round planet. Play solo with touch, keyboard or a gamepad: walk, fight, roll, loot and explore. A test build.">'),
     ('href="assets/fonts.css"', 'href="mp/assets/fonts.css"'), ('href="styles/ui.css"', 'href="mp/styles/ui.css"'), ('src="src/main.js"', 'src="mp/src/main.js"'), (r'<script>\n.*?</script>\n', ''))
fs = [p for p in out.rglob('*') if p.is_file()]; print(len(fs), 'files', sum(p.stat().st_size for p in fs) // 1024, 'KB')
