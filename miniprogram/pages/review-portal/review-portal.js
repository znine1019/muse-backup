'use strict';

const api = require('../../services/api');
const {
  PERFORMANCE_EVENT_OPTIONS,
  ROLE_SUB_TABS,
  ROLE_TABS
} = require('../../demo/review-demo-catalog');
const {
  clearReviewSession,
  getReviewSession,
  saveReviewSession
} = require('../../utils/review-session');

const ROLE_META = Object.freeze({
  student: {
    title: '学生工作台（审核演示）',
    meta: '体验训练计划、成绩申报、排行榜、运动报告曲线、反馈、赛事意向与通知已读。',
    label: '学生'
  },
  coach: {
    title: '教练工作台（审核演示）',
    meta: '体验成绩审核与排行更新、我的组员名单、发布计划、反馈点评、赛事审核与通知。',
    label: '教练'
  },
  developer: {
    title: '开发者工作台（审核演示）',
    meta: '体验实名注册审批、家长关联核验、账号治理与隔离检索、训练组教练范围管理。',
    label: '开发者'
  },
  parent: {
    title: '家长工作台（审核演示）',
    meta: '家长视角严格只读：仅查看关联虚构学生的公开计划、已审核成绩趋势与通知。',
    label: '家长只读'
  }
});

