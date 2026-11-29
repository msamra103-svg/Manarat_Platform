import sys, json, os
from playwright.sync_api import sync_playwright
OUT = '/home/claude/boy/out'; os.makedirs(OUT, exist_ok=True)
jobs = [a.split(':') for a in sys.argv[1:] if not a.startswith('--')]   # view:clip:time[:name]
clips = next((a[8:] for a in sys.argv if a.startswith('--clips=')), '')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 900, 'height': 1000})
    pg.on('console', lambda m: print('[console]', m.text[:400]) if (m.type == 'error' and '404' not in m.text) or m.text.startswith(('measure','hem','coat','dbg')) else None)
    pg.goto('http://localhost:8799/preview.html' + ('?clips=' + clips if clips else '')); pg.wait_for_function("document.title==='ready'||document.title==='error'", timeout=240000)
    if pg.title() == 'error': print('ERR', pg.evaluate('window.err')); sys.exit(1)
    print(json.dumps(pg.evaluate('window.info')))
    for j in jobs:
        view, clip, t = j[0], j[1], float(j[2]); name = j[3] if len(j) > 3 else f'{view}_{clip}_{j[2]}'
        pg.evaluate(f"(()=>{{ setView('{view}'); setPose('{clip}', {t}); shot(); }})()"); pg.screenshot(path=f'{OUT}/{name}.png')
    b.close()
