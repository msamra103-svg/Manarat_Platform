#!/bin/bash
# تشغيل كل الاختبارات: المحرك (Node) ثم اختبارات المتصفح (Playwright + Chrome)
cd "$(dirname "$0")/.." && mkdir -p tests/out
node tests/engine.test.mjs > tests/out/engine.log 2>&1; echo "engine: $(tail -1 tests/out/engine.log)"
for t in missions controls ui misc boy hub; do
  timeout 900 python3 tests/t_$t.py > tests/out/$t.log 2>&1
  echo "$t: $(grep -E 'النتيجة' tests/out/$t.log | tail -1) $(grep -c 'Traceback' tests/out/$t.log) tracebacks"
done
# إعادة أهم المجموعات مع الطالب الظاهر (المجموعات أعلاه تعمل بالمنظور المباشر، عدا boy)
for t in missions controls ui; do
  LAB_BOY=1 timeout 900 python3 tests/t_$t.py > tests/out/${t}_boy.log 2>&1
  echo "$t + الطالب: $(grep -E 'النتيجة' tests/out/${t}_boy.log | tail -1) $(grep -c 'Traceback' tests/out/${t}_boy.log) tracebacks"
done
