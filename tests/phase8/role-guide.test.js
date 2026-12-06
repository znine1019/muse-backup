'use strict';

/**
 * R10-4｜三端内置使用教程（首弹状态机、首页常驻入口、章节目录覆盖率、FAQ 折叠与内容守卫）测试
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const FEATURE_CATALOG = require(path.join(PROJECT_ROOT, 'miniprogram/config/feature-catalog.js'));
const GUIDE_CONTENT = require(path.join(PROJECT_ROOT, 'miniprogram/config/guide-content.js'));
const GUIDE_STORAGE = require(path.join(PROJECT_ROOT, 'miniprogram/utils/guide-storage.js'));

function read(relPath) {
  return fs.readFileSync(path.join(PROJECT_ROOT, relPath), 'utf8');
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getStorageSync(key) {
      return map.has(key) ? map.get(key) : '';
    },
    setStorageSync(key, value) {
      map.set(key, value);
    }
  };
}

function loadGuidePageVM({ pageStackDepth = 2 } = {}) {
  const file = path.join(PROJECT_ROOT, 'miniprogram/pages/guide/guide.js');
  const source = fs.readFileSync(file, 'utf8');
  let def = null;
  const calls = { pageScrollTo: [], navigateBack: [], reLaunch: [] };
  vm.runInNewContext(
    source,
    {
      require: (req) => {
        if (req.includes('config/guide-content')) return GUIDE_CONTENT;
        throw new Error(`Unexpected require: ${req}`);
      },
      Page: (v) => {
        def = v;
      },
      getApp: () => ({ globalData: { session: null } }),
      getCurrentPages: () => new Array(pageStackDepth).fill({}),
      wx: {
        pageScrollTo: (o) => calls.pageScrollTo.push(o),
        navigateBack: (o) => calls.navigateBack.push(o),
        reLaunch: (o) => calls.reLaunch.push(o)
      },
      console,
      String,
      Array,
      Object
    },
    { filename: file }
  );
  const instance = {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(patch) {
      Object.assign(this.data, patch);
    }
  };
  for (const [k, v] of Object.entries(def)) {
    if (typeof v === 'function') instance[k] = v.bind(instance);
  }
  return { instance, calls };
}

test('R10-4: 三端教程章节必须 100% 覆盖 feature-catalog.js 对应角色的全部模块键', () => {
  for (const role of ['student', 'coach', 'developer']) {
    const expectedIds = FEATURE_CATALOG.featuresForRole(role).map((item) => item.id).sort();
    const coveredIds = GUIDE_CONTENT.coveredModuleIdsForRole(role).sort();
    const missing = expectedIds.filter((id) => !coveredIds.includes(id));
    assert.deepEqual(
      missing,
      [],
      `${role} 教程章节漏掉了 feature-catalog 模块键：${missing.join(', ')}`
    );
    assert.ok(expectedIds.length >= 8, `${role} 应有完整功能目录`);
  }
});

test('R10-4: 三端各有 >=8 条 FAQ，凡提及「考勤」均带「暂不开放」说明，且无外链/电话/外部图片', () => {
  const rawSource = read('miniprogram/config/guide-content.js');
  assert.ok(!/https?:\/\//i.test(rawSource), '教程文案不得包含外部网址');
  assert.ok(!/1[3-9]\d{9}/.test(rawSource), '教程文案不得包含手机号');
  assert.ok(!/<image\b/i.test(read('miniprogram/pages/guide/guide.wxml')), '教程页不得使用外部图片');
  assert.ok(!/<image\b/i.test(read('miniprogram/components/jg-guide-modal/jg-guide-modal.wxml')), '引导弹层不得使用外部图片');

  for (const role of ['student', 'coach', 'developer']) {
    const guide = GUIDE_CONTENT.getGuideForRole(role);
    assert.ok(guide, `缺少 ${role} 教程配置`);
    assert.ok(guide.faqs.length >= 8, `${role} 常见问题不得少于 8 条（实际 ${guide.faqs.length}）`);
    assert.ok(guide.highlights.length >= 3, `${role} 首次弹窗应有核心流程卡片`);

    for (const h of guide.highlights) {
      const combined = `${h.title} ${h.desc}`;
      if (combined.includes('考勤')) {
        assert.ok(combined.includes('暂不开放'), `${role} highlight 提及考勤须标明「暂不开放」：${combined}`);
      }
    }
    for (const sec of guide.sections) {
      const combined = `${sec.title} ${sec.summary} ${sec.points.join(' ')}`;
      if (combined.includes('考勤')) {
        assert.ok(combined.includes('暂不开放'), `${role} 章节 ${sec.id} 提及考勤须标明「暂不开放」`);
      }
    }
    for (const faq of guide.faqs) {
      assert.ok(faq.question && faq.answer);
      const combined = `${faq.question} ${faq.answer}`;
      if (combined.includes('考勤')) {
        assert.ok(combined.includes('暂不开放'), `${role} FAQ ${faq.id} 提及考勤须标明「暂不开放」`);
      }
    }
  }
});

test('R10-4: 首次弹出状态机（未读弹、已读不弹、升版本再弹、切换角色互不影响、待审/演示/非本角色不弹）', () => {
  const storage = createMemoryStorage();
  const dualSession = {
    user: { id: 'usr_dual_1', status: 'active', roles: ['student', 'coach'] }
  };

  /* 1. 未读 -> 弹 */
  assert.equal(
    GUIDE_STORAGE.shouldShowFirstRunGuide({ role: 'student', session: dualSession, storage }),
    true
  );

  /* 2. 标记已读 -> 同版本不再弹 */
  GUIDE_STORAGE.markGuideSeen({ role: 'student', userId: 'usr_dual_1', storage });
  assert.equal(
    GUIDE_STORAGE.shouldShowFirstRunGuide({ role: 'student', session: dualSession, storage }),
    false
  );

  /* 3. 升版本 -> 再弹一次 */
  assert.equal(
    GUIDE_STORAGE.shouldShowFirstRunGuide({
      role: 'student',
      session: dualSession,
      version: 'V1.6.7',
      storage
    }),
    true
  );

  /* 4. 切换角色互不影响：student 已读，coach 仍首次弹出 */
  assert.equal(
    GUIDE_STORAGE.shouldShowFirstRunGuide({ role: 'coach', session: dualSession, storage }),
    true
  );

  /* 5. 待审核状态 / 演示模式 / 非该角色账号均不得弹出 */
  assert.equal(
    GUIDE_STORAGE.shouldShowFirstRunGuide({
      role: 'student',
      session: { user: { id: 'usr_pending', status: 'pending_review', roles: ['student'] } },
      storage
    }),
    false
  );
  assert.equal(
    GUIDE_STORAGE.shouldShowFirstRunGuide({
      role: 'student',
      session: dualSession,
      isDemo: true,
      storage
    }),
    false
  );
  assert.equal(
    GUIDE_STORAGE.shouldShowFirstRunGuide({
      role: 'developer',
      session: dualSession,
      storage
    }),
    false
  );
});

