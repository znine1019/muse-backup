'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  validatePerformanceSubmissionPayload,
  validateStudentProfileUpdatePayload
} = require('../../cloudfunctions/api/lib/validation');

test('成绩日期接受未补零写法并统一为 ISO', () => {
  const result = validatePerformanceSubmissionPayload({
    eventCode: '100m',
    value: '11.5',
    achievedAt: '2026-10-8'
  });
  assert.equal(result.achievedAt, '2026-10-08');
});

test('计时项目成绩接受 分:秒 写法并换算为秒', () => {
  const result = validatePerformanceSubmissionPayload({
    eventCode: '800m',
    value: '1:50',
    achievedAt: '2026-10-08'
  });
  assert.equal(result.value, 110);
});

test('体考目标值接受 分:秒 写法并按项目区间校验', () => {
  const result = validateStudentProfileUpdatePayload({
    primaryEventCode: '800m',
    examGoal: { targetEventCode: '800m', targetValue: '2:05' }
  });
  assert.equal(result.examGoal.targetValue, 125);
  assert.equal(result.examGoal.targetUnit, '秒');
});

test('体考目标值越界时提示包含项目名、区间与单位', () => {
  assert.throws(
    () =>
      validateStudentProfileUpdatePayload({
        primaryEventCode: '800m',
        examGoal: { targetEventCode: '800m', targetValue: '1.5' }
      }),
    (error) => {
      assert.match(error.message, /800米/);
      assert.match(error.message, /100–600/);
      assert.match(error.message, /秒/);
      return true;
    }
  );
});
