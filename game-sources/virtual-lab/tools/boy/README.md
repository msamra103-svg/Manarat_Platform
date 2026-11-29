# توليد نموذج الطالب (للمطوّر فقط)

الناتج الجاهز موجود في `assets/boy/boy-data.js` ولا حاجة لإعادة توليده لتشغيل المعمل أو بنائه.

لإعادة التوليد من الأصل:

1. نزّل من مستودع Microsoft Rocketbox (رخصة MIT): `Assets/Avatars/Children/Male_Child_01/Export/Male_Child_01.fbx` وخاماته `cm001_{head,body}_{color,normal}.tga`، والحركتين `m_idle_breathe_01.fbx` و`m_walk_neutral.fbx` من مجلدات `Assets/Animations/`.
2. `python3 tools/boy/textures.py <مجلد ملفات tga> <مجلد الإخراج>` يجهّز الخامات (تبييض قماش السترة مع إبقاء طيّاته، إزالة الطبعة، قزحية بنية، خشونة البشرة). ضع الناتج في مجلد فرعي باسم `tex` بجوار ملفات FBX (ومعها `m_work_table.fbx` و`m_work_mid.fbx`) في مجلد يُخدَّم محليًّا على المنفذ 8799 (المسار في السكربتات: `/home/claude/boy/www` — عدّله).
3. `npx esbuild tools/boy/preview.js --bundle --format=iife --outfile=<المجلد>/preview.js` مع صفحة `preview.html` تحمّله.
4. `python3 tools/boy/export.py` يكتب `assets/boy/boy-data.js`، و`python3 tools/boy/shots.py view:clip:time:name` يلتقط صور مراجعة.

- `build.js`: يقرأ النموذج، يُبقي الرأس والجسم العلوي بكمّيه ويديه كما هو، ويبني ذيل البالطو وتفاصيله والثوب والغترة والعقال هندسةً مربوطة بالهيكل، وينقل الحركات الأربع من هيكل البالغ إلى هيكل الطفل.
- `preview.js`: صفحة معاينة وتصدير.
