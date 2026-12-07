'use strict';

/**
 * 审核体验通道本地会话存储（R11）
 *
 * 严格约束：
 *   - 仅保存 2 小时审核会话令牌与演示视图状态，与正式微信会话（joger_session_v1）完全隔离。
 *   - 不存密码，不改写 app.globalData.session 或正式角色绑定。
 */

const REVIEW_SESSION_STORAGE_KEY = 'jg_review_session_v1';
const REVIEW_BANNER = '审核演示 · 虚构数据';
const REVIEW_ROLES = Object.freeze(['student', 'coach', 'developer', 'parent']);

function saveReviewSession(session) {
  if (!session || typeof session.reviewToken !== 'string' || !session.reviewToken.trim()) {
    return null;
  }
  const normalized = {
    reviewToken: session.reviewToken.trim(),
    sessionId: String(session.sessionId || ''),
    expiresAt: Number(session.expiresAt || 0),
    role: REVIEW_ROLES.includes(session.role) ? session.role : 'student',
    roles: REVIEW_ROLES.slice(),
    banner: String(session.banner || REVIEW_BANNER),
    username: String(session.username || '')
  };
  try {
    wx.setStorageSync(REVIEW_SESSION_STORAGE_KEY, normalized);
  } catch (error) {
    /* 本地存储不可用时仍返回内存对象 */
  }
  return normalized;
}

function getReviewSession(nowMs = Date.now()) {
  try {
    const raw = wx.getStorageSync(REVIEW_SESSION_STORAGE_KEY);
    if (!raw || typeof raw !== 'object' || !raw.reviewToken) {
      return null;
    }
    if (!raw.expiresAt || nowMs >= Number(raw.expiresAt)) {
      clearReviewSession();
      return null;
    }
    return {
      reviewToken: String(raw.reviewToken),
      sessionId: String(raw.sessionId || ''),
      expiresAt: Number(raw.expiresAt),
      role: REVIEW_ROLES.includes(raw.role) ? raw.role : 'student',
      roles: REVIEW_ROLES.slice(),
      banner: String(raw.banner || REVIEW_BANNER),
      username: String(raw.username || '')
    };
  } catch (error) {
    return null;
  }
}

function clearReviewSession() {
  try {
    wx.removeStorageSync(REVIEW_SESSION_STORAGE_KEY);
  } catch (error) {
    /* 清理失败不影响退出流程 */
  }
}

function isReviewSessionActive(nowMs = Date.now()) {
  return Boolean(getReviewSession(nowMs));
}

module.exports = {
  REVIEW_BANNER,
  REVIEW_ROLES,
  REVIEW_SESSION_STORAGE_KEY,
  clearReviewSession,
  getReviewSession,
  isReviewSessionActive,
  saveReviewSession
};
