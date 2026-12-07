'use strict';

const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const { createRepository } = require('./lib/repository');
const { createStorage } = require('./lib/storage');
const { fail, toPublicError } = require('./lib/errors');
const { AUDIT_ACTIONS } = require('./lib/constants');
const { hasReviewTokenPayload } = require('./lib/review-auth');
const createAuthActions = require('./actions/auth');
const createAttendanceActions = require('./actions/attendance');
const createCompetitionActions = require('./actions/competitions');
const createCoachActions = require('./actions/coach');
const createDirectoryActions = require('./actions/directory');
const createFeedbackActions = require('./actions/feedback');
const createGroupAdminActions = require('./actions/groups');
const createNoticeActions = require('./actions/notices');
const createParentActions = require('./actions/parent');
const createProfileActions = require('./actions/profile');
const createPerformanceActions = require('./actions/performance');
const createPlanActions = require('./actions/plans');
const createRegistrationActions = require('./actions/registrations');
const createReportActions = require('./actions/report');
const createReviewActions = require('./actions/review');
const createStatisticsActions = require('./actions/statistics');
const createUserAdminActions = require('./actions/users');

const repository = createRepository(db);
const storage = createStorage(cloud);
const actions = Object.freeze({
  ...createAuthActions({ repository }),
  ...createAttendanceActions({ repository }),
  ...createCompetitionActions({ repository, storage }),
  ...createCoachActions({ repository }),
  ...createDirectoryActions({ repository }),
  ...createFeedbackActions({ repository }),
  ...createProfileActions({ repository }),
  ...createNoticeActions({ repository }),
  ...createParentActions({ repository }),
  ...createPerformanceActions({ repository }),
  ...createPlanActions({ repository }),
  ...createRegistrationActions({ repository }),
  ...createReportActions({ repository }),
  ...createReviewActions({
    systemCollection: repository.systemCollection,
    auditCollection: repository.auditCollection
  }),
  ...createStatisticsActions({ repository }),
  ...createUserAdminActions({ repository }),
  ...createGroupAdminActions({ repository })
});

function getTrustedIdentity() {
  const wxContext = cloud.getWXContext();
  if (!wxContext || !wxContext.OPENID) {
    fail('UNAUTHENTICATED', '无法获取可信微信身份，请重新登录。');
  }
  return {
    appid: wxContext.APPID || '',
    openid: wxContext.OPENID,
    unionid: wxContext.UNIONID || ''
  };
}

exports.main = async (event, context) => {
  try {
    const action = event && event.action;
    if (typeof action !== 'string' || !actions[action]) {
      fail('INVALID_ACTION', '请求的功能不存在。');
    }

    const identity = getTrustedIdentity();
    const payload =
      event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload)
        ? event.payload
        : {};

    /* 硬性会话类型分流：审核体验令牌绝不允许调用任何正式业务接口 */
    if (!action.startsWith('review.') && hasReviewTokenPayload(event, payload)) {
      try {
        await repository.auditCollection.add({
          data: {
            actorUserId: 'review_channel_guard',
            action: AUDIT_ACTIONS.REVIEW_ACTION_DENIED_FORBIDDEN,
            targetType: 'api_action',
            targetId: action.slice(0, 64),
            result: 'denied',
            metadata: { reason: 'review_session_blocked_on_formal_action' },
            createdAt: new Date()
          }
        });
      } catch (auditErr) {
        /* 审计失败不放行越权请求 */
      }
      fail('FORBIDDEN', '审核演示会话仅允许访问隔离的演示接口，禁止访问正式业务数据。');
    }

    const actingRole =
      payload.actingRole === 'developer' || payload.actingRole === 'coach'
        ? payload.actingRole
        : '';

    const businessPayload = { ...payload };
    delete businessPayload.actingRole;

    identity.actingRole = actingRole;
    const data = await actions[action](
      { identity, payload: businessPayload, context: context || {} }
    );

    return {
      ok: true,
      data
    };
  } catch (error) {
    const publicError = toPublicError(error);
    console.error('[api]', publicError.code);
    return {
      ok: false,
      error: publicError
    };
  }
};
