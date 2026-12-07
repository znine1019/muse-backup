'use strict';

const api = require('../../services/api');
const {
  getReviewSession,
  saveReviewSession
} = require('../../utils/review-session');

Page({
  data: {
    checking: true,
    disabled: false,
    submitting: false,
    username: '',
    password: '',
    error: ''
  },

  onShow() {
    this.checkChannel();
  },

  async checkChannel() {
    this.setData({ checking: true, error: '' });
    try {
      const cfg = await api.getReviewConfig();
      const enabled = Boolean(cfg && cfg.enabled);
      this.setData({ checking: false, disabled: !enabled });
      if (!enabled) {
        return;
      }
      const existing = getReviewSession();
      if (existing && existing.reviewToken) {
        try {
          const verified = await api.reviewGetSession(existing.reviewToken);
          if (verified && verified.role) {
            wx.reLaunch({ url: `/pages/review-portal/review-portal?role=${verified.role}` });
          }
        } catch (err) {
          /* 旧令牌失效或已关闭时留在登录页重新验证 */
        }
      }
    } catch (error) {
      this.setData({
        checking: false,
        disabled: false,
        error: error.message || '无法连接审核通道，请稍后重试。'
      });
    }
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field;
    if (field !== 'username' && field !== 'password') {
      return;
    }
    this.setData({
      [field]: event.detail.value,
      error: ''
    });
  },

  async onSubmit() {
    if (this.data.submitting || this.data.disabled) {
      return;
    }
    const username = String(this.data.username || '').trim();
    const password = String(this.data.password || '');
    if (!username || !password) {
      this.setData({ error: '请输入完整的审核体验账号和密码。' });
      return;
    }
    this.setData({ submitting: true, error: '' });
    try {
      const result = await api.reviewLogin({ username, password });
      saveReviewSession(result);
      this.setData({ submitting: false, password: '' });
      wx.reLaunch({
        url: `/pages/review-portal/review-portal?role=${result.role || 'student'}`
      });
    } catch (error) {
      this.setData({
        submitting: false,
        password: '',
        error: error.message || '审核体验登录失败，请检查账号和密码。'
      });
    }
  },

  goBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    if (pages && pages.length > 1) {
      wx.navigateBack({ delta: 1 });
      return;
    }
    wx.reLaunch({ url: '/pages/index/index' });
  }
});
