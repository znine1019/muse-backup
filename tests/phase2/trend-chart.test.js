'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const CHART_JS = 'miniprogram/components/trend-chart/trend-chart.js';
const CHART_WXML = 'miniprogram/components/trend-chart/trend-chart.wxml';

function loadComponent() {
  const file = path.join(PROJECT_ROOT, CHART_JS);
  const source = fs.readFileSync(file, 'utf8');
  let component = null;
  const nextTickQueue = [];
  const wx = {
    nextTick: (callback) => nextTickQueue.push(callback),
    getSystemInfoSync: () => ({ pixelRatio: 2 })
  };

  vm.runInNewContext(
    source,
    {
      Component: (value) => {
        component = value;
      },
      wx,
      console
    },
    { filename: file }
  );

  assert.ok(component, 'trend-chart should register a Component');
  return { component, nextTickQueue };
}

function createContextRecorder() {
  const calls = [];
  const context = {};
  for (const name of [
    'clearRect',
    'beginPath',
    'moveTo',
    'lineTo',
    'stroke',
    'arc',
    'fill',
    'fillText',
    'scale'
  ]) {
    context[name] = (...args) => {
      calls.push({ name, args });
    };
  }
  return { context, calls };
}

function createInstance(series, options = {}) {
  const { context, calls } = createContextRecorder();
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context
  };
  const size = options.size || { width: 300, height: 180 };
  const instance = {
    data: { series, comparison: options.comparison || 'lower' },
    setData(update) {
      Object.assign(this.data, update);
    },
    createSelectorQuery() {
      return {
        select() {
          return this;
        },
        fields() {
          return this;
        },
        exec(callback) {
          callback([{ node: canvas, width: size.width, height: size.height }]);
        }
      };
    }
  };
  return { instance, canvas, calls };
}

function canvasTextLabels(calls) {
  return calls
    .filter((call) => call.name === 'fillText')
    .map((call) => call.args[0]);
}

test('empty series shows the empty state without querying the canvas', () => {
  const { component } = loadComponent();
  const { instance } = createInstance([]);
  instance.createSelectorQuery = () => {
    throw new Error('canvas should not be queried without data');
  };

  component.methods.drawChart.call(instance);

  assert.equal(instance.data.ready, false);
});

test('single point shows the current value instead of faking a trend point', () => {
  const { component } = loadComponent();
  const { instance } = createInstance([{ date: '2026-01-01', value: 12.8 }]);
  instance.createSelectorQuery = () => {
    throw new Error('single point should not query the canvas');
  };

  component.methods.drawChart.call(instance);

  assert.equal(instance.data.ready, false);
  const wxml = fs.readFileSync(path.join(PROJECT_ROOT, CHART_WXML), 'utf8');
  assert.match(wxml, /series\.length === 1/);
  assert.match(wxml, /暂无足够历史数据形成趋势/);
  assert.match(wxml, /series\[0\]\.value/);
});

test('canvas 2d uses the device pixel ratio and plots points with date labels', () => {
  const { component } = loadComponent();
  const { instance, canvas, calls } = createInstance([
    { date: '2026-01-01', value: 13.2 },
    { date: '2026-02-01', value: 12.8 }
  ]);

  component.methods.drawChart.call(instance);

  assert.equal(canvas.width, 600);
  assert.equal(canvas.height, 360);
  assert.deepEqual(calls.find((call) => call.name === 'scale').args, [2, 2]);
  assert.equal(calls.filter((call) => call.name === 'clearRect').length, 1);
  assert.equal(calls.filter((call) => call.name === 'lineTo').length, 3);
  assert.equal(calls.filter((call) => call.name === 'arc').length, 2);

  const labels = canvasTextLabels(calls);
  assert.equal(labels.length, 4);
  assert.ok(labels.includes('01-01'));
  assert.ok(labels.includes('02-01'));
});

