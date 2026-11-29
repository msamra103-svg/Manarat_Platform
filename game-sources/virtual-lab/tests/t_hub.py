# «المعمل الافتراضي»: مدخل واحد، والطالب يختار التجربة من الداخل
import sys, os, time; sys.path.insert(0, 'tests')
from lib import Lab, ROOT
ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✓', name)
    else: fail += 1; print('  ✗', name, extra)
L = Lab(1280, 720, hub=True); J = L.js
check('شاشة البداية عنوانها «المعمل الافتراضي»', J("document.querySelector('#title h1').textContent.trim()") == 'المعمل الافتراضي')
check('تجربة الكهرباء تظهر بطاقةً ضمن قائمة التجارب', J("document.querySelectorAll('.exp-card').length") == 1 and 'الكهرباء' in J("document.querySelector('[data-exp=electricity]').textContent"))
check('البطاقة تذكر عدد تجاربها', '9 تجارب' in J("document.querySelector('[data-exp=electricity] .exp-meta').textContent"), J("document.querySelector('[data-exp=electricity] .exp-meta').textContent"))
check('لا توجد قوائم مهام قبل اختيار التجربة', J("document.querySelectorAll('[data-mission],[data-mode],[data-act=enter]').length") == 0)
check('خيار إظهار الطالب متاح من أول شاشة', J("(()=>{const c=document.querySelector('[data-boy]'); const r=c.getBoundingClientRect(); return r.top>0&&r.bottom<innerHeight})()"))
L.shot('hub_01', 0.3)
L.page.click('[data-exp=electricity]')
check('اختيار البطاقة يفتح إعداد تجربة الكهرباء (الأوضاع والمهام وزر الدخول)', J("document.querySelector('#title h1').textContent.trim()") == 'تجربة الكهرباء' and J("document.querySelectorAll('[data-mission]').length") == 9 and J("!!document.querySelector('[data-act=enter]')"))
L.shot('hub_02', 0.3)
L.page.click('[data-act=hub]')
check('زر الرجوع يعيد إلى قائمة التجارب', J("document.querySelector('#title h1').textContent.trim()") == 'المعمل الافتراضي')
L.page.keyboard.press('Tab'); 
L.page.focus('[data-exp=electricity]'); L.page.keyboard.press('Enter')
check('البطاقة تُفتح بلوحة المفاتيح', J("document.querySelector('#title h1').textContent.trim()") == 'تجربة الكهرباء')
L.page.click('[data-mode=free]'); L.page.click('[data-act=enter]'); L.wait_mode('explore')
check('الدخول من التجربة يبدأ المعمل', J("window.__lab.controls.mode") == 'explore')
J("window.__lab.exitToTitle(); window.__lab.ui.showTitle()")
check('الخروج من المعمل يعيد إلى إعداد التجربة نفسها', J("document.querySelector('#title h1').textContent.trim()") == 'تجربة الكهرباء')
check('لا أخطاء', len(L.errors) == 0, str(L.errors[:3])); L.close()
L = Lab(1280, 720, url='file://' + ROOT + '/dist/index.html?exp=electricity', hub=True)
check('الرابط ‎?exp=electricity‎ يفتح التجربة مباشرة', L.js("document.querySelector('#title h1').textContent.trim()") == 'تجربة الكهرباء'); L.close()
L = Lab(1280, 720, url='file://' + ROOT + '/dist/index.html?mission=m3&mode=missions', hub=True)
check('رابط مهمة محددة يفتح التجربة والمهمة مختارة', L.js("document.querySelector('[data-mission=m3]').getAttribute('aria-pressed')") == 'true'); L.close()
L = Lab(390, 844, touch=True, scale=2, hub=True)
r = L.js("(()=>{const c=document.querySelector('[data-exp=electricity]').getBoundingClientRect(); return {w:c.width, right:c.right, sw:document.documentElement.scrollWidth, iw:innerWidth}})()")
check('القائمة تتسع لشاشة الهاتف دون تمرير أفقي', r['sw'] <= r['iw'] + 1 and r['right'] <= r['iw'] + 1, str(r))
L.shot('hub_03_phone', 0.3); L.page.tap('[data-exp=electricity]')
check('اللمس يفتح التجربة على الهاتف', L.js("document.querySelector('#title h1').textContent.trim()") == 'تجربة الكهرباء'); L.close()
print('\nالنتيجة: %d ناجح، %d فاشل' % (ok, fail))
