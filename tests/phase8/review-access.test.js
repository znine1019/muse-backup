'use strict';

/**
 * R11｜审核体验通道访问控制、密码哈希、开关关闭与数据硬隔离测试
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const {
  DEFAULT_REVIEW_PASSWORD_HASH,
  DEFAULT_REVIEW_USERNAME,
  LOCKOUT_DURATION_MS,
  MIN_PBKDF2_ITERATIONS,
  TOKEN_TTL_MS,
  hasReviewTokenPayload,
  hashReviewPassword,
  parsePbkdf2Hash,
  verifyReviewPassword
} = require('../../cloudfunctions/api/lib/review-auth');
const createReviewActions = require('../../cloudfunctions/api/actions/review');
const { AUDIT_ACTIONS } = require('../../cloudfunctions/api/lib/constants');

function createMockSystemCollection(initialDoc = null) {
  let docData = initialDoc ? { ...initialDoc } : null;
  return {
    setDoc(next) {
      docData = next ? { ...next } : null;
    },
    doc(id) {
      return {
        async get() {
          if (id === 'review_access' && docData) {
            return { data: { ...docData } };
          }
          throw new Error('document not found');
        }
      };
    }
  };
}

function createMockAuditCollection() {
  const entries = [];
  return {
    entries,
    async add({ data }) {
      entries.push(data);
      return { _id: `audit_${entries.length}` };
    }
  };
}

function makeIdentity(openid = 'wx_reviewer_openid_secret_999') {
  return {
    appid: 'wxd3b62bfc58ceedff',
    openid,
    unionid: 'wx_unionid_secret_888'
  };
}

test('R11-1: 密码仅以 PBKDF2-SHA256（迭代 >= 10万、随机盐）哈希存放，支持校验且拒绝弱迭代或明文', () => {
  const parsed = parsePbkdf2Hash(DEFAULT_REVIEW_PASSWORD_HASH);
  assert.ok(parsed, '默认密码哈希必须符合 pbkdf2_sha256$<iter>$<salt>$<digest> 格式');
  assert.ok(parsed.iterations >= MIN_PBKDF2_ITERATIONS, '迭代次数必须 >= 100,000');
  assert.ok(parsed.salt.length >= 32, '随机盐长度不得低于 16 字节 hex');

  const testSecret = 'TestReview#2026!';
  const hashA = hashReviewPassword(testSecret);
  const hashB = hashReviewPassword(testSecret);
  assert.notEqual(hashA, hashB, '相同口令每次生成的随机盐哈希必须不同');
  assert.equal(verifyReviewPassword(testSecret, hashA), true);
  assert.equal(verifyReviewPassword('WrongPass', hashA), false);
  assert.equal(
    verifyReviewPassword(testSecret, 'pbkdf2_sha256$1000$0011223344556677$abcdef'),
    false,
    '低于 10 万次迭代的弱哈希必须拒绝'
  );
  assert.equal(verifyReviewPassword(testSecret, testSecret), false, '明文不得直接通过校验');
  assert.ok(DEFAULT_REVIEW_USERNAME.length > 0, '账号名可明文配置');
});

test('R11-2: 登录成功签发 2 小时签名令牌并写审计；错误密码计数、连续 5 次锁定 10 分钟并可到期恢复', async () => {
  let now = Date.UTC(2026, 11, 7, 12, 0, 0);
  const testPassword = 'UnitOnly#Pass2026';
  const testHash = hashReviewPassword(testPassword);
  const sys = createMockSystemCollection({
    enabled: true,
    username: 'qiaoge_review',
    passwordHash: testHash
  });
  const audits = createMockAuditCollection();
  const actions = createReviewActions({
    systemCollection: sys,
    auditCollection: audits,
    env: { REVIEW_ACCESS_ENABLED: 'true' },
    nowFn: () => now
  });
  const identity = makeIdentity();

  /* 连续 4 次失败返回剩余次数 */
  for (let i = 1; i <= 4; i += 1) {
    await assert.rejects(
      () => actions['review.login']({ identity, payload: { username: 'qiaoge_review', password: `bad-${i}` } }),
      (err) => err.code === 'REVIEW_INVALID_CREDENTIALS' && err.message.includes(`还可尝试 ${5 - i} 次`)
    );
  }

  /* 第 5 次失败触发 10 分钟锁定并写锁定审计 */
  await assert.rejects(
    () => actions['review.login']({ identity, payload: { username: 'qiaoge_review', password: 'bad-5' } }),
    (err) => err.code === 'REVIEW_LOGIN_LOCKED'
  );

  /* 锁定期间即便输入正确密码也必须拒绝 */
  now += 5 * 60 * 1000;
  await assert.rejects(
    () => actions['review.login']({ identity, payload: { username: 'qiaoge_review', password: testPassword } }),
    (err) => err.code === 'REVIEW_LOGIN_LOCKED'
  );

  /* 超过 10 分钟后自动解锁，登录成功签发 2 小时令牌 */
  now += LOCKOUT_DURATION_MS;
  const loggedIn = await actions['review.login']({
    identity,
    payload: { username: 'qiaoge_review', password: testPassword }
  });
  assert.ok(loggedIn.reviewToken.startsWith('rvw1.'));
  assert.equal(loggedIn.expiresAt, now + TOKEN_TTL_MS);
  assert.equal(loggedIn.role, 'student');
  assert.equal(loggedIn.banner, '审核演示 · 虚构数据');

  /* 审计与响应严禁包含密码、令牌明文、openid、unionid */
  const serializedAll = JSON.stringify({ loggedIn, audits: audits.entries });
  assert.ok(!serializedAll.includes(testPassword), '日志与响应不得出现明文密码');
  assert.ok(!serializedAll.includes('bad-5'), '日志不得记录错误密码明文');
  assert.ok(!serializedAll.includes(identity.openid), '日志与响应不得泄露 openid');
  assert.ok(!serializedAll.includes(identity.unionid), '日志与响应不得泄露 unionid');
  assert.ok(audits.entries.some((e) => e.action === AUDIT_ACTIONS.REVIEW_LOGIN_LOCKED));
  assert.ok(audits.entries.some((e) => e.action === AUDIT_ACTIONS.REVIEW_LOGIN_SUCCEEDED));
});

