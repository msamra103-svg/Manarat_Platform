# أدوات اختبار المتصفح (Playwright + Chrome بلا واجهة، WebGL برمجي)
import os, sys, time, subprocess, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required']
class Lab:
    def __init__(self, w=1366, h=768, url=None, touch=False, scale=1, offline=False, hub=False):
        self.pw = sync_playwright().start()
        self.browser = self.pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        self.ctx = self.browser.new_context(viewport={'width': w, 'height': h}, has_touch=touch, device_scale_factor=scale, offline=offline)
        self.page = self.ctx.new_page()
        self.errors = []
        self.page.on('console', lambda m: self.errors.append(m.text) if m.type in ('error',) else None)
        self.page.on('pageerror', lambda e: self.errors.append('PAGEERROR: ' + str(e)))
        self.page.goto(url or ('file://' + ROOT + '/dist/index.html'))
        self.page.wait_for_selector('#title:not([hidden]), #unsupported:not([hidden])', timeout=90000)
        # الاختبارات القديمة كُتبت للمنظور المباشر؛ LAB_BOY=1 يشغّلها مع الطالب الظاهر
        if os.environ.get('LAB_BOY') == '1': self.page.wait_for_function("window.__lab && (window.__lab.boy.ready || window.__lab.boy.failed)", timeout=120000)
        elif self.page.evaluate("!!window.__lab"): self.page.evaluate("(()=>{const a=window.__lab; a.settings.showBoy=false; a.boy.setShown(false); const c=document.querySelector('[data-boy]'); if(c) c.checked=false;})()")
        if not hub and self.page.evaluate("!!window.__lab"): self.open_exp()
    def open_exp(self, exp='electricity'):
        # من «المعمل الافتراضي» (قائمة التجارب) إلى شاشة إعداد التجربة
        if self.page.query_selector('[data-exp=%s]' % exp): self.page.evaluate("document.querySelector('[data-exp=%s]').click()" % exp)
    def fast(self):
        self.js("(()=>{const a=window.__lab; a.settings.reduceMotion=true; a.fps.checked=true; a.setQuality('low');})()")
    def ff(self, sec):
        # تقديم زمن المحاكاة (الحركة والمشي) دون انتظار الرسم البرمجي البطيء
        self.js("(()=>{const a=window.__lab; for(let i=0;i<%d;i++){ a.controls.update(0.04,0.04); a.bench.update(0.04,0.04); a.boy.update(0.04); } })()" % int(sec / 0.04))
    def js(self, code): return self.page.evaluate(code)
    def shot(self, name, wait=0.6):
        time.sleep(wait); p = ROOT + '/tests/out/' + name + '.png'; os.makedirs(os.path.dirname(p), exist_ok=True); self.page.screenshot(path=p); return p
    def wait_mode(self, mode, t=12):
        self.page.wait_for_function("window.__lab.controls.mode === '%s'" % mode, timeout=t*1000)
    def enter(self, mode='free', mission='m1'):
        self.page.click('[data-mode=%s]' % mode)
        if mode != 'free': self.page.click('[data-mission=%s]' % mission)
        self.page.click('[data-act=enter]')
        self.wait_mode('board' if mode != 'free' else 'explore')
    def go(self, st):
        self.js("window.__lab.goStation('%s')" % st); self.wait_mode(st)
    def close(self):
        self.browser.close(); self.pw.stop()
