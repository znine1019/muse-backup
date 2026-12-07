'use strict';

/**
 * 审核体验通道云函数动作（R11）
 *
 * 硬隔离约束：
 *   - 本模块绝不接收或访问任何正式业务集合（users / student_profiles / performance_records /
 *     attendance_* / competition_* / club_notices / training_plans / training_groups 等）。
 *   - 仅通过 systemCollection 读取开关/配置，通过 auditCollection 写审核通道审计日志。
 */

const {
  REVIEW_BANNER,
  REVIEW_ROLES,
  createReviewAuthManager
} = require('../lib/review-auth');

function createReviewActions({
  systemCollection = null,
  auditCollection = null,
  env = null,
  nowFn = () => Date.now()
} = {}) {
  const authManager = createReviewAuthManager({
    systemCollection,
    auditCollection,
    env,
    nowFn
  });

  async function getConfig() {
    const config = await authManager.getConfig();
    return {
      enabled: config.enabled,
      banner: REVIEW_BANNER
    };
  }

  async function login({ identity, payload }) {
    return authManager.authenticateLogin({
      identity,
      username: payload && payload.username,
      password: payload && payload.password
    });
  }

  async function logout({ identity, payload }) {
    return authManager.logout({
      identity,
      reviewToken: payload && payload.reviewToken
    });
  }

  async function switchRole({ identity, payload }) {
    return authManager.switchRole({
      identity,
      reviewToken: payload && payload.reviewToken,
      targetRole: payload && payload.role
    });
  }

  async function getSession({ identity, payload }) {
    const { decoded } = await authManager.requireReviewSession({
      identity,
      reviewToken: payload && payload.reviewToken,
      attemptedAction: 'review.get_session'
    });
    return {
      sessionId: decoded.sid,
      role: decoded.role,
      roles: REVIEW_ROLES.slice(),
      expiresAt: decoded.exp,
      banner: REVIEW_BANNER,
      readonly: decoded.role === 'parent'
    };
  }

  return Object.freeze({
    'review.config': getConfig,
    'review.login': login,
    'review.logout': logout,
    'review.switch_role': switchRole,
    'review.get_session': getSession
  });
}

module.exports = createReviewActions;
