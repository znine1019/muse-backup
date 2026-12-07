'use strict';

/**
 * 审核体验通道认证与安全守卫（R11）
 *
 * 安全设计：
 *   1. 密码仅以 PBKDF2-SHA256（迭代 >= 100,000、随机盐）哈希存放，仓库/日志/响应绝不出现明文密码。
 *   2. 连续 5 次密码错误锁定 10 分钟，锁定写入审计（不记录密码与令牌明文）。
 *   3. 登录成功签发 7 天 HMAC-SHA256 审核会话令牌（type = 'review_session'），服务端每次校验签名、有效期与开关。
 *   4. 服务端开关 REVIEW_ACCESS_ENABLED（云端环境变量或 system_config/review_access 文档可一键关闭）：
 *      关闭后入口隐藏、review.login 拒绝、所有 review.* 拒绝、已签发令牌立即失效。
 *   5. 仅访问 system_config（读取开关与可选配置覆盖）与 audit_logs（写入审计），不接触任何正式业务集合。
 */

const crypto = require('crypto');
const { AUDIT_ACTIONS } = require('./constants');
const { fail } = require('./errors');

const REVIEW_BANNER = '审核演示 · 虚构数据';
const REVIEW_ROLES = Object.freeze(['student', 'coach', 'developer', 'parent']);
const PBKDF2_SCHEME = 'pbkdf2_sha256';
const MIN_PBKDF2_ITERATIONS = 100000;
const DEFAULT_PBKDF2_ITERATIONS = 120000;
const PBKDF2_KEYLEN = 32;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 10 * 60 * 1000;
/* 审核会话令牌有效期 7 天：审核员可能隔天才登录，会话过短会导致体验中断被再次驳回；
   密码本身永久有效，随时可通过 REVIEW_ACCESS_ENABLED 关闭整个通道 */
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_PREFIX = 'rvw1.';
const REVIEW_CONFIG_DOC_ID = 'review_access';

/* 默认只存账号名与 PBKDF2-SHA256（120,000 次迭代 + 随机盐）哈希；云端 system_config/review_access 或环境变量可随时覆盖 */
const DEFAULT_REVIEW_USERNAME = 'qiaoge_review';
const DEFAULT_REVIEW_PASSWORD_HASH =
  'pbkdf2_sha256$120000$b177ce9b1b2d01998f2c7e1b4527cb62$59cb13b6cc65be31db29ee4b36b01e0d85f7b960d5556083000b827a1e3f11b3';

function parseBooleanFlag(value, defaultValue = true) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['false', '0', 'off', 'no', 'disabled'].includes(normalized)) {
    return false;
  }
  if (['true', '1', 'on', 'yes', 'enabled'].includes(normalized)) {
    return true;
  }
  return defaultValue;
}

function hashReviewPassword(plainPassword, { iterations = DEFAULT_PBKDF2_ITERATIONS, saltHex = '' } = {}) {
  if (typeof plainPassword !== 'string' || !plainPassword) {
    fail('INVALID_FIELD', '密码不能为空。');
  }
  const safeIterations = Math.max(MIN_PBKDF2_ITERATIONS, Math.floor(Number(iterations) || DEFAULT_PBKDF2_ITERATIONS));
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .pbkdf2Sync(plainPassword, salt, safeIterations, PBKDF2_KEYLEN, 'sha256')
    .toString('hex');
  return `${PBKDF2_SCHEME}$${safeIterations}$${salt}$${derived}`;
}

function parsePbkdf2Hash(storedHash) {
  if (typeof storedHash !== 'string') {
    return null;
  }
  const parts = storedHash.trim().split('$');
  if (parts.length !== 4 || parts[0] !== PBKDF2_SCHEME) {
    return null;
  }
  const iterations = Number(parts[1]);
  const salt = parts[2];
  const digestHex = parts[3];
  if (
    !Number.isInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    !/^[a-f0-9]{16,}$/i.test(salt) ||
    !/^[a-f0-9]{64}$/i.test(digestHex)
  ) {
    return null;
  }
  return { iterations, salt, digestHex };
}