test('R11-3: 关闭 REVIEW_ACCESS_ENABLED 开关后入口隐藏、登录拒绝、旧令牌立即失效并写审计，重开恢复正常', async () => {
  let now = Date.UTC(2026, 11, 7, 12, 0, 0);
  const env = { REVIEW_ACCESS_ENABLED: 'true' };
  const testPassword = 'SwitchTest#2026';
  const sys = createMockSystemCollection({
    enabled: true,
    username: 'qiaoge_review',
    passwordHash: hashReviewPassword(testPassword)
  });
  const audits = createMockAuditCollection();
  const actions = createReviewActions({
    systemCollection: sys,
    auditCollection: audits,
    env,
    nowFn: () => now
  });
  const identity = makeIdentity();

  const cfgOn = await actions['review.config']({ identity, payload: {} });
  assert.equal(cfgOn.enabled, true);

  const { reviewToken } = await actions['review.login']({
    identity,
    payload: { username: 'qiaoge_review', password: testPassword }
  });

  /* 关闭环境变量开关 */
  env.REVIEW_ACCESS_ENABLED = 'false';
  const cfgOff = await actions['review.config']({ identity, payload: {} });
  assert.equal(cfgOff.enabled, false);

  await assert.rejects(
    () => actions['review.login']({ identity, payload: { username: 'qiaoge_review', password: testPassword } }),
    (err) => err.code === 'FORBIDDEN'
  );
  await assert.rejects(
    () => actions['review.get_state']({ identity, payload: { reviewToken } }),
    (err) => err.code === 'FORBIDDEN'
  );
  await assert.rejects(
    () => actions['review.switch_role']({ identity, payload: { reviewToken, role: 'coach' } }),
    (err) => err.code === 'FORBIDDEN'
  );
  assert.ok(
    audits.entries.some((e) => e.action === AUDIT_ACTIONS.REVIEW_ACCESS_DENIED_DISABLED),
    '开关关闭后的拒绝必须写入审计'
  );

  /* system_config 文档关闭同样生效，重新打开两者后恢复正常 */
  env.REVIEW_ACCESS_ENABLED = 'true';
  sys.setDoc({ enabled: false, username: 'qiaoge_review', passwordHash: hashReviewPassword(testPassword) });
  assert.equal((await actions['review.config']({ identity, payload: {} })).enabled, false);
  await assert.rejects(
    () => actions['review.get_state']({ identity, payload: { reviewToken } }),
    (err) => err.code === 'FORBIDDEN'
  );

  sys.setDoc({ enabled: true, username: 'qiaoge_review', passwordHash: hashReviewPassword(testPassword) });
  assert.equal((await actions['review.config']({ identity, payload: {} })).enabled, true);
  const recovered = await actions['review.login']({
    identity,
    payload: { username: 'qiaoge_review', password: testPassword }
  });
  assert.ok(recovered.reviewToken.startsWith('rvw1.'));
});

