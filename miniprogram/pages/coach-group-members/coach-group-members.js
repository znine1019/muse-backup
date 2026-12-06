'use strict';

/**
 * 教练端「我的组员」页面（V1.6.6）
 *
 * 权限边界：
 *   - 实际数据范围完全由云函数 coach.list_group_members 按可信身份与 group_memberships 校验。
 *   - 教练仅可见本人负责训练组内的学生；未实名或待审核学生仅标状态，不展示敏感档案。
 */

const api = require('../../services/api');
const { getSessionDestination, sessionHasRole } = require('../../utils/session');

const PAGE_LIMIT = 50;

function decorateMember(item) {
  const perf = item.latestPerformance || null;
  const perfText = perf
    ? `${perf.eventName} ${perf.displayValue}${perf.achievedAt ? ` · ${perf.achievedAt}` : ''}`
    : item.canViewProfile
      ? '暂无已审核成绩'
      : '待实名审核后开放';
  return {
    ...item,
    groupText: Array.isArray(item.groupNames) && item.groupNames.length
      ? item.groupNames.join(' / ')
      : '未标注训练组',
    perfText,
    statusChipClass:
      item.accountStatus === 'active'
        ? 'jg-chip-ok'
        : item.accountStatus === 'disabled' || item.accountStatus === 'rejected'
          ? 'jg-chip-danger'
          : 'jg-chip-warn'
  };
}

Page({
  data: {
    loading: true,
    loadingMore: false,
    error: '',
    roleLabel: '教练员',
    groups: [],
    selectedGroupId: '',
    members: [],
    total: 0,
    offset: 0,
    hasMore: false
  },

  onShow() {
    this.loadMembers({ reset: true });
  },

  onPullDownRefresh() {
    this.loadMembers({ reset: true, fromPullDown: true });
  },

  async loadMembers({ reset = false, fromPullDown = false } = {}) {
    const nextOffset = reset ? 0 : this.data.offset;
    this.setData({
      loading: reset,
      loadingMore: !reset,
      error: ''
    });

    try {
      const session = await getApp().ensureSession({ force: true });
      if (!sessionHasRole(session, 'coach') && !sessionHasRole(session, 'developer')) {
        wx.reLaunch({ url: getSessionDestination(session).url });
        return;
      }

      const isCoach = sessionHasRole(session, 'coach');
      const result = await api.listCoachGroupMembers({
        groupId: this.data.selectedGroupId || undefined,
        limit: PAGE_LIMIT,
        offset: nextOffset
      });

      const incoming = (result.members || []).map(decorateMember);
      const nextMembers = reset ? incoming : this.data.members.concat(incoming);

      this.setData({
        loading: false,
        loadingMore: false,
        error: '',
        roleLabel: isCoach ? '教练员' : '开发者',
        groups: result.groups || [],
        selectedGroupId: result.selectedGroupId || '',
        members: nextMembers,
        total: Number(result.total) || nextMembers.length,
        offset: nextMembers.length,
        hasMore: Boolean(result.hasMore)
      });
    } catch (error) {
      this.setData({
        loading: false,
        loadingMore: false,
        error: (error && error.message) || '组员名单加载失败，请重试。'
      });
    } finally {
      if (fromPullDown && typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
    }
  },

  onSelectGroup(event) {
    const groupId = String(
      (event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.groupId) || ''
    );
    if (groupId === this.data.selectedGroupId) {
      return;
    }
    this.setData({ selectedGroupId: groupId });
    this.loadMembers({ reset: true });
  },

  onLoadMore() {
    if (this.data.loading || this.data.loadingMore || !this.data.hasMore) {
      return;
    }
    this.loadMembers({ reset: false });
  },

  onOpenProfile(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const userId = String(dataset.userId || '').trim();
    const canView = dataset.canView === true || dataset.canView === 'true';
    if (!userId || !canView) {
      return;
    }
    wx.navigateTo({
      url: `/pages/profile-view/profile-view?userId=${encodeURIComponent(userId)}`
    });
  },

  retry() {
    this.loadMembers({ reset: true });
  }
});