Page({
  data: {
    role: 'student',
    roleTabs: ROLE_TABS,
    subTabs: ROLE_SUB_TABS.student,
    subTab: 'overview',
    headTitle: ROLE_META.student.title,
    headMeta: ROLE_META.student.meta,
    headRoleLabel: ROLE_META.student.label,

    loading: true,
    busy: false,
    error: '',
    sessionExpired: false,
    toastMessage: '',
    snapshot: null,

    selectedEventCode: 'sprint_100m',
    selectedGroupId: '',

    eventOptions: PERFORMANCE_EVENT_OPTIONS,
    perfEventIndex: 0,
    perfValue: '11.30',
    perfDate: '2026-12-07',
    perfNote: '审核演示测验成绩',

    feedbackComment: '',
    regApplicantName: '演示学生 E',
    planTitle: '周末速度与起跑强化计划（演示）',
    planSummary: '起跑加速 6×30m · 节奏跑 4×120m · 核心放松',
    noticeTitle: '周末阶段测验通知（演示）',
    newGroupName: '跨栏专项组（演示）',

    searchQuery: '',
    searchDone: false,
    searchTotal: 0,

    drawerItem: null
  },

  onLoad(options = {}) {
    const initialRole = options && ROLE_META[options.role] ? options.role : '';
    if (initialRole) {
      this.applyRoleHeader(initialRole);
    }
    this.loadPortalState();
  },

  applyRoleHeader(role) {
    const meta = ROLE_META[role] || ROLE_META.student;
    const subTabs = ROLE_SUB_TABS[role] || ROLE_SUB_TABS.student;
    const currentSub = this.data.subTab;
    const validSub = subTabs.some((t) => t.key === currentSub) ? currentSub : subTabs[0].key;
    this.setData({
      role,
      subTabs,
      subTab: validSub,
      headTitle: meta.title,
      headMeta: meta.meta,
      headRoleLabel: meta.label,
      drawerItem: null
    });
  },

  requireLocalToken() {
    const sess = getReviewSession();
    if (!sess || !sess.reviewToken) {
      this.setData({
        loading: false,
        sessionExpired: true,
        error: '审核体验会话已过期或未登录，请重新输入体验账号登录。',
        snapshot: null
      });
      return '';
    }
    return sess.reviewToken;
  },

  async loadPortalState() {
    const token = this.requireLocalToken();
    if (!token) {
      return;
    }
    this.setData({ loading: true, error: '', sessionExpired: false });
    try {
      const snapshot = await api.reviewGetState(token, {
        eventCode: this.data.selectedEventCode,
        trainingGroupId: this.data.selectedGroupId
      });
      if (snapshot && snapshot.role && snapshot.role !== this.data.role) {
        this.applyRoleHeader(snapshot.role);
      }
      this.setData({ loading: false, snapshot });
    } catch (error) {
      const expired =
        error.code === 'FORBIDDEN' ||
        error.code === 'REVIEW_UNAUTHORIZED' ||
        error.code === 'REVIEW_TOKEN_EXPIRED';
      if (expired) {
        clearReviewSession();
      }
      this.setData({
        loading: false,
        sessionExpired: expired,
        error: error.message || '加载审核演示数据失败。',
        snapshot: null
      });
    }
  },

  async onSwitchRole(event) {
    const targetRole = event.currentTarget.dataset.role;
    if (!targetRole || targetRole === this.data.role || this.data.busy) {
      return;
    }
    const token = this.requireLocalToken();
    if (!token) {
      return;
    }
    this.setData({ busy: true, toastMessage: '', searchDone: false });
    try {
      const switched = await api.reviewSwitchRole(token, targetRole);
      saveReviewSession(switched);
      const nextSubs = ROLE_SUB_TABS[targetRole] || ROLE_SUB_TABS.student;
      this.setData({ subTab: nextSubs[0].key, selectedGroupId: '' });
      this.applyRoleHeader(targetRole);
      const snapshot = await api.reviewGetState(switched.reviewToken, {
        eventCode: this.data.selectedEventCode
      });
      this.setData({
        busy: false,
        snapshot,
        toastMessage: `已切换至「${ROLE_META[targetRole].label}」演示视角（虚构数据）。`
      });
    } catch (error) {
      this.handleActionError(error);
    }
  },

  onSelectSubTab(event) {
    const tab = event.currentTarget.dataset.tab;
    if (!tab) {
      return;
    }
    this.setData({ subTab: tab, drawerItem: null });
  },

  onFieldInput(event) {
    const field = event.currentTarget.dataset.field;
    if (!field) {
      return;
    }
    this.setData({ [field]: event.detail.value });
  },

  onPerfEventChange(event) {
    const idx = Number(event.detail.value) || 0;
    const option = PERFORMANCE_EVENT_OPTIONS[idx] || PERFORMANCE_EVENT_OPTIONS[0];
    this.setData({
      perfEventIndex: idx,
      selectedEventCode: option.code
    });
  },

  onPerfDateChange(event) {
    this.setData({ perfDate: event.detail.value });
  },

  async onSwitchEventCode(event) {
    const code = event.currentTarget.dataset.code;
    if (!code || code === this.data.selectedEventCode) {
      return;
    }
    this.setData({ selectedEventCode: code });
    await this.loadPortalState();
  },

  async onFilterGroup(event) {
    const groupId = String(event.currentTarget.dataset.groupId || '');
    this.setData({ selectedGroupId: groupId });
    await this.loadPortalState();
  },

  async runReviewOperation(operation, data = {}, onSuccess = null) {
    const token = this.requireLocalToken();
    if (!token || this.data.busy) {
      return;
    }
    this.setData({ busy: true, toastMessage: '' });
    try {
      const res = await api.reviewAction(token, operation, data, {
        eventCode: this.data.selectedEventCode,
        trainingGroupId: this.data.selectedGroupId
      });
      this.setData({
        busy: false,
        snapshot: res.snapshot || this.data.snapshot,
        toastMessage: res.message || '演示操作已完成。',
        drawerItem: null
      });
      if (typeof onSuccess === 'function') {
        onSuccess(res);
      }
    } catch (error) {
      this.handleActionError(error);
    }
  },

  handleActionError(error) {
    const expired =
      error &&
      (error.code === 'FORBIDDEN' ||
        error.code === 'REVIEW_UNAUTHORIZED' ||
        error.code === 'REVIEW_TOKEN_EXPIRED');
    this.setData({
      busy: false,
      toastMessage: (error && error.message) || '操作失败，请稍后重试。'
    });
    if (expired && error.code !== 'FORBIDDEN') {
      clearReviewSession();
      this.setData({ sessionExpired: true, error: error.message });
    }
  },

  onSubmitPerformance() {
    const option = PERFORMANCE_EVENT_OPTIONS[this.data.perfEventIndex] || PERFORMANCE_EVENT_OPTIONS[0];
    this.runReviewOperation('student.submit_performance', {
      eventCode: option.code,
      value: this.data.perfValue,
      achievedAt: this.data.perfDate,
      note: this.data.perfNote
    });
  },

  onSubmitFeedback() {
    this.runReviewOperation(
      'student.submit_feedback',
      {
        completion: 'completed',
        rpe: 7,
        studentComment: this.data.feedbackComment || '已完成今日冲刺训练，状态良好（演示）。'
      },
      () => this.setData({ feedbackComment: '' })
    );
  },

  onSubmitCompetitionIntent(event) {
    this.runReviewOperation('student.submit_competition_intent', {
      competitionId: event.currentTarget.dataset.id,
      selectedEvent: '100米'
    });
  },

  onUploadDemoMaterial() {
    this.runReviewOperation('student.upload_competition_material', {
      fileName: '演示参赛证明.jpg'
    });
  },

  onMarkNoticeRead(event) {
    this.runReviewOperation('student.mark_notice_read', {
      noticeId: event.currentTarget.dataset.id
    });
  },

  onSubmitDemoRegistration() {
    this.runReviewOperation('student.submit_registration', {
      applicantName: this.data.regApplicantName || '演示学生 E',
      groupId: 'rvw_grp_sprint',
      primaryEventCode: 'sprint_100m'
    });
  },

  onPublishPlan() {
    this.runReviewOperation('coach.publish_plan', {
      title: this.data.planTitle,
      summary: this.data.planSummary,
      groupId: 'rvw_grp_sprint'
    });
  },

  onReviewPerformance(event) {
    this.runReviewOperation('coach.review_performance', {
      performanceId: event.currentTarget.dataset.id,
      decision: event.currentTarget.dataset.decision
    });
  },

  onReviewRegistration(event) {
    this.runReviewOperation('coach.review_registration', {
      registrationId: event.currentTarget.dataset.id,
      decision: event.currentTarget.dataset.decision
    });
  },

  onReplyFeedback(event) {
    this.runReviewOperation('coach.reply_feedback', {
      feedbackId: event.currentTarget.dataset.id,
      coachReply: '已收到反馈，下节课注意动态热身与后程放松（演示）。'
    });
  },

  onReviewCompetitionIntent(event) {
    this.runReviewOperation('coach.review_competition_intent', {
      intentId: event.currentTarget.dataset.id,
      status: 'processing'
    });
  },

  onPublishNotice() {
    this.runReviewOperation('coach.publish_notice', {
      title: this.data.noticeTitle,
      content: '请各位同学按计划完成本周训练任务；考勤（GPS 签到与请假）当前暂不开放。'
    });
  },

  onReviewParentLink(event) {
    this.runReviewOperation('developer.review_parent_link', {
      linkId: event.currentTarget.dataset.id,
      decision: event.currentTarget.dataset.decision
    });
  },

  onToggleAccountStatus(event) {
    this.runReviewOperation('developer.toggle_account_status', {
      targetUserId: event.currentTarget.dataset.userId
    });
  },

  onCreateGroup() {
    this.runReviewOperation('developer.create_group', {
      name: this.data.newGroupName,
      coachUserId: 'rvw_coach_a'
    });
  },

  onToggleGroupCoach(event) {
    this.runReviewOperation('developer.toggle_group_coach', {
      groupId: event.currentTarget.dataset.groupId,
      coachUserId: event.currentTarget.dataset.coachId
    });
  },

  onToggleGroupStatus(event) {
    this.runReviewOperation('developer.toggle_group_status', {
      groupId: event.currentTarget.dataset.groupId
    });
  },

  async onRunSearch() {
    const token = this.requireLocalToken();
    if (!token) {
      return;
    }
    try {
      const res = await api.reviewSearch(token, this.data.searchQuery);
      this.setData({
        searchDone: true,
        searchTotal: Number((res && res.total) || 0)
      });
    } catch (error) {
      this.handleActionError(error);
    }
  },

  onOpenDrawer(event) {
    const type = event.currentTarget.dataset.type;
    const id = event.currentTarget.dataset.id;
    const snap = this.data.snapshot;
    if (!snap) {
      return;
    }
    if (type === 'performance') {
      const item = (snap.pendingPerformances || []).find((p) => p.id === id);
      if (!item) return;
      this.setData({
        drawerItem: {
          type,
          id: item.id,
          title: `成绩审核 · ${item.studentName}`,
          canDecide: true,
          fields: [
            { label: '项目与成绩', value: `${item.eventName} · ${item.valueText}` },
            { label: '训练组', value: item.groupName },
            { label: '取得日期', value: item.achievedAt },
            { label: '备注说明', value: item.note || '无' }
          ]
        }
      });
      return;
    }
    if (type === 'registration') {
      const item = (snap.pendingRegistrations || []).find((r) => r.id === id);
      if (!item) return;
      this.setData({
        drawerItem: {
          type,
          id: item.id,
          title: `注册审批 · ${item.applicantName}`,
          canDecide: true,
          fields: [
            { label: '申请身份', value: item.roleLabel },
            { label: '提交日期', value: item.submittedAt },
            { label: '说明', value: item.note || '无' }
          ]
        }
      });
      return;
    }
    if (type === 'parent_link') {
      const item = (snap.pendingParentLinks || []).find((l) => l.id === id);
      if (!item) return;
      this.setData({
        drawerItem: {
          type,
          id: item.id,
          title: `家长关联核验 · ${item.parentName}`,
          canDecide: true,
          fields: [
            { label: '关联学生', value: item.studentName },
            { label: '亲属关系', value: item.relationLabel },
            { label: '提交日期', value: item.submittedAt }
          ]
        }
      });
      return;
    }
    if (type === 'member') {
      const item = (snap.groupMembers || []).find((m) => m.userId === id);
      if (!item) return;
      if (!item.canViewProfile) {
        this.setData({ toastMessage: '该学员尚未完成实名审核，仅显示脱敏占位信息，暂不可查看档案。' });
        return;
      }
      this.setData({
        drawerItem: {
          type,
          id: item.userId,
          title: `组员档案（演示）· ${item.name}`,
          canDecide: false,
          fields: [
            { label: '所属训练组', value: item.groupName },
            { label: '主项', value: item.primaryEventName },
            { label: '最近已审成绩', value: item.perfText },
            { label: '体考目标', value: item.goalText || '未设置' }
          ]
        }
      });
    }
  },

  onDrawerDecide(event) {
    const decision = event.currentTarget.dataset.decision;
    const item = this.data.drawerItem;
    if (!item || !decision) {
      return;
    }
    if (item.type === 'performance') {
      this.runReviewOperation('coach.review_performance', { performanceId: item.id, decision });
    } else if (item.type === 'registration') {
      this.runReviewOperation('coach.review_registration', { registrationId: item.id, decision });
    } else if (item.type === 'parent_link') {
      this.runReviewOperation('developer.review_parent_link', { linkId: item.id, decision });
    }
  },

  onCloseDrawer() {
    this.setData({ drawerItem: null });
  },

  noop() {},

  onOpenGuide() {
    const targetRole = this.data.role;
    if (targetRole === 'parent') {
      return;
    }
    wx.navigateTo({
      url: `/pages/guide/guide?role=${targetRole}&review=1`
    });
  },

  async onLogout() {
    const sess = getReviewSession();
    if (sess && sess.reviewToken) {
      try {
        await api.reviewLogout(sess.reviewToken);
      } catch (error) {
        /* 退出不阻塞 */
      }
    }
    clearReviewSession();
    wx.reLaunch({ url: '/pages/index/index' });
  },

  reloadOrRelogin() {
    if (this.data.sessionExpired) {
      wx.reLaunch({ url: '/pages/review-login/review-login' });
      return;
    }
    this.loadPortalState();
  }
});
