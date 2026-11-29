# يصدّر نموذج الطالب (GLB بلا صور + الخامات كـ data URI) إلى assets/boy/boy-data.js
import sys, json, os, base64
from playwright.sync_api import sync_playwright
WWW = '/home/claude/boy/www'; OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'boy'); os.makedirs(OUT, exist_ok=True)
def uri(name): return 'data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(WWW, name), 'rb').read()).decode()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 600, 'height': 600})
    pg.goto('http://localhost:8799/preview.html'); pg.wait_for_function("document.title==='ready'||document.title==='error'", timeout=240000)
    if pg.title() == 'error': print('ERR', pg.evaluate('window.err')); sys.exit(1)
    r = pg.evaluate('window.exportBoy()'); b.close()
data = {'glb': r['glb'], 'speeds': r['speeds'], 'scale': 0.0105,
        'tex': {'head': uri('tex/head_color.jpg'), 'headN': uri('tex/cm001_head_normal.jpg'), 'headR': uri('tex/head_rough.jpg'), 'body': uri('tex/body_color.jpg'), 'bodyN': uri('tex/cm001_body_normal.jpg'), 'coat': r['coat']}}
open(os.path.join(OUT, 'boy-data.js'), 'w').write('window.__LAB_BOY=' + json.dumps(data, separators=(',', ':')) + ';')
print('glb b64', len(r['glb']) // 1024, 'KB; total', os.path.getsize(os.path.join(OUT, 'boy-data.js')) // 1024, 'KB; speeds', r['speeds'])