test('canvas falls back to a stable size when layout reports zero', () => {
  const { component } = loadComponent();
  const { instance, canvas } = createInstance(
    [
      { date: '2026-01-01', value: 5.1 },
      { date: '2026-02-01', value: 5.6 }
    ],
    { size: { width: 0, height: 0 }, comparison: 'higher' }
  );

  component.methods.drawChart.call(instance);

  assert.equal(canvas.width, 640);
  assert.equal(canvas.height, 360);
});

test('chart labels key dates without printing every point', () => {
  const { component } = loadComponent();
  const series = [];
  for (let index = 0; index < 10; index += 1) {
    series.push({
      date: `2026-01-${String(index + 1).padStart(2, '0')}`,
      value: 12 + index
    });
  }
  const { instance, calls } = createInstance(series);

  component.methods.drawChart.call(instance);

  const labels = canvasTextLabels(calls);
  assert.deepEqual(labels.slice(-3), ['01-01', '01-05', '01-10']);
});

test('scheduled redraws are coalesced', () => {
  const { component, nextTickQueue } = loadComponent();
  const instance = {
    data: { series: [] },
    setData() {},
    drawCount: 0,
    drawChart() {
      this.drawCount += 1;
    }
  };

  component.methods.scheduleDraw.call(instance);
  component.methods.scheduleDraw.call(instance);
  assert.equal(nextTickQueue.length, 1);

  nextTickQueue[0]();
  assert.equal(instance.drawCount, 1);
  assert.equal(instance._drawPending, false);
  assert.equal(typeof component.observers['series, comparison'], 'function');
});

test('R9-FIX4: comparison=lower 计时项目成绩越好 y 越小（越靠上），轴顶最小值、轴底最大值，最佳点落在最高点', () => {
  const { component } = loadComponent();
  const series = [
    { date: '2026-03-05', value: 12.5 },
    { date: '2026-04-02', value: 12.2 },
    { date: '2026-05-07', value: 11.95 },
    { date: '2026-06-11', value: 11.7 }
  ];
  const { instance, calls } = createInstance(series, { comparison: 'lower' });

  component.methods.drawChart.call(instance);

  const arcs = calls.filter((c) => c.name === 'arc').map((c) => ({ x: c.args[0], y: c.args[1], r: c.args[2] }));
  assert.equal(arcs.length, 4);
  for (let i = 1; i < arcs.length; i += 1) {
    assert.ok(arcs[i].y < arcs[i - 1].y, `第 ${i} 个点应比前一点更高（y 更小）：${arcs[i].y} < ${arcs[i - 1].y}`);
  }
  assert.equal(arcs[3].r, 4.5, '最佳点（11.7秒）应使用高点半径 4.5');
  assert.equal(arcs[0].r, 3, '非最佳点应使用常规半径 3');

  /* 轴标签：左侧 x=4 的两条文本中，顶部(y 更小)为最小值 11.7，底部(y 更大)为最大值 12.5 */
  const yAxisLabels = calls
    .filter((c) => c.name === 'fillText' && c.args[1] === 4)
    .sort((a, b) => a.args[2] - b.args[2]);
  assert.equal(yAxisLabels.length, 2);
  assert.equal(yAxisLabels[0].args[0], '11.7', 'lower 纵轴顶部应标最小值');
  assert.equal(yAxisLabels[1].args[0], '12.5', 'lower 纵轴底部应标最大值');
});

test('R9-FIX4: comparison=higher 跳跃/投掷项目保持数值越大 y 越小（越靠上），轴顶最大值、轴底最小值', () => {
  const { component } = loadComponent();
  const series = [
    { date: '2026-03-18', value: 5.1 },
    { date: '2026-04-22', value: 5.35 },
    { date: '2026-06-05', value: 5.6 }
  ];
  const { instance, calls } = createInstance(series, { comparison: 'higher' });

  component.methods.drawChart.call(instance);

  const arcs = calls.filter((c) => c.name === 'arc').map((c) => ({ x: c.args[0], y: c.args[1], r: c.args[2] }));
  assert.equal(arcs.length, 3);
  for (let i = 1; i < arcs.length; i += 1) {
    assert.ok(arcs[i].y < arcs[i - 1].y, `higher 递增序列第 ${i} 点应更高（y 更小）`);
  }
  assert.equal(arcs[2].r, 4.5, '最佳点（5.6米）应使用高点半径 4.5');

  const yAxisLabels = calls
    .filter((c) => c.name === 'fillText' && c.args[1] === 4)
    .sort((a, b) => a.args[2] - b.args[2]);
  assert.equal(yAxisLabels.length, 2);
  assert.equal(yAxisLabels[0].args[0], '5.6', 'higher 纵轴顶部应标最大值');
  assert.equal(yAxisLabels[1].args[0], '5.1', 'higher 纵轴底部应标最小值');
});

