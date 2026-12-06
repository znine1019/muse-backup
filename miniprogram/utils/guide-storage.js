'use strict';

/**
 * 三端首次使用教程弹窗状态机（本地存储 + 账号维度 + 角色 + 版本号）
 *
 * 状态判定规则：
 *   1. 非支持角色、演示模式（isDemo）、未登录、非 active 账号（如 pending_review / disabled）、
 *      或不具备目标角色时，一律返回 false，绝不误弹。
 *   2. 存储键：jg_guide_seen_v1:<role>:<userId>，值为已读版本号（如 V1.6.6）。
 *   3. 同一账号同一角色同一版本：未读 -> 弹出；点击「开始使用 / 跳过 / 右上角关闭」记已读 -> 不再弹出。
 *   4. 版本升级（如 V1.6.6 -> V1.6.7）：已读版本 != 当前版本 -> 允许再弹一次。
 *   5. 切换角色：不同 role 使用独立键，互不影响。
 */

const { GUIDE_VERSION, isSupportedGuideRole } = require('../config/guide-content');

const STORAGE_PREFIX = 'jg_guide_seen_v1';

function guideStorageKey(role, userId) {
  return `${STORAGE_PREFIX}:${String(role || '').trim()}:${String(userId || '').trim()}`;
}

function resolveStorage(storage) {
  if (storage && typeof storage.getStorageSync === 'function' && typeof storage.setStorageSync === 'function') {
    return storage;
  }
  if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function' && typeof wx.setStorageSync === 'function') {
    return wx;
  }
  return null;
}

function shouldShowFirstRunGuide({
  role,
  session,
  isDemo = false,
  version = GUIDE_VERSION,
  storage = null
} = {}) {
  if (isDemo) {
    return false;
  }
  const normalizedRole = String(role || '').trim();
  if (!isSupportedGuideRole(normalizedRole)) {
    return false;
  }
  const user = session && session.user ? session.user : null;
  if (!user || !user.id) {
    return false;
  }
  if (user.status !== 'active') {
    return false;
  }
  if (!Array.isArray(user.roles) || !user.roles.includes(normalizedRole)) {
    return false;
  }
  const store = resolveStorage(storage);
  if (!store) {
    return true;
  }
  try {
    const seenVersion = store.getStorageSync(guideStorageKey(normalizedRole, user.id));
    return String(seenVersion || '') !== String(version || GUIDE_VERSION);
  } catch (error) {
    return false;
  }
}

function markGuideSeen({
  role,
  userId,
  version = GUIDE_VERSION,
  storage = null
} = {}) {
  const normalizedRole = String(role || '').trim();
  const normalizedUserId = String(userId || '').trim();
  if (!isSupportedGuideRole(normalizedRole) || !normalizedUserId) {
    return false;
  }
  const store = resolveStorage(storage);
  if (!store) {
    return false;
  }
  try {
    store.setStorageSync(
      guideStorageKey(normalizedRole, normalizedUserId),
      String(version || GUIDE_VERSION)
    );
    return true;
  } catch (error) {
    return false;
  }
}

module.exports = {
  STORAGE_PREFIX,
  guideStorageKey,
  markGuideSeen,
  shouldShowFirstRunGuide
};
