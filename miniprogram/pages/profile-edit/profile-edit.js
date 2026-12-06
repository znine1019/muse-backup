'use strict';

const api = require('../../services/api');
const {
  getSessionDestination,
  sessionHasRole
} = require('../../utils/session');
const formInput = require('../../utils/form-input');

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function goalHintForEvent(eventDef) {
  if (!eventDef || !eventDef.code) {
    return '选择目标项目后可填写数值目标（秒制项目支持 1:50 格式）';
  }
  return formInput && typeof formInput.buildEventHint === 'function'
    ? formInput.buildEventHint(eventDef)
    : `${eventDef.name} · ${eventDef.unit || ''}`;
}

function validateGoalValue(rawValue, eventDef) {
  if (!eventDef || !eventDef.code || !formInput || typeof formInput.validateMetricInRange !== 'function') {
    return '';
  }
  const check = formInput.validateMetricInRange(rawValue, eventDef, {
    required: false,
    label: '目标数值'
  });
  return check.ok ? '' : check.message;
}

Page({
  data: {
    loading: true,
    saving: false,
    loadError: '',
    submitError: '',
    events: [],
    primaryEventIndex: 0,
    targetEventOptions: [],
    targetEventIndex: 0,
    secondaryEvents: [],
    trainingStartYear: '',
    trainingExperienceSummary: '',
    examGoal: {
      targetEventCode: '',
      targetValue: '',
      targetScore: '',
      examYear: '',
      targetSchool: '',
      note: ''
    },
    examGoalHint: '选择目标项目后可填写数值目标（秒制项目支持 1:50 格式）',
    examGoalError: '',
    measurementHeight: '',
    measurementWeight: '',
    measuredAt: todayIso(),
    todayDate: todayIso(),
    measurements: []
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

      const [profileResult, eventResult, measurementResult] = await Promise.all([
        api.getProfile(),
        api.listPerformanceEvents(),
        api.listMeasurements()
      ]);
      const profile = profileResult.profile || {};
      const activeEvents = (eventResult.events || []).map((event) => ({
        ...event,
        label: `${event.categoryLabel || '运动项目'} · ${event.name}`
      }));
      const referencedCodes = new Set([
        profile.primaryEventCode || '',
        ...(profile.secondaryEventCodes || []),
        (profile.examGoal || {}).targetEventCode || ''
      ].filter(Boolean));
      const legacyEvents = (eventResult.legacyEvents || [])
        .filter((event) => referencedCodes.has(event.code))
        .map((event) => ({ ...event, label: `历史兼容 · ${event.name}` }));
      const events = activeEvents.concat(legacyEvents);
      const primaryIndex = Math.max(
        0,
        events.findIndex((event) => event.code === profile.primaryEventCode)
      );
      const secondaryCodes = new Set(profile.secondaryEventCodes || []);
      const targetEventOptions = [
        { code: '', name: '暂不设置数值化目标', label: '暂不设置数值化目标' },
        ...events
      ];
      const targetEventCode = (profile.examGoal || {}).targetEventCode || '';
      const matchedTargetIndex = targetEventCode
        ? targetEventOptions.findIndex((event) => event.code === targetEventCode)
        : 0;
      const targetIndex = matchedTargetIndex > 0 ? matchedTargetIndex : 0;
      const targetEvent = targetEventOptions[targetIndex] || null;
      const nextExamGoal = {
        targetEventCode: '',
        targetValue: '',
        targetScore: '',
        examYear: '',
        targetSchool: '',
        note: '',
        ...(profile.examGoal || {})
      };

      this.setData({
        loading: false,
        loadError: '',
        events,
        targetEventOptions,
        primaryEventIndex: primaryIndex,
        targetEventIndex: targetIndex,
        secondaryEvents: events.map((event) => ({
          ...event,
          checked: secondaryCodes.has(event.code)
        })),
        trainingStartYear: profile.trainingStartYear || '',
        trainingExperienceSummary: profile.trainingExperienceSummary || '',
        examGoal: nextExamGoal,
        examGoalHint: goalHintForEvent(targetEvent),
        examGoalError: validateGoalValue(nextExamGoal.targetValue, targetEvent),
        measurementHeight: profile.currentHeightCm || profile.heightCm || '',
        measurementWeight: profile.currentWeightKg || profile.weightKg || '',
        measurements: measurementResult.measurements || []
      });
    } catch (error) {
      this.setData({
        loading: false,
        loadError: (error && error.message) || '档案加载失败，请重试。'
      });
    }
  },

  onPrimaryEventChange(event) {
    this.setData({ primaryEventIndex: Number(event.detail.value), submitError: '' });
  },

  onTargetEventChange(event) {
    const index = Number(event.detail.value);
    const targetEvent = this.data.targetEventOptions[index] || null;
    this.setData({
      targetEventIndex: index,
      examGoalHint: goalHintForEvent(targetEvent),
      examGoalError: validateGoalValue(this.data.examGoal.targetValue, targetEvent),
      submitError: ''
    });
  },

  onSecondaryEventChange(event) {
    const selected = new Set(event.detail.value || []);
    this.setData({
      secondaryEvents: this.data.secondaryEvents.map((item) => ({
        ...item,
        checked: selected.has(item.code)
      })),
      submitError: ''
    });
  },

  onFieldInput(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [field]: event.detail.value, submitError: '' });
  },

  onMeasuredDateChange(event) {
    const raw = (event && event.detail && event.detail.value) || '';
    const normalized =
      formInput && typeof formInput.normalizeIsoDate === 'function'
        ? formInput.normalizeIsoDate(raw)
        : { ok: true, value: raw };
    this.setData({
      measuredAt: normalized.ok ? normalized.value : raw,
      submitError: normalized.ok ? '' : normalized.message
    });
  },

  onExamGoalInput(event) {
    const field = event.currentTarget.dataset.field;
    const value = event.detail.value;
    const nextGoal = {
      ...this.data.examGoal,
      [field]: value
    };
    const targetEvent =
      this.data.targetEventOptions[this.data.targetEventIndex] || null;
    const patch = {
      examGoal: nextGoal,
      submitError: ''
    };
    if (field === 'targetValue') {
      patch.examGoalError = validateGoalValue(value, targetEvent);
    }
    this.setData(patch);
  },

  buildProfilePayload() {
    const primary = this.data.events[this.data.primaryEventIndex];
    const secondaryEventCodes = this.data.secondaryEvents
      .filter((event) => event.checked)
      .map((event) => event.code);
    const targetEvent =
      this.data.targetEventOptions[this.data.targetEventIndex] || null;
    const examGoal = {
      ...this.data.examGoal,
      targetEventCode: targetEvent ? targetEvent.code : ''
    };
    if (!examGoal.targetEventCode) {
      examGoal.targetValue = '';
    }
    // targetUnit/targetComparison 由服务端按项目目录派生，客户端不提交。
    return {
      primaryEventCode: primary ? primary.code : '',
      secondaryEventCodes,
      trainingStartYear: this.data.trainingStartYear,
      trainingExperienceSummary: this.data.trainingExperienceSummary,
      examGoal
    };
  },

  async saveProfile() {
    const targetEvent =
      this.data.targetEventOptions[this.data.targetEventIndex] || null;
    const goalErr = validateGoalValue(this.data.examGoal.targetValue, targetEvent);
    if (goalErr) {
      this.setData({ examGoalError: goalErr, submitError: goalErr });
      return;
    }

    this.setData({ saving: true, submitError: '' });
    try {
      await api.updateStudentProfile(this.buildProfilePayload());
      wx.showToast({ title: '档案已保存', icon: 'success' });
      await this.loadPage();
    } catch (error) {
      this.setData({
        submitError: (error && error.message) || '档案保存失败，请检查输入后重试。'
      });
    } finally {
      this.setData({ saving: false });
    }
  },

  async addMeasurement() {
    const dateCheck =
      formInput && typeof formInput.normalizeIsoDate === 'function'
        ? formInput.normalizeIsoDate(this.data.measuredAt)
        : { ok: Boolean(this.data.measuredAt), value: this.data.measuredAt, message: '请选择有效测量日期。' };
    if (!dateCheck.ok) {
      this.setData({ submitError: dateCheck.message });
      return;
    }

    this.setData({
      saving: true,
      submitError: '',
      measuredAt: dateCheck.value
    });
    try {
      await api.addMeasurement({
        heightCm: this.data.measurementHeight,
        weightKg: this.data.measurementWeight,
        measuredAt: dateCheck.value
      });
      wx.showToast({ title: '记录已保存', icon: 'success' });
      await this.loadPage();
    } catch (error) {
      this.setData({
        submitError: (error && error.message) || '身体记录保存失败，请检查输入后重试。'
      });
    } finally {
      this.setData({ saving: false });
    }
  }
});