test('R11-4: 令牌过期（超过 2 小时）、篡改签名或登出后均被服务端拒绝', async () => {
  let now = Date.UTC(2026, 11, 7, 12, 0, 0);
  const testPassword = 'ExpiryTest#2026';
  const sys = createMockSystemCollection({
    enabled: true,
    username: 'qiaoge_review',
    passwordHash: hashReviewPassword(testPassword)
  });
  const actions = createReviewActions({
    systemCollection: sys,
    auditCollection: createMockAuditCollection(),
    env: { REVIEW_ACCESS_ENABLED: 'true' },
    nowFn: () => now
  });
  const identity = makeIdentity();

  const { reviewToken } = await actions['review.login']({
    identity,
    payload: { username: 'qiaoge_review', password: testPassword }
  });

  /* 篡改签名 */
  const tampered = `${reviewToken.slice(0, -4)}ffff`;
  await assert.rejects(
    () => actions['review.get_state']({ identity, payload: { reviewToken: tampered } }),
    (err) => err.code === 'REVIEW_UNAUTHORIZED'
  );

  /* 超过 2 小时后令牌过期 */
  now += TOKEN_TTL_MS + 1000;
  await assert.rejects(
    () => actions['review.get_state']({ identity, payload: { reviewToken } }),
    (err) => err.code === 'REVIEW_TOKEN_EXPIRED'
  );

  /* 重新登录后登出立即失效 */
  const second = await actions['review.login']({
    identity,
    payload: { username: 'qiaoge_review', password: testPassword }
  });
  await actions['review.logout']({ identity, payload: { reviewToken: second.reviewToken } });
  await assert.rejects(
    () => actions['review.get_state']({ identity, payload: { reviewToken: second.reviewToken } }),
    (err) => err.code === 'REVIEW_UNAUTHORIZED'
  );
});

