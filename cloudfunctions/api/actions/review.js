'use strict';

/**
 * 审核体验通道云函数动作（R11）
 *
 * 硬隔离约束：
 *   - 本模块绝不接收或访问任何正式业务集合（users / student_profiles / performance_records /
 *     attendance_* / competition_* / club_notices / training_plans / training_groups 等）。
 *   - 所有演示读写全部落在进程内隔离内存态（review-demo-store），仅用 systemCollection 读开关、
 *     用 auditCollection 写审核通道审计日志。
 */

const {
  REVIEW_BANNER,
  REVIEW_ROLES,
  createReviewAuthManager
} = require('../lib/review-auth');
const { createReviewDemoStore } = require('../lib/review-demo-store');

function createReviewActions({
  systemCollection = null,
  auditCollection = null,
  env = null,
  nowFn = () => Date.now(),
  demoStore = null
} = {}) {
  const authManager = createReviewAuthManager({
    systemCollection,
    auditCollection,
    env,
    nowFn
  });
  const store = demoStore || createReviewDemoStore({ nowFn });

  async function getConfig() {
    const config = await authManager.getConfig();
    return {
      enabled: config.enabled,
      banner: REVIEW_BANNER
    };
  }

  async function login({ identity, payload }) {
    const result = await authManager.authenticateLogin({
      identity,
      username: payload && payload.username,
      password: payload && payload.password
    });
    store.ensureState(result.sessionId);
    return result;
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

  async function getState({ identity, payload }) {
    const { decoded } = await authManager.requireReviewSession({
      identity,
      reviewToken: payload && payload.reviewToken,
      attemptedAction: 'review.get_state'
    });
    return store.getRoleSnapshot(decoded.sid, decoded.role, {
      eventCode: payload && payload.eventCode,
      trainingGroupId: payload && payload.trainingGroupId
    });
  }

  async function performAction({ identity, payload }) {
    const { decoded } = await authManager.requireReviewSession({
      identity,
      reviewToken: payload && payload.reviewToken,
      attemptedAction: `review.action:${String((payload && payload.operation) || '')}`
    });
    const outcome = store.applyAction(
      decoded.sid,
      decoded.role,
      payload && payload.operation,
      (payload && payload.data) || {}
    );
    const snapshot = store.getRoleSnapshot(decoded.sid, decoded.role, {
      eventCode: payload && payload.eventCode,
      trainingGroupId: payload && payload.trainingGroupId
    });
    return {
      message: outcome.message,
      record: outcome.record,
      snapshot
    };
  }

  async function search({ identity, payload }) {
    const { decoded } = await authManager.requireReviewSession({
      identity,
      reviewToken: payload && payload.reviewToken,
      attemptedAction: 'review.search'
    });
    return store.searchDemoRecords(
      decoded.sid,
      decoded.role,
      payload && payload.query
    );
  }

  return Object.freeze({
    'review.config': getConfig,
    'review.login': login,
    'review.logout': logout,
    'review.switch_role': switchRole,
    'review.get_session': getSession,
    'review.get_state': getState,
    'review.action': performAction,
    'review.search': search
  });
}

module.exports = createReviewActions;
