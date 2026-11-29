import sys, time; sys.path.insert(0, 'tests')
from lib import Lab
L = Lab(1366, 768)
L.js("(()=>{const a=window.__lab; a.settings.reduceMotion=true; a.fps.checked=true; a.setQuality('high');})()")
pg = L.page
L.enter('missions', 'm1'); L.shot('70_board_cta', 2.0)
pg.click('#tray [data-act=go-cabinet]'); L.wait_mode('cabinet')
L.js("(()=>{const a=window.__lab; a.takeTool('battery'); a.takeTool('bulb3'); a.takeTool('wire'); a.takeTool('wire');})()")
L.shot('71_cabinet_cta', 2.0)
pg.click('#tray [data-act=go-bench]'); L.wait_mode('bench'); L.shot('72_bench_tray', 2.0)
print('errors:', L.errors[:8]); L.close()