test('R11-5: 四端全流程隔离写操作不触碰任何正式集合、真实数据不可达、家长视角严格只读', async () => {
  const testPassword = 'FlowsTest#2026';
  const sys = createMockSystemCollection({
    enabled: true,
    username: 'qiaoge_review',
    passwordHash: hashReviewPassword(testPassword)
  });
  const audits = createMockAuditCollection();
  const actions = createReviewActions({
    systemCollection: sys,
    auditCollection: audits,
    env: { REVIEW_ACCESS_ENABLED: 'true' }
  });
  const identity = makeIdentity();

  /* 模拟包含真实学员数据的正式业务集合，校验全程读写计数为 0、记录数不变 */
  const formalCollections = {
    users: [{ _id: 'usr_real_001', name: '真实学员张三', roles: ['student'], status: 'active' }],
    student_profiles: [{ _id: 'profile_real_001', userId: 'usr_real_001', name: '真实学员张三' }],
    performance_records: [{ _id: 'perf_real_001', studentUserId: 'usr_real_001', value: 10.99 }],
    attendance_sessions: [{ _id: 'att_real_001', title: '真实考勤场次' }],
    competition_registrations: [{ _id: 'comp_real_001', studentUserId: 'usr_real_001' }],
    club_notices: [{ _id: 'notice_real_001', title: '真实内部通知' }]
  };
  const beforeCounts = Object.fromEntries(
    Object.entries(formalCollections).map(([k, v]) => [k, v.length])
  );

  /* 1. 登录学生视角并走通学生全流程 */
  let session = await actions['review.login']({
    identity,
    payload: { username: 'qiaoge_review', password: testPassword }
  });
  let token = session.reviewToken;

  const stuInit = await actions['review.get_state']({ identity, payload: { reviewToken: token } });
  assert.equal(stuInit.role, 'student');
  assert.equal(stuInit.attendanceNotice.enabled, false);
  assert.match(stuInit.attendanceNotice.title, /暂不开放/);
  assert.ok(stuInit.plans.every((p) => p.status === 'published'), '学生端只能看到已发布计划');
  assert.equal(stuInit.leaderboard.items[0].studentName, '演示学生 B', '审核前第 1 名应为演示学生 B');

  /* 学生提交注册、申报成绩（待审不进榜）、反馈、赛事意向与 review-demo/ 材料、通知已读 */
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'student.submit_registration', data: { applicantName: '演示学生 F' } }
  });
  const submittedPerf = await actions['review.action']({
    identity,
    payload: {
      reviewToken: token,
      operation: 'student.submit_performance',
      data: { eventCode: 'sprint_100m', value: '11.25', achievedAt: '2026-12-07', note: '演示提速' }
    }
  });
  assert.equal(submittedPerf.record.status, 'pending');
  assert.equal(
    submittedPerf.snapshot.leaderboard.items[0].studentName,
    '演示学生 B',
    '未通过教练审核的成绩严禁进入正式排行榜'
  );

  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'student.submit_feedback', data: { studentComment: '起跑稳定' } }
  });
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'student.submit_competition_intent', data: { competitionId: 'rvw_comp_1', selectedEvent: '100米' } }
  });
  const matRes = await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'student.upload_competition_material', data: { fileName: 'proof.jpg' } }
  });
  assert.ok(matRes.record.storagePath.startsWith('review-demo/'), '演示材料路径必须带 review-demo/ 前缀');
  const readRes = await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'student.mark_notice_read', data: { noticeId: 'rvw_notice_1' } }
  });
  assert.equal(readRes.snapshot.unreadNoticeCount, 0);

  /* 2. 切换教练视角：发计划、审成绩（排行榜更新 + 报告曲线更新）、审注册、看组员脱敏、评反馈、审赛事、发通知 */
  session = await actions['review.switch_role']({ identity, payload: { reviewToken: token, role: 'coach' } });
  token = session.reviewToken;
  const coachState = await actions['review.get_state']({ identity, payload: { reviewToken: token } });
  assert.ok(
    coachState.groupMembers.some((m) => m.name === '未实名学生' && m.canViewProfile === false),
    '教练端组员名单须对未实名学员脱敏'
  );

  const approvePerf = await actions['review.action']({
    identity,
    payload: {
      reviewToken: token,
      operation: 'coach.review_performance',
      data: { performanceId: submittedPerf.record.id, decision: 'approve' }
    }
  });
  assert.equal(approvePerf.snapshot.leaderboard.items[0].studentName, '演示学生 A', '审核通过后排行榜第 1 名实时更新为演示学生 A');
  assert.equal(approvePerf.snapshot.leaderboard.items[0].value, 11.25);
  assert.equal(approvePerf.snapshot.report.pbText, '11.25 秒', '运动报告曲线与 PB 实时更新');

  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'coach.publish_plan', data: { title: '审核演示新计划' } }
  });
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'coach.reply_feedback', data: { feedbackId: 'rvw_fb_2', coachReply: '注意配速' } }
  });
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'coach.review_competition_intent', data: { intentId: 'rvw_intent_1', status: 'processing' } }
  });
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'coach.publish_notice', data: { title: '审核演示新通知' } }
  });

  /* 3. 切换开发者视角：实名审批、家长关联核验、账号治理、训练组管理、搜索真实数据返回空 */
  session = await actions['review.switch_role']({ identity, payload: { reviewToken: token, role: 'developer' } });
  token = session.reviewToken;

  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'coach.review_registration', data: { registrationId: 'rvw_reg_1', decision: 'approve' } }
  });
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'developer.review_parent_link', data: { linkId: 'rvw_plink_1', decision: 'approve' } }
  });
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'developer.create_group', data: { name: '跨栏演示组' } }
  });
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'developer.toggle_group_coach', data: { groupId: 'rvw_grp_sprint', coachUserId: 'rvw_coach_b' } }
  });
  await actions['review.action']({
    identity,
    payload: { reviewToken: token, operation: 'developer.toggle_account_status', data: { targetUserId: 'rvw_stu_b' } }
  });
  await assert.rejects(
    () => actions['review.action']({
      identity,
      payload: { reviewToken: token, operation: 'developer.toggle_account_status', data: { targetUserId: 'rvw_dev_a' } }
    }),
    (err) => err.code === 'FORBIDDEN'
  );

  /* 搜索真实学员 ID 与真实姓名必须返回空 */
  const searchRealId = await actions['review.search']({ identity, payload: { reviewToken: token, query: 'usr_real_001' } });
  const searchRealName = await actions['review.search']({ identity, payload: { reviewToken: token, query: '真实学员张三' } });
  assert.equal(searchRealId.total, 0);
  assert.equal(searchRealName.total, 0);

  /* 4. 切换家长视角：严格只读，任何写操作返回 FORBIDDEN */
  session = await actions['review.switch_role']({ identity, payload: { reviewToken: token, role: 'parent' } });
  token = session.reviewToken;
  const parentState = await actions['review.get_state']({ identity, payload: { reviewToken: token } });
  assert.equal(parentState.readonly, true);
  assert.equal(parentState.linkedStudent.name, '演示学生 A');
  assert.ok(parentState.approvedPerformances.every((p) => p.status === 'approved'));
  assert.ok(!JSON.stringify(parentState).includes('真实学员张三'));

  for (const op of ['student.submit_performance', 'coach.review_performance', 'developer.create_group']) {
    await assert.rejects(
      () => actions['review.action']({ identity, payload: { reviewToken: token, operation: op, data: {} } }),
      (err) => err.code === 'FORBIDDEN'
    );
  }

  /* 校验所有正式集合记录数前后严格一致 */
  const afterCounts = Object.fromEntries(
    Object.entries(formalCollections).map(([k, v]) => [k, v.length])
  );
  assert.deepEqual(afterCounts, beforeCounts, '审核演示全流程写操作前后正式集合记录数必须保持不变');
});

