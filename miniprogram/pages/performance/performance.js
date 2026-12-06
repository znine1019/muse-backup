'use strict';

const api = require('../../services/api');
const {
  getSessionDestination,
  sessionHasRole
} = require('../../utils/session');
const { formatPerformanceValue } = require('../../utils/performance-format');
const formInput = require('../../utils/form-input');

const STATUS_LABELS = Object.freeze({
  pending: '待教练审核',
  approved: '已审核通过',
  rejected: '未通过'
});

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

Page({
  data: {
    loading: true,
    submitting: false,
    loadError: '',
    submitError: '',
    events: [],
    eventIndex: 0,
    value: '',
    valueHint: '',
    valueError: '',
    achievedAt: todayIso(),
    todayDate: todayIso(),
    note: '',
    performances: []
  },

  onLoad() {
    this.loadPage();
  },

  async loadPage() {
    this.setData({ loading: true, loadError: '' });
    try {
      const session = await getApp().ensureSession({ force: true });
      if (!sessionHasRole(session, 'student')) {
        wx.reLaunch({ url: getSessionDestination(session).url });
        return;
      }
      const [eventResult, performanceResult] = await Promise.all([
        api.listPerformanceEvents(),
        api.listMyPerformances()
      ]);
      const events = (eventResult.events || []).map((event) => ({
        ...event,
        label: `${event.categoryLabel || '运动项目'} · ${event.name}`
      }));
      const currentEvent = events[this.data.eventIndex] || events[0] || null;
      this.setData({
        loading: false,
        loadError: '',
        events,
        valueHint: formInput.buildEventHint ? formInput.buildEventHint(currentEvent) : '',
        performances: (performanceResult.performances || []).map((item) => ({
          ...item,
          valueText: formatPerformanceValue(item.value, item.unit),
          statusLabel: STATUS_LABELS[item.status] || item.status
        }))
      });
    } catch (error) {
      this.setData({
        loading: false,
        loadError: (error && error.message) || '成绩记录加载失败，请重试。'
      });
    }
  },

  onEventChange(event) {
    const index = Number(event.detail.value);
    const selected = this.data.events[index] || null;
    const hint = formInput.buildEventHint ? formInput.buildEventHint(selected) : '';
    const check =
      this.data.value && formInput.validateMetricInRange
        ? formInput.validateMetricInRange(this.data.value, selected, { label: '成绩数值' })
        : { ok: true, message: '' };
    this.setData({
      eventIndex: index,
      valueHint: hint,
      valueError: check.ok ? '' : check.message,
      submitError: ''
    });
  },

  onDateChange(event) {
    const raw = (event && event.detail && event.detail.value) || '';
    const normalized = formInput.normalizeIsoDate ? formInput.normalizeIsoDate(raw) : { ok: true, value: raw };
    this.setData({
      achievedAt: normalized.ok ? normalized.value : raw,
      submitError: normalized.ok ? '' : normalized.message
    });
  },

  onFieldInput(event) {
    const field = event.currentTarget.dataset.field;
    const nextValue = event.detail.value;
    const patch = { [field]: nextValue, submitError: '' };
    if (field === 'value') {
      const selected = this.data.events[this.data.eventIndex] || null;
      const check = formInput.validateMetricInRange
        ? formInput.validateMetricInRange(nextValue, selected, { label: '成绩数值' })
        : { ok: true, message: '' };
      patch.valueError = check.ok ? '' : check.message;
    }
    this.setData(patch);
  },

  async submitPerformance() {
    const selectedEvent = this.data.events[this.data.eventIndex] || null;
    if (!selectedEvent) {
      this.setData({ submitError: '请先选择要申报的体育项目。' });
      return;
    }

    const valueCheck = formInput.validateMetricInRange
      ? formInput.validateMetricInRange(this.data.value, selectedEvent, {
          required: true,
          label: '成绩数值'
        })
      : { ok: Boolean(String(this.data.value || '').trim()), message: '请填写成绩数值。' };
    if (!valueCheck.ok) {
      this.setData({
        valueError: valueCheck.message,
        submitError: valueCheck.message
      });
      return;
    }

    const dateCheck = formInput.normalizeIsoDate
      ? formInput.normalizeIsoDate(this.data.achievedAt)
      : { ok: Boolean(this.data.achievedAt), value: this.data.achievedAt, message: '请选择有效日期。' };
    if (!dateCheck.ok) {
      this.setData({ submitError: dateCheck.message });
      return;
    }

    this.setData({
      submitting: true,
      submitError: '',
      valueError: '',
      achievedAt: dateCheck.value
    });
    try {
      const result = await api.submitPerformance({
        eventCode: selectedEvent.code,
        value: this.data.value,
        achievedAt: dateCheck.value,
        note: this.data.note
      });
      wx.showToast({
        title: result.duplicate ? '已有相同记录' : '已提交审核',
        icon: result.duplicate ? 'none' : 'success'
      });
      this.setData({ value: '', note: '', submitError: '', valueError: '' });
      await this.loadPage();
    } catch (error) {
      this.setData({
        submitError: (error && error.message) || '成绩提交失败，请检查填写内容后重试。'
      });
    } finally {
      this.setData({ submitting: false });
    }
  }
});
