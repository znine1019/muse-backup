'use strict';

/**
 * R9-FIX3｜Demo 端与正式页面一致性 & 全站语义化 SVG 图标自动守卫测试
 *
 * 永久兜底规则：
 *   1. student-demo 与 parent-demo 的模块 key 集合分别与 feature-catalog.js 对应角色完全一致（不多、不少）
 *   2. 学生 demo 的「运动数据报告」直跳 /pages/student-report/student-report?demo=1，无简化版详情模板，且原有守卫不被绕过
 *   3. 家长 demo 的 7 个只读分区 ID 顺序与正式版 pages/parent/parent.wxml 完全一致，共享核心组件且严格只读
 *   4. demo 页与正式页复用同一套 jg- 组件类，不存在演示专用简化版布局类
 *   5. 全站扫描不存在任何 <view class="jg-tile-ic">单字</view>（命中数严格为 0）
 *   6. 每个语义化图标 key 在 app.wxss 中同时具备 #0B1220 与 #FFFFFF 双色内联 SVG 定义，且未知 key 兜底中性圆点
 *   7. README.md 与 docs/V1.6.5_靛紫设计规范.md 均已写明「DEMO 同步守则」
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const FEATURE_CATALOG = require(path.join(PROJECT_ROOT, 'miniprogram/config/feature-catalog.js'));
const STUDENT_DEMO = require(path.join(PROJECT_ROOT, 'miniprogram/demo/student-demo.js'));
const PARENT_DEMO = require(path.join(PROJECT_ROOT, 'miniprogram/demo/parent-demo.js'));

function read(relPath) {
  return fs.readFileSync(path.join(PROJECT_ROOT, relPath), 'utf8');
}

function walkWxmlFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkWxmlFiles(full, out);
    } else if (entry.name.endsWith('.wxml')) {
      out.push(full);
    }
  }
  return out;
}

function loadDemoPageVM({ envAllowed = true, role = 'developer' } = {}) {
  const source = read('miniprogram/pages/demo/demo.js');
  let page = null;
  const calls = { navigateTo: [], redirectTo: [], reLaunch: [], pageScrollTo: [] };
  const wx = {
    navigateTo: (o) => calls.navigateTo.push(o.url),
    redirectTo: (o) => calls.redirectTo.push(o.url),
    reLaunch: (o) => calls.reLaunch.push(o.url),
    pageScrollTo: (o) => calls.pageScrollTo.push(o),
    removeStorageSync: () => {}
  };
  vm.runInNewContext(
    source,
    {
      require: (req) => {
        if (req.includes('demo/demo-guard')) {
          return {
            DEMO_MARKER: 'DEMO｜虚构演示数据',
            DEMO_NOTICE: '仅用于功能及界面预览。',
            checkDemoAccess: () =>
              envAllowed && role === 'developer'
                ? { ok: true, reason: '' }
                : { ok: false, reason: '无权进入演示' },
            clearDemoState: () => {},
            isSupportedDemoRole: (r) => r === 'student' || r === 'parent',
            roleLabel: (r) => ({ student: '学生端', parent: '家长端' }[r] || '')
          };
        }
        if (req.includes('demo/student-demo')) return STUDENT_DEMO;
        if (req.includes('demo/parent-demo')) return PARENT_DEMO;
        if (req.includes('utils/session')) {
          return { getSessionDestination: () => ({ url: '/pages/admin/admin' }) };
        }
        throw new Error(`Unexpected require: ${req}`);
      },
      Page: (def) => {
        page = def;
      },
      getApp: () => ({
        ensureSession: async () => ({ user: { id: 'u1', status: 'active', roles: [role] } })
      }),
      wx,
      console,
      Date,
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      Promise,
      JSON,
      encodeURIComponent,
      getCurrentPages: () => [{}]
    },
    { filename: 'miniprogram/pages/demo/demo.js' }
  );
  const instance = {
    data: JSON.parse(JSON.stringify(page.data)),
    setData(patch) {
      Object.assign(this.data, patch);
    }
  };
  for (const [k, v] of Object.entries(page)) {
    if (typeof v === 'function') instance[k] = v.bind(instance);
  }
  return { instance, calls };
}

async function flush() {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setImmediate(r));
  }
}

/* ------------------------------------------- 1. 模块目录 key 集合严格一致 */