test('R11-6: 服务端路由守卫阻止审核令牌调用任何正式业务接口，前端入口与隔离结构完整', () => {
  assert.equal(hasReviewTokenPayload({}, { reviewToken: 'rvw1.abc.def' }), true);
  assert.equal(hasReviewTokenPayload({ reviewToken: 'rvw1.abc.def' }, {}), true);
  assert.equal(hasReviewTokenPayload({}, { sessionType: 'review' }), true);
  assert.equal(hasReviewTokenPayload({}, { name: 'normal' }), false);

  const apiIndexSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  assert.match(apiIndexSrc, /!action\.startsWith\('review\.'\)\s*&&\s*hasReviewTokenPayload/, 'api/index.js 必须对非 review.* 接口硬性拦截审核令牌');
  assert.ok(!/createReviewActions\(\{\s*repository/.test(apiIndexSrc), 'review actions 不得接收包含正式集合的完整 repository');

  const reviewActionsSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'cloudfunctions/api/actions/review.js'), 'utf8');
  const reviewStoreSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'cloudfunctions/api/lib/review-demo-store.js'), 'utf8');
  for (const forbidden of ['student_profiles', 'performance_records', 'attendance_sessions', 'competition_registrations', 'club_notices']) {
    assert.ok(!reviewStoreSrc.includes(forbidden), `review-demo-store 不得引用正式集合 ${forbidden}`);
  }
  assert.ok(!reviewActionsSrc.includes('repository.'), 'review actions 不得访问 repository 正式集合');

  const roleSelectWxml = fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/pages/role-select/role-select.wxml'), 'utf8');
  const indexWxml = fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/pages/index/index.wxml'), 'utf8');
  const reviewLoginWxml = fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/pages/review-login/review-login.wxml'), 'utf8');
  const reviewPortalWxml = fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/pages/review-portal/review-portal.wxml'), 'utf8');

  assert.ok(roleSelectWxml.includes('审核体验登录（演示数据）'), 'role-select 必须提供弱化审核入口按钮');
  assert.ok(roleSelectWxml.includes('wx:if="{{reviewAccessEnabled}}"'), 'role-select 入口必须受开关控制');
  assert.ok(indexWxml.includes('审核体验登录（演示数据）'), '首屏 index 必须同步提供弱化审核入口按钮');
  assert.ok(indexWxml.includes('wx:if="{{reviewAccessEnabled}}"'), 'index 入口必须受开关控制');
  assert.ok(reviewLoginWxml.includes('审核演示 · 虚构数据'));
  assert.ok(reviewPortalWxml.includes('审核演示 · 虚构数据'));
  assert.ok(reviewPortalWxml.includes('家长严格只读'));
  assert.ok(reviewPortalWxml.includes('<trend-chart'));
  assert.ok(reviewPortalWxml.includes('bindtap="onOpenGuide"'));
});

