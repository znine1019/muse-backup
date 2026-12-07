'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function walkFiles(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.includes(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

function relativeLuminance(hex) {
  const clean = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('R9 白底+墨黑+主蓝+靛紫 色板完整，且全站 miniprogram 禁用旧海军蓝与杂色', () => {
  const appWxss = read('miniprogram/app.wxss');
  const required = [
    '#FFFFFF',
    '#F5F7FA',
    '#E3E8EF',
    '#0B1220',
    '#5A6678',
    '#3B5BFF',
    '#7C5CFF',
    '#EEF0FF',
    '#DC2626'
  ];
  for (const token of required) {
    assert.ok(appWxss.includes(token), `app.wxss 缺少 R9 靛紫令牌 ${token}`);
  }
  assert.ok(!appWxss.includes('.jg-daylight'), 'app.wxss 不得保留日夜切换 .jg-daylight');

  /* 全站扫描：禁用深海军蓝、藏青、旧版橙/绿/金等第四色相 */
  const bannedRe = /#(16304F|132D49|103A6B|0F172A|1E293B|04060A|0A0E14|0F141C|2E6BFF|8FB6FF|2B5FCC|FF5A5F|C53030|05070A|0B1219|101A24|2F6FBF|7FB2FF|1E2C3A|B9C6D4|FF6B6B|F2711C|B54A07|D95F0E|EE8300|FF9E2C|FDEDE2|FFF6E5|FEF6E7|B45309|7A4308|8A5A12|FFC46B|F1DDB6|F7D0B4|00A7C4|123C4D|207788|8B5CF6|A855F7|D4AF37|FFD700|22C55E|16A34A)\b/i;
  const allFiles = walkFiles(path.join(ROOT, 'miniprogram'), ['.wxss', '.wxml', '.js', '.json']);
  const hits = [];
  for (const file of allFiles) {
    const clean = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
    const m = clean.match(bannedRe);
    if (m) {
      hits.push(`${path.relative(ROOT, file)} => ${m[0]}`);
    }
  }
  assert.deepEqual(hits, [], `miniprogram 全站存在禁用色相残留：${hits.join('; ')}`);
});

test('R6 全站所有 miniprogram/**/*.wxss 零禁用 CSS（Grid/backdrop-filter/blur/sticky/通配符*）', () => {
  const allWxss = walkFiles(path.join(ROOT, 'miniprogram'), ['.wxss']);
  assert.ok(allWxss.length >= 40, `应扫描全部 WXSS 文件（当前 ${allWxss.length}）`);
  const violations = [];
  for (const file of allWxss) {
    const clean = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rel = path.relative(ROOT, file);
    if (/display\s*:\s*(inline-)?grid\b/i.test(clean) || /grid-template-columns/i.test(clean)) {
      violations.push(`${rel}: CSS Grid`);
    }
    if (/backdrop-filter|filter\s*:\s*blur|position\s*:\s*sticky/i.test(clean)) {
      violations.push(`${rel}: backdrop-filter/blur/sticky`);
    }
    if (/\*/.test(clean)) {
      violations.push(`${rel}: 通配符 *`);
    }
  }
  assert.deepEqual(violations, [], `全站 WXSS 发现禁用属性或通配符：${violations.join('; ')}`);
});

test('R6 按钮五变体四态、去卡片化结构类与统一动效令牌齐全', () => {
  const appWxss = read('miniprogram/app.wxss');
  const requiredClasses = [
    '.jg-band',
    '.jg-band-head',
    '.jg-band-idx',
    '.jg-hero-band',
    '.jg-hero-num',
    '.jg-matrix',
    '.jg-mcell',
    '.jg-kv-grid',
    '.jg-queue-row',
    '.jg-pill-bar',
    '.jg-form-2col',
    '.jg-dot-live',
    '.jg-btn',
    '.jg-btn-secondary',
    '.jg-btn-ghost',
    '.jg-btn-danger',
    '.jg-btn-icon',
    '.jg-btn:active',
    '.jg-btn-loading',
    '.jg-btn-disabled',
    '.jg-btn-success',
    '.jg-input-focus',
    '.jg-input-error',
    '.jg-field-err',
    '.jg-seg',
    '.jg-tabs',
    '.jg-toast',
    '.jg-drawer-mask',
    '.jg-ptr-line',
    '.jg-content-in'
  ];
  for (const cls of requiredClasses) {
    assert.ok(appWxss.includes(cls), `app.wxss 缺少结构或组件类 ${cls}`);
  }
  assert.match(appWxss, /--jg-touch:\s*88rpx/);
  assert.ok(appWxss.includes('cubic-bezier(0.22, 1, 0.36, 1)'));
  assert.match(appWxss, /--jg-dur-press:\s*90ms/);
  assert.match(appWxss, /--jg-dur-fast:\s*160ms/);
  assert.match(appWxss, /--jg-dur-base:\s*260ms/);
  assert.match(appWxss, /--jg-dur-slow:\s*380ms/);
  assert.match(appWxss, /--jg-dur-sig:\s*480ms/);
});

test('R6 结构性重设计覆盖全部 7 个核心页且超过全站 50% 页面（>= 19 页）', () => {
  const structuralRe = /\b(jg-band|jg-hero-band|jg-matrix|jg-queue-row|jg-kv-grid|jg-pill-bar|jg-form-2col)\b/;
  const core7 = [
    'pages/student/student',
    'pages/coach/coach',
    'pages/admin/admin',
    'pages/parent/parent',
    'pages/performance-leaderboard/performance-leaderboard',
    'pages/student-attendance/student-attendance',
    'pages/coach-plan-edit/coach-plan-edit'
  ];
  for (const p of core7) {
    const wxml = read(`miniprogram/${p}.wxml`);
    assert.match(wxml, structuralRe, `核心页 ${p} 必须采用 R6 新结构组件（非仅换色）`);
  }

  const appJson = JSON.parse(read('miniprogram/app.json'));
  const upgraded = appJson.pages.filter((p) => structuralRe.test(read(`miniprogram/${p}.wxml`)));
  assert.ok(
    upgraded.length >= 19,
    `结构性重设计页面应 >= 19（超过 37 页的 50%），实际仅 ${upgraded.length} 页`
  );
});

test('R6 翻面双分支降级、单排操作坞 <=112rpx、日光模式零低对比组合', () => {
  const flipWxss = read('miniprogram/components/jg-flip-card/jg-flip-card.wxss');
  const flipJs = read('miniprogram/components/jg-flip-card/jg-flip-card.js');
  assert.ok(flipWxss.includes('@supports not (transform-style: preserve-3d)'), '缺少 @supports 2D 降级');
  assert.match(flipJs, /SDKVersion/, '缺少低基础库 2D 降级检测');
  assert.ok(flipWxss.includes('@media (prefers-reduced-motion: reduce)'), '缺少减弱动效静态降级');

  const dockWxss = read('miniprogram/components/jg-action-dock/jg-action-dock.wxss');
  assert.match(dockWxss, /height:\s*88rpx/);
  assert.match(dockWxss, /max-height:\s*112rpx/);

  const lightPairs = [
    ['墨黑主文/纯白页面底', '#0B1220', '#FFFFFF'],
    ['墨黑主文/承托区', '#0B1220', '#F5F7FA'],
    ['墨黑主文/淡紫轻底', '#0B1220', '#EEF0FF'],
    ['次要灰文/纯白页面底', '#5A6678', '#FFFFFF'],
    ['次要灰文/承托区', '#5A6678', '#F5F7FA'],
    ['主蓝/纯白页面底', '#3B5BFF', '#FFFFFF'],
    ['主蓝/承托区', '#3B5BFF', '#F5F7FA'],
    ['白字/主蓝按钮', '#FFFFFF', '#3B5BFF']
  ];
  for (const [label, fg, bg] of lightPairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${label} 对比度 ${ratio.toFixed(2)}:1 < 4.5:1`);
  }
});

test('R6 37 页全覆盖、demo/ui-preview 守卫完好、无越权数据库直连', () => {
  const appJson = JSON.parse(read('miniprogram/app.json'));
  assert.equal(appJson.pages.length, 41);
  assert.equal(appJson.tabBar, undefined);

  for (const p of appJson.pages) {
    const js = read(`miniprogram/${p}.js`);
    const jsClean = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    const wxml = read(`miniprogram/${p}.wxml`);
    assert.doesNotMatch(jsClean, /wx\.cloud\.database\s*\(/, `${p} 不得绕过 services/api 直连数据库`);
    assert.doesNotMatch(jsClean, /wx\.cloud\.callFunction\s*\(/, `${p} 不得绕过 services/api 直接调用云函数`);
    if (p === 'pages/ui-preview/ui-preview') {
      assert.match(wxml, /pv-page/);
      assert.match(jsClean, /checkDemoAccess/);
      assert.doesNotMatch(jsClean, /services\/api/);
    } else if (p === 'pages/demo/demo') {
      assert.match(wxml, /jg-page/);
      assert.match(jsClean, /checkDemoAccess/);
      assert.doesNotMatch(jsClean, /services\/api/);
    } else {
      assert.match(wxml, /jg-page/);
      assert.match(wxml, /jg-enter-fwd/);
    }
  }

  assert.ok(fs.existsSync(path.join(ROOT, 'docs/V1.6.5_黑科技蓝设计规范.md')), '缺少黑科技蓝设计规范文档');
  assert.ok(fs.existsSync(path.join(ROOT, 'docs/V1.6.5_新粗野横向Deck设计规范.md')), '缺少 R8 新粗野横向 Deck 设计规范文档');
  assert.ok(fs.existsSync(path.join(ROOT, 'docs/V1.6.5_靛紫设计规范.md')), '缺少 R9 靛紫设计规范文档');
});

test('R9 四大角色工作台与 3 个高频核心页采用独立异构 Bento 布局，全站零 jg-action-dock 与日夜切换残留', () => {
  const appJson = JSON.parse(read('miniprogram/app.json'));
  for (const p of appJson.pages) {
    const wxml = read(`miniprogram/${p}.wxml`);
    assert.doesNotMatch(wxml, /<jg-action-dock/, `${p} 不得再挂载旧版底部 5 项跳转坞 jg-action-dock`);
  }

  const coreChecks = [
    ['pages/student/student', /jg-bento-row/, '学生端应采用非对称 Bento 首屏'],
    ['pages/coach/coach', /jg-swipe-box/, '教练端应采用分诊队列与实时考勤指挥卡'],
    ['pages/admin/admin', /jg-bento-2x2/, '开发者端应采用 2x2 系统健康遥测 Bento'],
    ['pages/parent/parent', /jg-seg-bar/, '家长端应采用只读关爱概览与分段导航'],
    ['pages/performance-leaderboard/performance-leaderboard', /jg-podium/, '排行榜应采用前三领奖台 + 成绩表'],
    ['pages/student-attendance/student-attendance', /jg-seg-bar/, '签到页应采用三段胶囊导航与脉冲反馈'],
    ['pages/coach-plan-edit/coach-plan-edit', /jg-stepper/, '计划编辑页应采用连线三步步骤条']
  ];
  for (const [p, re, msg] of coreChecks) {
    const wxml = read(`miniprogram/${p}.wxml`);
    assert.match(wxml, re, msg);
    assert.doesNotMatch(wxml, /<swiper/, `${p} 不得沿用旧版 R8 横向 swiper Deck`);
    assert.doesNotMatch(wxml, /show-daylight-toggle|jg-daylight/, `${p} 不得保留日夜切换`);
  }
});

test('R9 Bento 圆角柔阴影与双栏表格/底部抽屉/全屏图表舞台落地验证', () => {
  const appWxss = read('miniprogram/app.wxss').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(appWxss, /--jg-radius-card:\s*24rpx/, 'app.wxss 应采用 24rpx 圆角成品卡片语言');
  assert.match(appWxss, /--jg-shadow-card:/, 'app.wxss 应采用柔和多层软阴影');
  assert.match(appWxss, /\.jg-bento-row/, 'app.wxss 应提供 Bento 非对称网格类');
  assert.match(appWxss, /\.jg-seg-bar/, 'app.wxss 应提供胶囊分段切换类');
  assert.match(appWxss, /\.jg-podium/, 'app.wxss 应提供领奖台类');
  assert.match(appWxss, /\.jg-stepper/, 'app.wxss 应提供连线步骤条类');

  const motionWxs = read('miniprogram/utils/motion.wxs');
  assert.match(motionWxs, /onPressStart/, 'motion.wxs 必须提供渲染层按钮按压反馈函数');
  assert.match(motionWxs, /onDrawerStart/, 'motion.wxs 必须提供渲染层底部抽屉下滑手势函数');

  const tablePages = [
    'pages/student/student',
    'pages/coach/coach',
    'pages/admin/admin',
    'pages/parent/parent',
    'pages/performance-leaderboard/performance-leaderboard',
    'pages/attendance-statistics/attendance-statistics',
    'pages/coach-performance-review/coach-performance-review'
  ];
  for (const p of tablePages) {
    assert.match(read(`miniprogram/${p}.wxml`), /jg-tbl/, `${p} 必须采用双栏连续粗野表格 jg-tbl`);
  }

  for (const p of [
    'pages/student-statistics/student-statistics',
    'pages/student-report/student-report',
    'pages/stats-workbench/stats-workbench'
  ]) {
    const wxml = read(`miniprogram/${p}.wxml`);
    assert.match(wxml, /jg-filter-bar/, `${p} 筛选条件必须收敛为顶部紧凑筛选条`);
    assert.match(wxml, /jg-drawer-sheet/, `${p} 筛选控件必须收进底部抽屉`);
    assert.match(wxml, /jg-chart-stage/, `${p} 必须采用全屏图表/遥测舞台`);
  }
});

test('R9 全站 miniprogram 严禁旧暗黑/科技蓝色值与一切日夜切换残留', () => {
  const legacyDarkOrCyan = /#(000000|0A0C10|111419|00A6FF|38BDF8|006BB3|005596|A3ADB8|F4F6F8|4B5563)\b/i;
  const daylightRe = /jg-daylight|is-daylight|uiDaylight|onToggleDaylight|show-daylight-toggle|toggledaylight|日光/;
  const files = walkFiles(path.join(ROOT, 'miniprogram'), ['.wxss', '.wxml', '.js', '.json', '.wxs']);
  const colorHits = [];
  const daylightHits = [];
  for (const file of files) {
    const clean = fs
      .readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\/.*$/gm, '');
    const cm = clean.match(legacyDarkOrCyan);
    if (cm) colorHits.push(`${path.relative(ROOT, file)} => ${cm[0]}`);
    const dm = clean.match(daylightRe);
    if (dm) daylightHits.push(`${path.relative(ROOT, file)} => ${dm[0]}`);
  }
  assert.deepEqual(colorHits, [], `全站存在旧黑底/科技蓝残留：${colorHits.join('; ')}`);
  assert.deepEqual(daylightHits, [], `全站存在日夜切换残留：${daylightHits.join('; ')}`);
});

test('R9 数字滚轮组件 jg-roll-num 零 setData 循环、等宽防抖、含减弱动效降级且已在多端挂载', () => {
  const js = read('miniprogram/components/jg-roll-num/jg-roll-num.js');
  const wxss = read('miniprogram/components/jg-roll-num/jg-roll-num.wxss');
  assert.doesNotMatch(js, /setInterval|requestAnimationFrame/, 'jg-roll-num 不得使用逐帧 setData 循环');
  assert.match(wxss, /tabular-nums/, 'jg-roll-num 必须声明 tabular-nums 等宽不抖');
  assert.match(wxss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'jg-roll-num 必须支持减弱动效降级');

  for (const p of [
    'pages/student/student',
    'pages/coach/coach',
    'pages/admin/admin',
    'pages/parent/parent',
    'pages/performance-leaderboard/performance-leaderboard',
    'pages/student-attendance/student-attendance',
    'pages/student-statistics/student-statistics',
    'pages/student-report/student-report',
    'pages/stats-workbench/stats-workbench',
    'pages/attendance-statistics/attendance-statistics',
    'pages/coach-performance-review/coach-performance-review'
  ]) {
    assert.match(read(`miniprogram/${p}.wxml`), /<jg-roll-num/, `${p} 应挂载等宽数字滚轮组件 <jg-roll-num>`);
  }
});

test('R9 Canvas 2D 环形仪表与折线图使用靛紫单主题色板、锁 DPR<=2 且在 detached 清理帧', () => {
  const ringJs = read('miniprogram/components/jg-stat-ring/jg-stat-ring.js');
  const trendJs = read('miniprogram/components/trend-chart/trend-chart.js');
  for (const [name, src] of [['jg-stat-ring', ringJs], ['trend-chart', trendJs]]) {
    assert.ok(src.includes('#3B5BFF') && src.includes('#7C5CFF'), `${name} 应使用主蓝 #3B5BFF 与靛紫 #7C5CFF`);
    assert.match(src, /Math\.min\(.*,\s*2\)/, `${name} Canvas DPR 必须锁定 <= 2`);
    assert.match(src, /cancelAnimationFrame/, `${name} 必须支持取消动画帧`);
    assert.match(src, /detached\s*\(\)/, `${name} 必须在 detached 清理动画帧`);
  }
});

test('R9 进度生长条、错峰入场与视图转场已在多角色页面真实落地', () => {
  for (const p of [
    'pages/student/student',
    'pages/coach/coach',
    'pages/admin/admin',
    'pages/parent/parent',
    'pages/student-attendance/student-attendance',
    'pages/coach-plan-edit/coach-plan-edit'
  ]) {
    const wxml = read(`miniprogram/${p}.wxml`);
    assert.match(wxml, /jg-prog-bar/, `${p} 应使用进度生长条 .jg-prog-bar`);
    assert.match(wxml, /jg-view-in/, `${p} 应使用平滑视图转场 .jg-view-in`);
    assert.match(wxml, /jg-stagger/, `${p} 应使用列表错峰入场 .jg-stagger`);
  }
});

test('R9-FIX 演示页三列瓦片容器同时含 jg-tiles 与 jg-tiles-3 且 app.wxss 具备独立 flex 容器规则', () => {
  const demoWxml = read('miniprogram/pages/demo/demo.wxml');
  const tileContainers = demoWxml.match(/class="[^"]*\bjg-tiles-3\b[^"]*"/g) || [];
  assert.equal(tileContainers.length, 2, `demo.wxml 应存在 2 个 jg-tiles-3 瓦片容器（实际 ${tileContainers.length}）`);
  for (const attr of tileContainers) {
    assert.match(attr, /\bjg-tiles\b/, `瓦片容器 ${attr} 必须同时包含 jg-tiles`);
    assert.match(attr, /\bjg-tiles-3\b/, `瓦片容器 ${attr} 必须包含 jg-tiles-3`);
  }

  const appWxss = read('miniprogram/app.wxss').replace(/\/\*[\s\S]*?\*\//g, '');
  const standaloneRule = appWxss.match(/\.jg-tiles-3\s*\{[^}]*\}/);
  assert.ok(standaloneRule, 'app.wxss 必须存在独立的 .jg-tiles-3 { ... } 容器规则');
  assert.match(standaloneRule[0], /display\s*:\s*flex/, '.jg-tiles-3 独立容器规则必须包含 display: flex');
  assert.match(standaloneRule[0], /flex-wrap\s*:\s*wrap/, '.jg-tiles-3 独立容器规则必须包含 flex-wrap: wrap');
});