test('R9-FIX3：学生端 demo 模块 key 集合与 feature-catalog student 完全一致', () => {
  const catalogIds = FEATURE_CATALOG.featuresForRole('student').map((item) => item.id).sort();
  const demoIds = STUDENT_DEMO.catalog.map((item) => item.id).sort();
  assert.deepEqual(
    demoIds,
    catalogIds,
    `学生 demo 与 feature-catalog 不一致：demo=[${demoIds}] vs catalog=[${catalogIds}]`
  );
  assert.equal(demoIds.length, 12);
});

test('R9-FIX3：家长端 demo 模块 key 集合与 feature-catalog parent 完全一致', () => {
  const catalogIds = FEATURE_CATALOG.featuresForRole('parent').map((item) => item.id).sort();
  const demoIds = PARENT_DEMO.catalog.map((item) => item.id).sort();
  assert.deepEqual(
    demoIds,
    catalogIds,
    `家长 demo 与 feature-catalog 不一致：demo=[${demoIds}] vs catalog=[${catalogIds}]`
  );
  assert.equal(demoIds.length, 9);
});

/* ------------------------------------------- 2. 学生 demo 运动报告直跳真实报告页 */

test('R9-FIX3：学生 demo 点击「运动数据报告」直跳 /pages/student-report/student-report?demo=1', async () => {
  const { instance, calls } = loadDemoPageVM();
  await instance.onLoad({ role: 'student' });
  await flush();

  instance.goModule({ currentTarget: { dataset: { module: 'student-report' } } });
  instance.goModule({ currentTarget: { dataset: { module: 'report' } } });

  assert.deepEqual(calls.navigateTo, [
    '/pages/student-report/student-report?demo=1',
    '/pages/student-report/student-report?demo=1'
  ]);
});

test('R9-FIX3：直达 ?role=student&module=student-report 在通过守卫后重定向到真实报告页，未通过守卫则拒绝', async () => {
  const allowed = loadDemoPageVM({ envAllowed: true, role: 'developer' });
  await allowed.instance.onLoad({ role: 'student', module: 'student-report' });
  await flush();
  assert.deepEqual(allowed.calls.redirectTo, ['/pages/student-report/student-report?demo=1']);

  const denied = loadDemoPageVM({ envAllowed: false, role: 'developer' });
  await denied.instance.onLoad({ role: 'student', module: 'student-report' });
  await flush();
  assert.deepEqual(denied.calls.redirectTo, []);
  assert.deepEqual(denied.calls.navigateTo, []);
  assert.equal(denied.instance.data.ready, false);
  assert.ok(denied.instance.data.error);

  /* student-report 自身仍保留 isDemoAllowed 与 developer 角色校验 */
  const reportJs = read('miniprogram/pages/student-report/student-report.js');
  assert.match(reportJs, /isDemoAllowed\(\)/, 'student-report 必须保留 isDemoAllowed 校验');
  assert.match(reportJs, /sessionHasRole\(session,\s*'developer'\)/, 'student-report 必须保留 developer 身份校验');
});

/* ------------------------------------------- 3. 家长 demo 与正式家长页结构、分区与只读一致 */

test('R9-FIX3：家长 demo 的分区锚点 ID 顺序与正式版 pages/parent/parent.wxml 完全一致', () => {
  const parentWxml = read('miniprogram/pages/parent/parent.wxml');
  const demoWxml = read('miniprogram/pages/demo/demo.wxml');

  const extractSections = (source) =>
    Array.from(source.matchAll(/id="(sec-[a-z-]+)"/g), (match) => match[1]);

  const liveSections = extractSections(parentWxml);
  const demoSections = extractSections(demoWxml);

  assert.deepEqual(liveSections, [
    'sec-overview',
    'sec-plans',
    'sec-performance',
    'sec-attendance',
    'sec-feedback',
    'sec-events',
    'sec-account'
  ]);
  assert.deepEqual(
    demoSections,
    liveSections,
    `家长 demo 分区顺序 [${demoSections}] 必须与正式家长页 [${liveSections}] 完全一致`
  );
});

