'use strict';

/**
 * 表单输入归一化与前置校验工具（纯函数，与云函数 validation.js 口径一致）
 *
 * 1. 日期归一化：接受 YYYY-M-D / YYYY-MM-DD（兼容安卓未补零日期），统一输出 YYYY-MM-DD。
 * 2. 成绩/体考目标数值解析：秒制项目支持 1:50 / 1：50 / 2:18.5 分:秒格式换算为秒。
 * 3. 即时区间提示与越界校验：带项目名、单位、合法区间和当前值。
 */

function normalizeIsoDate(raw) {
  const text = String(raw === undefined || raw === null ? '' : raw).trim();
  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) {
    return {
      ok: false,
      value: '',
      message: '请选择有效的日期（格式如 2026-10-08）。'
    };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return {
      ok: false,
      value: '',
      message: '日期不合法，请重新选择。'
    };
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return {
      ok: false,
      value: '',
      message: '日期不存在（请检查大小月或闰年）。'
    };
  }
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { ok: true, value: iso, message: '' };
}

function supportsMinuteSecond(eventDef) {
  return Boolean(eventDef && eventDef.unit === '秒' && Number(eventDef.max) >= 60);
}

function parseMetricInput(raw, eventDef) {
  const text = String(raw === undefined || raw === null ? '' : raw).trim();
  if (!text) {
    return { ok: false, empty: true, numericValue: null, message: '' };
  }
  if (eventDef && eventDef.unit === '秒') {
    const colonMatch = text.match(/^(\d{1,2})[:：](\d{1,2}(?:\.\d+)?)$/);
    if (colonMatch) {
      const minutes = Number(colonMatch[1]);
      const seconds = Number(colonMatch[2]);
      if (Number.isFinite(minutes) && Number.isFinite(seconds) && seconds < 60) {
        const total = Math.round((minutes * 60 + seconds) * 100) / 100;
        return { ok: true, empty: false, numericValue: total, fromClock: true, message: '' };
      }
      return {
        ok: false,
        empty: false,
        numericValue: null,
        message: '分:秒格式的秒数需小于 60（例如 1:50 或 2:18.5）。'
      };
    }
  }
  const num = Number(text);
  if (!Number.isFinite(num)) {
    return {
      ok: false,
      empty: false,
      numericValue: null,
      message: supportsMinuteSecond(eventDef)
        ? '请输入数字，或直接填写 1:50 这样的分:秒格式。'
        : '请输入有效的数值。'
    };
  }
  return { ok: true, empty: false, numericValue: num, fromClock: false, message: '' };
}

function buildEventHint(eventDef) {
  if (!eventDef || !eventDef.code) {
    return '';
  }
  const name = eventDef.name || eventDef.code;
  const unit = eventDef.unit || '';
  const hasRange =
    typeof eventDef.min === 'number' && typeof eventDef.max === 'number';
  const rangePart = hasRange ? `${eventDef.min}–${eventDef.max}` : '';
  const base = [name, unit, rangePart].filter(Boolean).join(' · ');
  if (supportsMinuteSecond(eventDef)) {
    return `${base}（可直接写 1:50 分:秒格式）`;
  }
  return base;
}

function validateMetricInRange(raw, eventDef, options = {}) {
  const required = Boolean(options.required);
  const label = options.label || '数值';
  const text = String(raw === undefined || raw === null ? '' : raw).trim();
  if (!text) {
    if (required) {
      return { ok: false, numericValue: null, message: `请填写${label}。` };
    }
    return { ok: true, numericValue: null, message: '' };
  }
  if (!eventDef || !eventDef.code) {
    return { ok: true, numericValue: null, message: '' };
  }
  const parsed = parseMetricInput(text, eventDef);
  if (!parsed.ok) {
    return { ok: false, numericValue: null, message: parsed.message };
  }
  const val = parsed.numericValue;
  const hasRange =
    typeof eventDef.min === 'number' && typeof eventDef.max === 'number';
  if (hasRange && (val < eventDef.min || val > eventDef.max)) {
    const unit = eventDef.unit || '';
    const currentText = parsed.fromClock ? `${text}（换算 ${val}${unit}）` : `${val}${unit}`;
    return {
      ok: false,
      numericValue: val,
      message: `${eventDef.name}${label}须在 ${eventDef.min}–${eventDef.max} ${unit}之间（当前 ${currentText}）。`
    };
  }
  return { ok: true, numericValue: val, message: '' };
}

module.exports = {
  buildEventHint,
  normalizeIsoDate,
  parseMetricInput,
  supportsMinuteSecond,
  validateMetricInRange
};