test('R10-4: 教程页正确渲染章节与默认收起的 FAQ 手风琴，并支持目录跳转与返回', () => {
  const { instance, calls } = loadGuidePageVM({ pageStackDepth: 2 });
  instance.onLoad({ role: 'student' });

  assert.equal(instance.data.error, '');
  assert.equal(instance.data.role, 'student');
  assert.ok(instance.data.guide.sections.length >= 6);
  assert.ok(instance.data.guide.faqs.length >= 8);
  assert.equal(instance.data.expandedFaqId, '', 'FAQ 必须默认全部收起');

  const firstFaqId = instance.data.guide.faqs[0].id;
  instance.onToggleFaq({ currentTarget: { dataset: { faqId: firstFaqId } } });
  assert.equal(instance.data.expandedFaqId, firstFaqId);
  instance.onToggleFaq({ currentTarget: { dataset: { faqId: firstFaqId } } });
  assert.equal(instance.data.expandedFaqId, '');

  instance.onJumpSection({ currentTarget: { dataset: { sectionId: 'stu-performance' } } });
  assert.equal(calls.pageScrollTo[0].selector, '#guide-stu-performance');

  instance.goBack();
  assert.equal(calls.navigateBack.length, 1);
  assert.equal(calls.navigateBack[0].delta, 1);
});

test('R10-4: 三端工作台均挂载底部教程入口与首弹组件，引导遮罩点击不直接关闭', () => {
  const modalWxml = read('miniprogram/components/jg-guide-modal/jg-guide-modal.wxml');
  assert.ok(modalWxml.includes('class="gm-mask" catchtouchmove="noop"'));
  assert.ok(!/class="gm-mask"[^>]*bindtap=/.test(modalWxml), '引导遮罩点击不得直接关闭，防止误触');
  assert.ok(modalWxml.includes('bindtap="onStart"') && modalWxml.includes('bindtap="onSkip"') && modalWxml.includes('bindtap="onClose"'));

  for (const [page, role] of [
    ['student', 'student'],
    ['coach', 'coach'],
    ['admin', 'developer']
  ]) {
    const wxml = read(`miniprogram/pages/${page}/${page}.wxml`);
    const json = JSON.parse(read(`miniprogram/pages/${page}/${page}.json`));
    assert.ok(wxml.includes('class="jg-guide-dock"'), `${page}.wxml 缺少底部教程入口栏`);
    assert.ok(wxml.includes('bindtap="goGuide"'), `${page}.wxml 缺少 goGuide 入口`);
    assert.ok(wxml.includes(`<jg-guide-modal open="{{guideModalOpen}}" role="${role}"`), `${page}.wxml 缺少首弹组件`);
    assert.equal(json.usingComponents['jg-guide-modal'], '/components/jg-guide-modal/jg-guide-modal');
  }
});
