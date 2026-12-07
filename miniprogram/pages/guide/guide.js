'use strict';

/**
 * 三端共用使用教程与常见问题页（V1.6.6）
 *
 * 按 role 参数加载 config/guide-content.js 中的结构化章节与 FAQ；
 * 所有 FAQ 默认收起，支持点击目录跳转到对应章节与返回原工作台位置。
 */

const {
  SUPPORTED_GUIDE_ROLES,
  getGuideForRole,
  isSupportedGuideRole
} = require('../../config/guide-content');

const ROLE_WORKBENCH_URLS = Object.freeze({
  student: '/pages/student/student',
  coach: '/pages/coach/coach',
  developer: '/pages/admin/admin'
});

Page({
  data: {
    loading: false,
    error: '',
    role: '',
    reviewMode: false,
    guide: null,
    activeSectionId: '',
    expandedFaqId: ''
  },

  onLoad(options = {}) {
    const requested = String((options && options.role) || '').trim();
    const reviewMode = String((options && options.review) || '') === '1';
    this.setData({ reviewMode });
    this.resolveGuide(requested);
  },

  resolveGuide(requestedRole) {
    let targetRole = requestedRole;
    if (!isSupportedGuideRole(targetRole)) {
      try {
        const app = getApp();
        const session = app && app.globalData ? app.globalData.session : null;
        const roles = (session && session.user && session.user.roles) || [];
        targetRole = SUPPORTED_GUIDE_ROLES.find((r) => roles.includes(r)) || '';
      } catch (error) {
        targetRole = '';
      }
    }

    const guide = getGuideForRole(targetRole);
    if (!guide) {
      this.setData({
        loading: false,
        error: '暂不支持查看该角色的使用教程，请从对应工作台重新进入。',
        role: '',
        guide: null
      });
      return;
    }

    this.setData({
      loading: false,
      error: '',
      role: targetRole,
      guide,
      activeSectionId: guide.sections.length ? guide.sections[0].id : '',
      expandedFaqId: ''
    });
  },

  onJumpSection(event) {
    const sectionId = String(
      (event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.sectionId) || ''
    );
    if (!sectionId) {
      return;
    }
    this.setData({ activeSectionId: sectionId });
    if (typeof wx.pageScrollTo === 'function') {
      wx.pageScrollTo({
        selector: `#guide-${sectionId}`,
        duration: 220
      });
    }
  },

  onJumpFaq() {
    this.setData({ activeSectionId: 'faq' });
    if (typeof wx.pageScrollTo === 'function') {
      wx.pageScrollTo({
        selector: '#guide-faq',
        duration: 220
      });
    }
  },

  onToggleFaq(event) {
    const faqId = String(
      (event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.faqId) || ''
    );
    if (!faqId) {
      return;
    }
    this.setData({
      expandedFaqId: this.data.expandedFaqId === faqId ? '' : faqId
    });
  },

  goBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    if (pages && pages.length > 1 && typeof wx.navigateBack === 'function') {
      wx.navigateBack({ delta: 1 });
      return;
    }
    if (this.data.reviewMode) {
      wx.reLaunch({ url: `/pages/review-portal/review-portal?role=${this.data.role || 'student'}` });
      return;
    }
    const fallback = ROLE_WORKBENCH_URLS[this.data.role] || '/pages/index/index';
    wx.reLaunch({ url: fallback });
  }
});