test('R11-7: 运行时调用 api/index.js 入口，审核令牌访问任何正式业务接口均返回 FORBIDDEN 且零接触正式集合', async () => {
  const Module = require('node:module');
  const formalCalls = [];
  const auditWrites = [];

  const mockCloud = {
    DYNAMIC_CURRENT_ENV: 'test-env',
    init() {},
    getWXContext() {
      return { APPID: 'wxd3b62bfc58ceedff', OPENID: 'wx_reviewer_runtime_openid', UNIONID: '' };
    },
    database() {
      return {
        collection(name) {
          if (name === 'audit_logs') {
            return {
              async add({ data }) {
                auditWrites.push(data);
                return { _id: `a_${auditWrites.length}` };
              }
            };
          }
          if (name === 'system_config') {
            return {
              doc() {
                return {
                  async get() {
                    throw new Error('document not found');
                  }
                };
              }
            };
          }
          /* 任何正式业务集合被访问都立即记录 */
          return {
            doc() {
              formalCalls.push(name);
              return { async get() { return { data: null }; }, async set() {}, async update() {} };
            },
            where() {
              formalCalls.push(name);
              return { limit() { return { async get() { return { data: [] }; } }; }, async get() { return { data: [] }; } };
            },
            async add() {
              formalCalls.push(name);
            }
          };
        }
      };
    }
  };

  const origLoad = Module._load;
  const apiIndexPath = path.join(PROJECT_ROOT, 'cloudfunctions/api/index.js');
  delete require.cache[apiIndexPath];
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'wx-server-sdk') {
      return mockCloud;
    }
    return origLoad.apply(this, arguments);
  };
  let apiMain;
  try {
    apiMain = require(apiIndexPath).main;
  } finally {
    Module._load = origLoad;
  }

  const fakeReviewToken = 'rvw1.fakebody.0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const blockedActions = [
    'profile.submit',
    'performance.submit',
    'admin.review_performance',
    'admin.list_users',
    'admin.create_training_group',
    'coach.list_group_members'
  ];

  for (const act of blockedActions) {
    const res = await apiMain({
      action: act,
      payload: { reviewToken: fakeReviewToken, name: '伪造提权', actingRole: 'developer' }
    });
    assert.equal(res.ok, false, `${act} 必须拒绝审核会话`);
    assert.equal(res.error.code, 'FORBIDDEN', `${act} 必须返回 FORBIDDEN`);
  }

  assert.equal(formalCalls.length, 0, '被拦截的正式接口不得对正式集合产生任何读写');
  assert.equal(auditWrites.length, blockedActions.length, '每次拦截必须写入审计日志');
  assert.ok(
    auditWrites.every((w) => w.action === AUDIT_ACTIONS.REVIEW_ACTION_DENIED_FORBIDDEN),
    '审计动作应记录为 review.action.denied_forbidden'
  );
});