test('R9-FIX3：家长 demo 复用正式家长页共享组件与交互（翻面卡/出勤环/滚轮/四段胶囊/展开明细）且严格只读', async () => {
  const demoWxml = read('miniprogram/pages/demo/demo.wxml');
  const parentStart = demoWxml.indexOf('<!-- ========== 4. 家长演示工作台');
  const parentEnd = demoWxml.indexOf('<view class="jg-note">\n      <view>\n        <view class="jg-note-t">演示预览安全边界');
  assert.ok(parentStart > 0 && parentEnd > parentStart, '应能定位家长演示工作台模板区块');
  const parentBlock = demoWxml.slice(parentStart, parentEnd);

  for (const token of [
    '<jg-flip-card',
    '<jg-stat-ring',
    '<jg-roll-num',
    '<jg-empty',
    'jg-prog-bar',
    'jg-seg-bar',
    'jg-reveal',
    'jg-bento-tile',
    'jg-band',
    'jg-tbl',
    'togglePlanDetail',
    'onParentTabSelect'
  ]) {
    assert.ok(parentBlock.includes(token), `家长演示块应复用正式版组件/样式/交互：${token}`);
  }

  /* 严格只读：家长演示区块内部不得出现 <button 写入按钮 */
  assert.ok(!/<button\b/.test(parentBlock), '家长演示工作台内不得出现任何写入按钮');

  /* 验证展开训练计划与四段胶囊切换交互正常 */
  const { instance } = loadDemoPageVM();
  await instance.onLoad({ role: 'parent' });
  await flush();

  assert.equal(instance.data.parentTab, 0);
  instance.onParentTabSelect({ currentTarget: { dataset: { index: '1' } } });
  assert.equal(instance.data.parentTab, 1);

  const firstPlanId = instance.data.parent.plans[0].planId;
  assert.ok(instance.data.parent.plans[0].items.length > 0, '演示计划应包含可展开的训练明细');
  instance.togglePlanDetail({ currentTarget: { dataset: { planId: firstPlanId } } });
  assert.equal(instance.data.expandedPlanId, firstPlanId);
  instance.togglePlanDetail({ currentTarget: { dataset: { planId: firstPlanId } } });
  assert.equal(instance.data.expandedPlanId, '');
});

test('R9-FIX3：demo.wxss 不存在演示专用简化版布局类，与正式版共享 jg- 组件体系', () => {
  const demoWxss = read('miniprogram/pages/demo/demo.wxss');
  const classes = Array.from(demoWxss.matchAll(/\.([a-z][a-z0-9-]*)/g), (m) => m[1]);
  const demoOnly = classes.filter((c) => c.startsWith('demo-'));
  const allowedDemoShell = new Set([
    'demo-banner',
    'demo-banner-t',
    'demo-banner-m',
    'demo-detail-body',
    'demo-state-actions'
  ]);
  for (const cls of demoOnly) {
    assert.ok(allowedDemoShell.has(cls), `不允许新增演示专用布局类 .${cls}，请复用 jg- 组件类`);
  }
});

/* ------------------------------------------- 4. 全站零单字瓦片图标 & 内联 SVG 双色守卫 */

test('R9-FIX3：全站扫描不存在任何 <view class="jg-tile-ic">单字</view>（命中数 = 0）', () => {
  const files = walkWxmlFiles(path.join(PROJECT_ROOT, 'miniprogram'));
  const hits = [];
  const singleCharRe = /<view\s+class="[^"]*\bjg-tile-ic\b[^"]*"[^>]*>([^<]+)<\/view>/g;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    let match;
    while ((match = singleCharRe.exec(content)) !== null) {
      const inner = match[1].trim();
      if (inner.length > 0) {
        hits.push(`${path.relative(PROJECT_ROOT, file)}: ${match[0]}`);
      }
    }
  }
  assert.equal(hits.length, 0, `发现未替换的单字瓦片图标：\n${hits.join('\n')}`);
});

