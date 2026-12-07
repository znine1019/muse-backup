'use strict';

/**
 * R10｜V1.6.6 底部弹层三段常驻操作区（头部 + 独立滚动内容区 + 常驻底部操作区）守卫测试
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const DRAWER_PAGES = [
  'coach-performance-review',
  'coach',
  'admin',
  'performance-leaderboard',
  'stats-workbench',
  'student',
  'attendance-statistics',
  'student-report',
  'student-statistics',
  'review-portal'
];

function read(relPath) {
  return fs.readFileSync(path.join(PROJECT_ROOT, relPath), 'utf8');
}

test('R10-1: app.wxss 底部抽屉采用 flex 三段结构（85vh 上限、安全区、无 sticky/grid/blur）', () => {
  const wxss = read('miniprogram/app.wxss');
  assert.match(wxss, /\.jg-drawer-sheet\s*\{[^}]*max-height:\s*85vh/, '弹层最高不超过 85vh');
  assert.match(wxss, /\.jg-drawer-sheet\s*\{[^}]*display:\s*flex/, '弹层需采用 flex 纵向布局');
  assert.match(wxss, /\.jg-drawer-sheet\s*\{[^}]*flex-direction:\s*column/, '弹层需采用 column 主轴');
  assert.match(wxss, /\.jg-drawer-sheet\s*\{[^}]*overflow:\s*hidden/, '外层容器禁止整块滚动');
  assert.match(wxss, /\.jg-drawer-top\s*\{[^}]*flex-shrink:\s*0/, '头部区域必须常驻不压缩');
  assert.match(wxss, /\.jg-drawer-body\s*\{[^}]*flex:\s*1/, '内容区必须可独立滚动');
  assert.match(
    wxss,
    /\.jg-drawer-foot\s*\{[^}]*flex-shrink:\s*0[^}]*env\(safe-area-inset-bottom\)/,
    '底部操作区必须常驻且避开 iPhone 底部安全区'
  );
  const wxssNoComments = wxss.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(
    wxss,
    /@keyframes jg-enter-fwd-kf\s*\{[\s\S]*?100%\s*\{[^}]*transform:\s*none/,
    '页面入场动画结束必须归位 transform: none'
  );
  assert.ok(
    !/\.jg-enter-fwd\s*\{[^}]*\bforwards\b/.test(wxssNoComments),
    '.jg-enter-fwd 禁止保留 forwards，避免 Blink/WebKit 持续占据 transform 复合层导致后代 position: fixed 抽屉与底栏错位'
  );
  assert.ok(!/position:\s*sticky/i.test(wxssNoComments), '禁止使用小程序不可靠的 position: sticky');
  assert.ok(!/display:\s*grid/i.test(wxssNoComments), '禁止使用 CSS Grid');
  assert.ok(!/backdrop-filter|filter:\s*blur/i.test(wxssNoComments), '禁止使用模糊滤镜');
});

test('R10-1: 全站 9 个带底部弹层的页面全部采用三段结构（scroll-view 内容区与常驻操作区分离，遮罩阻止穿透滚动）', () => {
  for (const page of DRAWER_PAGES) {
    const wxml = read(`miniprogram/pages/${page}/${page}.wxml`);
    const js = read(`miniprogram/pages/${page}/${page}.js`);
    const maskCount = (wxml.match(/class="jg-drawer-mask"/g) || []).length;
    assert.ok(maskCount >= 1, `${page}.wxml 应包含底部弹层`);

    const catchTouchCount = (wxml.match(/class="jg-drawer-mask"\s+catchtouchmove="noop"/g) || []).length;
    assert.equal(catchTouchCount, maskCount, `${page}.wxml 每个弹层遮罩都必须阻止背景穿透滚动`);
    assert.match(js, /\bnoop\s*\(/, `${page}.js 必须定义 noop 方法配合 catchtouchmove`);

    assert.ok(wxml.includes('class="jg-drawer-top"'), `${page}.wxml 缺少固定头部 .jg-drawer-top`);
    assert.match(
      wxml,
      /<scroll-view[^>]*scroll-y[^>]*class="jg-drawer-body"/,
      `${page}.wxml 内容区必须使用 scroll-view.jg-drawer-body`
    );
    assert.ok(wxml.includes('class="jg-drawer-foot"'), `${page}.wxml 缺少常驻底部操作区 .jg-drawer-foot`);
  }
});

test('R10-1: 成绩审核与注册审批弹层的通过/驳回按钮均位于 scroll-view 之外的 .jg-drawer-foot', () => {
  for (const page of ['coach-performance-review', 'coach', 'admin']) {
    const wxml = read(`miniprogram/pages/${page}/${page}.wxml`);
    const footBlocks = wxml.match(/<view class="jg-drawer-foot">[\s\S]*?<\/view>\s*(?:<\/block>|<\/view>)/g) || [];
    const footCombined = footBlocks.join('\n');
    assert.ok(
      footCombined.includes('data-decision="approve"') && footCombined.includes('data-decision="reject"'),
      `${page}.wxml 的通过/驳回按钮必须位于常驻底部操作区 .jg-drawer-foot`
    );
  }
});