test('R9-FIX4: neutral 与 load 保持数值大在上，且全站图注语义严格区分成绩、身体指标与训练负荷', () => {
  const { component } = loadComponent();
  for (const mode of ['neutral', 'load']) {
    const { instance, calls } = createInstance(
      [
        { date: '2026-03-01', value: 6 },
        { date: '2026-04-01', value: 8 }
      ],
      { comparison: mode }
    );
    component.methods.drawChart.call(instance);
    const yAxisLabels = calls
      .filter((c) => c.name === 'fillText' && c.args[1] === 4)
      .sort((a, b) => a.args[2] - b.args[2]);
    assert.equal(yAxisLabels[0].args[0], '8', `${mode} 纵轴顶部应标最大值`);
    assert.equal(yAxisLabels[1].args[0], '6', `${mode} 纵轴底部应标最小值`);
  }

  const chartWxml = fs.readFileSync(path.join(PROJECT_ROOT, CHART_WXML), 'utf8');
  assert.ok(chartWxml.includes('向上＝成绩更好'), '成绩趋势图必须包含「向上＝成绩更好」语义说明');
  assert.ok(
    chartWxml.includes('仅表示数值变化，不代表好坏'),
    'neutral 身体指标趋势图注必须写明「仅表示数值变化，不代表好坏」'
  );
  assert.ok(chartWxml.includes("'负荷变化'"), 'load 负荷曲线图注必须使用「负荷变化」且不暗示好坏');

  const statsWxml = fs.readFileSync(
    path.join(PROJECT_ROOT, 'miniprogram/pages/student-statistics/student-statistics.wxml'),
    'utf8'
  );
  assert.match(statsWxml, /comparison="load"/, 'student-statistics 的 RPE 负荷曲线应使用 comparison="load"');
});

test('R9-FIX4: 演示数据 100m / 800m 单调变快、跳远单调变远，且在坐标系中全部呈单调上升趋势', () => {
  const { component } = loadComponent();
  const demo = require(path.join(PROJECT_ROOT, 'miniprogram/demo/sport-report-demo.js'));
  const report = demo.buildDemoReport();

  const s100 = report.performanceSeries['100m'];
  const s800 = report.performanceSeries['800m'];
  const sJump = report.performanceSeries.long_jump;

  assert.ok(s100.length >= 2 && s800.length >= 2 && sJump.length >= 2);
  for (let i = 1; i < s100.length; i += 1) {
    assert.ok(s100[i].value < s100[i - 1].value, '演示 100m 序列应单调递减（越来越快）');
  }
  for (let i = 1; i < s800.length; i += 1) {
    assert.ok(s800[i].value < s800[i - 1].value, '演示 800m 序列应单调递减（越来越快）');
  }
  for (let i = 1; i < sJump.length; i += 1) {
    assert.ok(sJump[i].value > sJump[i - 1].value, '演示跳远序列应单调递增（越跳越远）');
  }

  for (const [code, comparison] of [
    ['100m', 'lower'],
    ['800m', 'lower'],
    ['long_jump', 'higher']
  ]) {
    const { instance, calls } = createInstance(report.performanceSeries[code], { comparison });
    component.methods.drawChart.call(instance);
    const arcs = calls.filter((c) => c.name === 'arc').map((c) => c.args[1]);
    for (let i = 1; i < arcs.length; i += 1) {
      assert.ok(arcs[i] < arcs[i - 1], `演示项目 ${code} 曲线应呈单调上升（y 递减）`);
    }
  }
});