test('R9-FIX3：feature-catalog 与 demo 目录全部 21+ 条目使用语义化英文 icon key，无单字汉字', () => {
  const semanticKeyRe = /^[a-z][a-z0-9-]*$/;
  const allIconKeys = new Set();

  for (const role of FEATURE_CATALOG.ROLE_ORDER) {
    for (const item of FEATURE_CATALOG.featuresForRole(role)) {
      assert.match(
        String(item.icon || ''),
        semanticKeyRe,
        `feature-catalog ${role}/${item.id} 缺少合法语义化 icon key（当前：${item.icon}）`
      );
      allIconKeys.add(item.icon);
    }
  }

  for (const item of [...STUDENT_DEMO.catalog, ...PARENT_DEMO.catalog]) {
    assert.match(
      String(item.icon || ''),
      semanticKeyRe,
      `demo ${item.id} 缺少合法语义化 icon key（当前：${item.icon}）`
    );
    allIconKeys.add(item.icon);
  }

  /* 静态页面中使用的 jg-ic-* 也全部收集核验 */
  for (const pagePath of ['miniprogram/pages/student/student.wxml', 'miniprogram/pages/coach/coach.wxml']) {
    const wxml = read(pagePath);
    for (const m of wxml.matchAll(/\bjg-ic-([a-z0-9-]+)\b/g)) {
      allIconKeys.add(m[1]);
    }
  }

  /* 每个 key 必须在 app.wxss 同时定义 #0B1220（浅底）与 #FFFFFF（主蓝底）两套内联 SVG */
  const appWxss = read('miniprogram/app.wxss');
  assert.match(
    appWxss,
    /\.jg-tile-ic\s*\{[^}]*background-image:\s*url\("data:image\/svg\+xml;utf8,[^"]*%230B1220[^"]*"\)/,
    '.jg-tile-ic 必须内置墨黑中性圆点兜底 SVG'
  );
  assert.match(
    appWxss,
    /\.jg-tile-accent\s+\.jg-tile-ic\s*\{[^}]*background-image:\s*url\("data:image\/svg\+xml;utf8,[^"]*%23FFFFFF[^"]*"\)/,
    '.jg-tile-accent .jg-tile-ic 必须内置纯白中性圆点兜底 SVG'
  );

  for (const key of allIconKeys) {
    const inkRule = new RegExp(
      `\\.jg-tile-ic\\.jg-ic-${key}\\s*\\{\\s*background-image:\\s*url\\("data:image/svg\\+xml;utf8,[^"]*%230B1220[^"]*"\\);\\s*\\}`
    );
    const whiteRule = new RegExp(
      `\\.jg-tile-accent\\s+\\.jg-tile-ic\\.jg-ic-${key}\\s*\\{\\s*background-image:\\s*url\\("data:image/svg\\+xml;utf8,[^"]*%23FFFFFF[^"]*"\\);\\s*\\}`
    );
    assert.match(appWxss, inkRule, `app.wxss 缺少图标 .jg-ic-${key} 的墨黑 #0B1220 SVG 定义`);
    assert.match(appWxss, whiteRule, `app.wxss 缺少图标 .jg-ic-${key} 的纯白 #FFFFFF SVG 定义`);
  }

  /* 检查 SVG 描边规格与零外链：viewBox 0 0 24 24 / stroke-width 1.8 / fill none / 无 http(s) */
  const svgUris = appWxss.match(/data:image\/svg\+xml;utf8,[^"]+/g) || [];
  assert.ok(svgUris.length >= allIconKeys.size * 2 + 2, 'SVG data URI 数量应覆盖所有双色图标与兜底');
  for (const uri of svgUris) {
    assert.ok(uri.includes("viewBox='0 0 24 24'"), 'SVG 必须使用 24×24 viewBox');
    assert.ok(uri.includes("stroke-width='1.8'"), 'SVG 必须使用 1.8 描边宽度');
    assert.ok(uri.includes("fill='none'"), 'SVG 必须使用纯描边 fill=none');
    assert.ok(
      uri.includes('%230B1220') || uri.includes('%23FFFFFF'),
      'SVG 描边颜色仅允许 #0B1220 或 #FFFFFF'
    );
    assert.ok(!/https?:\/\//i.test(uri.replace("http://www.w3.org/2000/svg", '')), 'SVG 不得含任何外部网络 URL');
  }
});

/* ------------------------------------------- 5. DEMO 同步守则已写入规范文档与 README */

test('R9-FIX3：README.md 与 V1.6.5 靛紫设计规范均已写明「DEMO 同步守则」', () => {
  for (const docPath of ['README.md', 'docs/V1.6.5_靛紫设计规范.md']) {
    const content = read(docPath);
    assert.match(content, /##\s*(?:\d+\.\s*)?DEMO 同步守则/, `${docPath} 缺少「DEMO 同步守则」章节`);
    assert.ok(content.includes('不涉及 demo'), `${docPath} 应注明「不涉及 demo」提交例外声明规则`);
    assert.ok(content.includes('student-demo.js') && content.includes('parent-demo.js'), `${docPath} 应明确列出需同步的 demo 文件`);
  }
});