function verifyReviewPassword(plainPassword, storedHash) {
  if (typeof plainPassword !== 'string' || !plainPassword || plainPassword.length > 128) {
    return false;
  }
  const parsed = parsePbkdf2Hash(storedHash);
  if (!parsed) {
    return false;
  }
  const derived = crypto.pbkdf2Sync(
    plainPassword,
    parsed.salt,
    parsed.iterations,
    PBKDF2_KEYLEN,
    'sha256'
  );
  const expected = Buffer.from(parsed.digestHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

function isDocNotFound(error) {
  const msg = String((error && error.message) || '').toLowerCase();
  return msg.includes('not exist') || msg.includes('not found') || msg.includes('document not found');
}

async function readSystemReviewConfig(systemCollection) {
  if (!systemCollection || typeof systemCollection.doc !== 'function') {
    return null;
  }
  try {
    const res = await systemCollection.doc(REVIEW_CONFIG_DOC_ID).get();
    return (res && res.data) || null;
  } catch (error) {
    if (isDocNotFound(error)) {
      return null;
    }
    return null;
  }
}

async function loadReviewConfig({ systemCollection = null, env = process.env } = {}) {
  const doc = await readSystemReviewConfig(systemCollection);
  const envEnabled = parseBooleanFlag(env && env.REVIEW_ACCESS_ENABLED, true);
  const docEnabled = doc && typeof doc.enabled === 'boolean' ? doc.enabled : true;
  const enabled = Boolean(envEnabled && docEnabled);

  const username = String(
    (doc && doc.username) ||
      (env && env.REVIEW_ACCOUNT_USERNAME) ||
      DEFAULT_REVIEW_USERNAME
  ).trim();

  const passwordHash = String(
    (doc && doc.passwordHash) ||
      (env && env.REVIEW_ACCOUNT_PASSWORD_HASH) ||
      DEFAULT_REVIEW_PASSWORD_HASH
  ).trim();

  const secretSeed = String(
    (env && env.REVIEW_TOKEN_SECRET) ||
      (doc && doc.tokenSecret) ||
      `qiaoge-review-channel-v1:${passwordHash}`
  );
  const tokenKey = crypto.createHash('sha256').update(secretSeed).digest();

  return Object.freeze({
    enabled,
    username,
    passwordHash,
    tokenKey
  });
}

function callerFingerprint(identity, username) {
  const rawId = `${(identity && identity.appid) || 'app'}:${(identity && identity.openid) || 'anon'}:${String(username || '').trim().toLowerCase()}`;
  return crypto.createHash('sha256').update(rawId).digest('hex').slice(0, 24);
}

function createReviewAuthManager({
  systemCollection = null,
  auditCollection = null,
  env = null,
  nowFn = () => Date.now()
} = {}) {
  const lockoutMap = new Map();
  const revokedSessionIds = new Set();

  function resolveEnv() {
    return env || process.env;
  }

  async function writeAudit({ action, result = 'success', actorKey = 'review_guest', targetId = '', metadata = {} }) {
    if (!auditCollection || typeof auditCollection.add !== 'function') {
      return;
    }
    /* 严格过滤敏感字段：永不写入密码、令牌、openid、unionid、手机号 */
    const safeMeta = {};
    for (const [k, v] of Object.entries(metadata || {})) {
      if (/password|pass|token|secret|openid|unionid|phone|mobile/i.test(k)) {
        continue;
      }
      if (v === undefined) {
        continue;
      }
      safeMeta[k] = v;
    }
    try {
      await auditCollection.add({
        data: {
          actorUserId: `review_${String(actorKey || 'guest').slice(0, 24)}`,
          action,
          targetType: 'review_channel',
          targetId: String(targetId || 'review_access').slice(0, 64),
          result,
          metadata: safeMeta,
          createdAt: new Date(nowFn())
        }
      });
    } catch (error) {
      /* 审计写入异常不得泄漏内部详情 */
    }
  }

  function signPayload(payloadObj, tokenKey) {
    const body = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', tokenKey).update(body).digest('hex');
    return `${TOKEN_PREFIX}${body}.${sig}`;
  }

  function issueToken({ sessionId, username, role, config }) {
    const iat = nowFn();
    const exp = iat + TOKEN_TTL_MS;
    const payload = {
      sid: sessionId,
      sub: 'review_auditor',
      type: 'review_session',
      username,
      role: REVIEW_ROLES.includes(role) ? role : 'student',
      iat,
      exp
    };
    return {
      reviewToken: signPayload(payload, config.tokenKey),
      expiresAt: exp,
      sessionId,
      role: payload.role
    };
  }

  function parseAndVerifyTokenRaw(token, config) {
    if (typeof token !== 'string' || !token.startsWith(TOKEN_PREFIX)) {
      fail('REVIEW_UNAUTHORIZED', '审核演示会话无效，请重新登录。');
    }
    const raw = token.slice(TOKEN_PREFIX.length);
    const dotIdx = raw.indexOf('.');
    if (dotIdx <= 0 || dotIdx >= raw.length - 1) {
      fail('REVIEW_UNAUTHORIZED', '审核演示令牌格式无效，请重新登录。');
    }
    const body = raw.slice(0, dotIdx);
    const sigHex = raw.slice(dotIdx + 1);
    if (!/^[a-f0-9]{64}$/i.test(sigHex)) {
      fail('REVIEW_UNAUTHORIZED', '审核演示令牌签名无效，请重新登录。');
    }

    const expectedHex = crypto.createHmac('sha256', config.tokenKey).update(body).digest('hex');
    const actualBuf = Buffer.from(sigHex, 'hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      fail('REVIEW_UNAUTHORIZED', '审核演示令牌校验失败，请重新登录。');
    }

    let decoded;
    try {
      decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    } catch (error) {
      fail('REVIEW_UNAUTHORIZED', '审核演示令牌已损坏，请重新登录。');
    }

    if (
      !decoded ||
      decoded.type !== 'review_session' ||
      !decoded.sid ||
      !REVIEW_ROLES.includes(decoded.role)
    ) {
      fail('REVIEW_UNAUTHORIZED', '审核演示令牌类型非法。');
    }
    if (revokedSessionIds.has(decoded.sid)) {
      fail('REVIEW_UNAUTHORIZED', '审核演示会话已退出，请重新登录。');
    }
    if (typeof decoded.exp !== 'number' || nowFn() >= decoded.exp) {
      fail('REVIEW_TOKEN_EXPIRED', '审核演示会话已过期（有效期 7 天），请重新登录。');
    }
    return decoded;
  }

  async function getConfig() {
    return loadReviewConfig({ systemCollection, env: resolveEnv() });
  }

  async function assertEnabled({ identity, attemptedAction = 'review' } = {}) {
    const config = await getConfig();
    if (!config.enabled) {
      await writeAudit({
        action: AUDIT_ACTIONS.REVIEW_ACCESS_DENIED_DISABLED,
        result: 'denied',
        actorKey: callerFingerprint(identity, 'disabled'),
        targetId: attemptedAction,
        metadata: { attemptedAction, reason: 'REVIEW_ACCESS_ENABLED=false' }
      });
      fail('FORBIDDEN', '审核体验通道已关闭。');
    }
    return config;
  }

  async function authenticateLogin({ identity, username, password }) {
    const config = await assertEnabled({ identity, attemptedAction: 'review.login' });
    const normalizedUser = typeof username === 'string' ? username.trim() : '';
    const rawPassword = typeof password === 'string' ? password : '';
    const fp = callerFingerprint(identity, normalizedUser || 'blank');

    if (!normalizedUser || !rawPassword) {
      fail('INVALID_FIELD', '请完整输入审核体验账号和密码。');
    }

    const now = nowFn();
    const record = lockoutMap.get(fp) || { failedCount: 0, lockedUntil: 0 };
    if (record.lockedUntil && now < record.lockedUntil) {
      const remainMinutes = Math.max(1, Math.ceil((record.lockedUntil - now) / 60000));
      await writeAudit({
        action: AUDIT_ACTIONS.REVIEW_LOGIN_LOCKED,
        result: 'denied',
        actorKey: fp,
        targetId: normalizedUser,
        metadata: { reason: 'locked', remainMinutes }
      });
      fail('REVIEW_LOGIN_LOCKED', `连续登录失败次数过多，已锁定，请 ${remainMinutes} 分钟后重试。`);
    }
    if (record.lockedUntil && now >= record.lockedUntil) {
      record.failedCount = 0;
      record.lockedUntil = 0;
    }

    const userMatched = normalizedUser === config.username;
    const passwordMatched = verifyReviewPassword(rawPassword, config.passwordHash);

    if (!userMatched || !passwordMatched) {
      record.failedCount += 1;
      if (record.failedCount >= MAX_FAILED_ATTEMPTS) {
        record.lockedUntil = now + LOCKOUT_DURATION_MS;
        lockoutMap.set(fp, record);
        await writeAudit({
          action: AUDIT_ACTIONS.REVIEW_LOGIN_LOCKED,
          result: 'denied',
          actorKey: fp,
          targetId: normalizedUser,
          metadata: { failedCount: record.failedCount, lockDurationMinutes: 10 }
        });
        fail('REVIEW_LOGIN_LOCKED', '账号或密码连续错误 5 次，已锁定 10 分钟。');
      }
      lockoutMap.set(fp, record);
      const remainAttempts = MAX_FAILED_ATTEMPTS - record.failedCount;
      await writeAudit({
        action: AUDIT_ACTIONS.REVIEW_LOGIN_FAILED,
        result: 'denied',
        actorKey: fp,
        targetId: normalizedUser,
        metadata: { failedCount: record.failedCount, remainAttempts }
      });
      fail(
        'REVIEW_INVALID_CREDENTIALS',
        `审核账号或密码不正确（还可尝试 ${remainAttempts} 次）。`
      );
    }

    lockoutMap.delete(fp);
    const sessionId = `rvws_${crypto.randomBytes(12).toString('hex')}`;
    const issued = issueToken({
      sessionId,
      username: config.username,
      role: 'student',
      config
    });

    await writeAudit({
      action: AUDIT_ACTIONS.REVIEW_LOGIN_SUCCEEDED,
      result: 'success',
      actorKey: fp,
      targetId: sessionId,
      metadata: { role: 'student', expiresAt: issued.expiresAt }
    });

    return {
      reviewToken: issued.reviewToken,
      sessionId,
      expiresAt: issued.expiresAt,
      role: 'student',
      roles: REVIEW_ROLES.slice(),
      banner: REVIEW_BANNER,
      username: config.username
    };
  }

  async function requireReviewSession({ identity, reviewToken, attemptedAction = 'review.action' }) {
    const config = await assertEnabled({ identity, attemptedAction });
    const decoded = parseAndVerifyTokenRaw(reviewToken, config);
    return { decoded, config };
  }

  async function switchRole({ identity, reviewToken, targetRole }) {
    const { decoded, config } = await requireReviewSession({
      identity,
      reviewToken,
      attemptedAction: 'review.switch_role'
    });
    const normalizedRole = typeof targetRole === 'string' ? targetRole.trim() : '';
    if (!REVIEW_ROLES.includes(normalizedRole)) {
      fail('INVALID_FIELD', '不支持切换到该演示角色。');
    }
    const previousRole = decoded.role;
    const body = {
      sid: decoded.sid,
      sub: decoded.sub,
      type: 'review_session',
      username: decoded.username,
      role: normalizedRole,
      iat: decoded.iat,
      exp: decoded.exp
    };
    const nextToken = signPayload(body, config.tokenKey);
    await writeAudit({
      action: AUDIT_ACTIONS.REVIEW_ROLE_SWITCHED,
      result: 'success',
      actorKey: decoded.sid,
      targetId: decoded.sid,
      metadata: { fromRole: previousRole, toRole: normalizedRole }
    });
    return {
      reviewToken: nextToken,
      sessionId: decoded.sid,
      expiresAt: decoded.exp,
      role: normalizedRole,
      roles: REVIEW_ROLES.slice(),
      banner: REVIEW_BANNER
    };
  }

  async function logout({ identity, reviewToken }) {
    const config = await getConfig();
    if (reviewToken) {
      try {
        const decoded = parseAndVerifyTokenRaw(reviewToken, config);
        revokedSessionIds.add(decoded.sid);
        await writeAudit({
          action: AUDIT_ACTIONS.REVIEW_LOGOUT,
          result: 'success',
          actorKey: decoded.sid,
          targetId: decoded.sid,
          metadata: { role: decoded.role }
        });
        return { loggedOut: true, sessionId: decoded.sid };
      } catch (error) {
        return { loggedOut: true, sessionId: '' };
      }
    }
    return { loggedOut: true, sessionId: '' };
  }

  return Object.freeze({
    getConfig,
    assertEnabled,
    authenticateLogin,
    requireReviewSession,
    switchRole,
    logout,
    writeAudit
  });
}

function hasReviewTokenPayload(event, payload) {
  if (event && typeof event.reviewToken === 'string' && event.reviewToken.trim()) {
    return true;
  }
  if (payload && typeof payload.reviewToken === 'string' && payload.reviewToken.trim()) {
    return true;
  }
  if (payload && payload.sessionType === 'review') {
    return true;
  }
  return false;
}

module.exports = {
  DEFAULT_PBKDF2_ITERATIONS,
  DEFAULT_REVIEW_PASSWORD_HASH,
  DEFAULT_REVIEW_USERNAME,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  MIN_PBKDF2_ITERATIONS,
  PBKDF2_SCHEME,
  REVIEW_BANNER,
  REVIEW_CONFIG_DOC_ID,
  REVIEW_ROLES,
  TOKEN_PREFIX,
  TOKEN_TTL_MS,
  createReviewAuthManager,
  hasReviewTokenPayload,
  hashReviewPassword,
  loadReviewConfig,
  parseBooleanFlag,
  parsePbkdf2Hash,
  verifyReviewPassword
};
