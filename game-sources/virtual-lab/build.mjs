// البناء: node build.mjs
// ينتج:  dist/            نسخة متعددة الملفات (للاستضافة والدمج عبر iframe)
//        dist-single/     ملف HTML واحد مكتفٍ بذاته (يعمل بلا إنترنت وبالنقر المزدوج)
//        dist-preview/    نسخة المعاينة داخل بيئة معزولة (بلا زر تنزيل)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';

const FONT_DIR = 'node_modules/@fontsource/ibm-plex-sans-arabic/files/';
const RANGES = {
  arabic: 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
};
const WEIGHTS = [400, 500, 600, 700];
const fontFile = (sub, w) => `ibm-plex-sans-arabic-${sub}-${w}-normal.woff2`;

function fontCss(inline) {
  let css = '';
  for (const sub of ['arabic', 'latin']) for (const w of WEIGHTS) {
    const f = fontFile(sub, w);
    const src = inline ? `data:font/woff2;base64,${readFileSync(FONT_DIR + f).toString('base64')}` : `assets/fonts/${f}`;
    css += `@font-face{font-family:"IBM Plex Sans Arabic";font-style:normal;font-weight:${w};font-display:swap;src:url(${src}) format("woff2");unicode-range:${RANGES[sub]}}\n`;
  }
  return css;
}

const res = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2019'], write: false, legalComments: 'none', logLevel: 'warning' });
const js = '/* المعمل الافتراضي — الكهرباء | three.js (MIT) © three.js authors */\n' + res.outputFiles[0].text;
const tpl = readFileSync('src/index.html', 'utf8');
const boyData = readFileSync('assets/boy/boy-data.js', 'utf8');   // نموذج الطالب (يُحمَّل عند الطلب)

function emit(dir, { inline, sandbox }) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir + (inline ? '' : '/assets/fonts'), { recursive: true });
  const flag = sandbox ? '<script>window.LAB_SANDBOX=true;</script>\n' : '';
  let html = tpl.replace('/*__FONTS__*/', () => fontCss(inline));
  if (inline) html = html.replace('/*__SCRIPT__*/', () => `${flag}<script>${boyData}</script>\n<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`);
  else {
    html = html.replace('/*__SCRIPT__*/', () => `${flag}<script src="assets/lab.js?v=1.2.1"></script>`);
    writeFileSync(dir + '/assets/lab.js', js); writeFileSync(dir + '/assets/boy-data.js', boyData);
    for (const sub of ['arabic', 'latin']) for (const w of WEIGHTS) copyFileSync(FONT_DIR + fontFile(sub, w), `${dir}/assets/fonts/${fontFile(sub, w)}`);
  }
  writeFileSync(`${dir}/${inline ? 'virtual-electricity-lab.html' : 'index.html'}`, html);
  return html.length;
}
emit('dist', { inline: false, sandbox: false });
mkdirSync('dist/licenses', { recursive: true });
copyFileSync('node_modules/three/LICENSE', 'dist/licenses/three-LICENSE.txt');
copyFileSync('assets/boy/Rocketbox-LICENSE.txt', 'dist/licenses/Microsoft-Rocketbox-MIT.txt');
copyFileSync('node_modules/@fontsource/ibm-plex-sans-arabic/LICENSE', 'dist/licenses/IBM-Plex-Sans-Arabic-OFL.txt');
const single = emit('dist-single', { inline: true, sandbox: false });
emit('dist-preview', { inline: false, sandbox: true });
console.log(`built: lab.js ${(js.length / 1024).toFixed(0)} KB, single-file ${(single / 1024).toFixed(0)} KB`);
