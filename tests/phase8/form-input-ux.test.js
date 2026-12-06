'use strict';

/**
 * R10-3｜错误文案拆分、picker 日期归一化、体考目标区间提示与即时校验测试
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const formInput = require(path.join(PROJECT_ROOT, 'miniprogram/utils/form-input.js'));

const EVENT_800M = {
  code: '800m',
  name: '800米',
  unit: '秒',
  comparison: 'lower',
  min: 100,
  max: 600
};
const EVENT_JUMP = {
  code: 'long_jump',
  name: '跳远',
  unit: '米',
  comparison: 'higher',
  min: 1,
  max: 9.5
};

function loadPageVM(relPath, apiStub = {}) {
  const file = path.join(PROJECT_ROOT, relPath);
  const source = fs.readFileSync(file, 'utf8');
  let def = null;
  vm.runInNewContext(
    source,
    {
      require: (req) => {
        if (req.includes('services/api')) return apiStub;
        if (req.includes('utils/session')) {
          return {
            getSessionDestination: () => ({ url: '/pages/index/index' }),
            sessionHasRole: () => true
          };
        }
        if (req.includes('utils/performance-format')) {
          return { formatPerformanceValue: (v, u) => `${v} ${u}` };
        }
        if (req.includes('utils/form-input')) return formInput;
        return {};
      },
      Page: (value) => {
        def = value;
      },
      getApp: () => ({
        ensureSession: async () => ({ user: { id: 'u1', status: 'active', roles: ['student'] } })
      }),
      wx: {
        showToast: () => {},
        reLaunch: () => {}
      },
      console,
      Date,
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      Promise,
      Set,
      JSON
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
  return instance;
}

test('R10-3: 日期归一化将未补零写法转为 YYYY-MM-DD 并拒绝非法日期', () => {
  assert.deepEqual(formInput.normalizeIsoDate('2026-10-8'), {
    ok: true,
    value: '2026-10-08',
    message: ''
  });
  assert.deepEqual(formInput.normalizeIsoDate('2026-3-5'), {
    ok: true,
    value: '2026-03-05',
    message: ''
  });
  assert.equal(formInput.normalizeIsoDate('2026-02-30').ok, false);
  assert.equal(formInput.normalizeIsoDate('').ok, false);
});

test('R10-3: 体考目标支持 1:50 / 1：50 分:秒格式，越界即时提示项目名、区间、单位与当前值', () => {
  const hint = formInput.buildEventHint(EVENT_800M);
  assert.ok(hint.includes('800米') && hint.includes('秒') && hint.includes('100–600') && hint.includes('1:50'));

  const okColon = formInput.validateMetricInRange('1:50', EVENT_800M, { label: '目标数值' });
  assert.equal(okColon.ok, true);
  assert.equal(okColon.numericValue, 110);

  const okFullWidth = formInput.validateMetricInRange('2：15', EVENT_800M, { label: '目标数值' });
  assert.equal(okFullWidth.ok, true);
  assert.equal(okFullWidth.numericValue, 135);

  const outOfRange = formInput.validateMetricInRange('0:50', EVENT_800M, { label: '目标数值' });
  assert.equal(outOfRange.ok, false);
  assert.ok(outOfRange.message.includes('800米'));
  assert.ok(outOfRange.message.includes('100–600'));
  assert.ok(outOfRange.message.includes('秒'));
  assert.ok(outOfRange.message.includes('50'));

  const jumpOut = formInput.validateMetricInRange('12', EVENT_JUMP, { label: '目标数值' });
  assert.equal(jumpOut.ok, false);
  assert.ok(jumpOut.message.includes('跳远') && jumpOut.message.includes('1–9.5'));
});

test('R10-3: performance 与 profile-edit 均改用 picker mode=date 且拆分加载失败与提交/保存失败状态', async () => {
  const perfWxml = fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/pages/performance/performance.wxml'), 'utf8');
  const profWxml = fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/pages/profile-edit/profile-edit.wxml'), 'utf8');

  assert.ok(!perfWxml.includes('type="date"'), 'performance.wxml 不应残留原生 input type=date');
  assert.ok(!profWxml.includes('type="date"'), 'profile-edit.wxml 不应残留原生 input type=date');
  assert.match(perfWxml, /<picker[^>]*mode="date"/);
  assert.match(profWxml, /<picker[^>]*mode="date"/);

  assert.ok(perfWxml.includes('成绩信息加载失败') && perfWxml.includes('成绩提交失败'));
  assert.ok(profWxml.includes('档案加载失败') && profWxml.includes('保存失败'));

  /* performance 提交失败只写 submitError，不污染 loadError */
  let submittedPayload = null;
  const perf = loadPageVM('miniprogram/pages/performance/performance.js', {
    listPerformanceEvents: async () => ({ events: [EVENT_800M] }),
    listMyPerformances: async () => ({ performances: [] }),
    submitPerformance: async (payload) => {
      submittedPayload = payload;
      throw new Error('网络超时');
    }
  });
  await perf.loadPage();
  perf.onDateChange({ detail: { value: '2026-10-8' } });
  assert.equal(perf.data.achievedAt, '2026-10-08', '未补零日期应立即归一化');
  perf.onFieldInput({ currentTarget: { dataset: { field: 'value' } }, detail: { value: '1:50' } });
  await perf.submitPerformance();
  assert.equal(submittedPayload.achievedAt, '2026-10-08');
  assert.equal(perf.data.loadError, '');
  assert.equal(perf.data.submitError, '网络超时');

  /* profile-edit 输入越界体考目标即时报错，不等待提交后才报错 */
  const prof = loadPageVM('miniprogram/pages/profile-edit/profile-edit.js', {
    getProfile: async () => ({ profile: {} }),
    listPerformanceEvents: async () => ({ events: [EVENT_800M, EVENT_JUMP], legacyEvents: [] }),
    listMeasurements: async () => ({ measurements: [] }),
    updateStudentProfile: async () => {
      throw new Error('不应在前端越界时提交');
    }
  });
  await prof.loadPage();
  prof.onTargetEventChange({ detail: { value: 1 } });
  assert.ok(prof.data.examGoalHint.includes('800米') && prof.data.examGoalHint.includes('100–600'));
  prof.onExamGoalInput({ currentTarget: { dataset: { field: 'targetValue' } }, detail: { value: '40' } });
  assert.ok(prof.data.examGoalError.includes('800米') && prof.data.examGoalError.includes('100–600'));
  await prof.saveProfile();
  assert.equal(prof.data.loadError, '');
  assert.ok(prof.data.submitError.includes('800米'));
});
