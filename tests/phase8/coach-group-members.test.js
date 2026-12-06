'use strict';

/**
 * R10-2｜教练端「我的组员」接口（coach.list_group_members）权限、脱敏、分页与页面联动测试
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const createCoachActions = require(path.join(PROJECT_ROOT, 'cloudfunctions/api/actions/coach.js'));
const { AUDIT_ACTIONS } = require(path.join(PROJECT_ROOT, 'cloudfunctions/api/lib/constants.js'));

function createMockRepository(seed = {}) {
  const users = new Map((seed.users || []).map((u) => [u._id, u]));
  const profiles = new Map((seed.profiles || []).map((p) => [p.userId, p]));
  const groups = new Map((seed.groups || []).map((g) => [g._id, g]));
  const memberships = seed.memberships || [];
  const performances = seed.performances || [];
  const audits = [];

  return {
    audits,
    async getUserByIdentity(identity) {
      return users.get(identity.openid) || null;
    },
    async getCoachGroupIds(userId) {
      return memberships
        .filter((m) => m.userId === userId && m.roleInGroup === 'coach' && m.status === 'active')
        .map((m) => m.groupId);
    },
    async listAllTrainingGroups() {
      return Array.from(groups.values());
    },
    async getGroupsMap(ids) {
      const out = new Map();
      for (const id of ids) {
        if (groups.has(id)) out.set(id, groups.get(id));
      }
      return out;
    },
    async listMembershipsForGroups(groupIds, options = {}) {
      const idSet = new Set(groupIds);
      const statusSet = new Set(options.statuses || ['active']);
      const records = memberships.filter(
        (m) => idSet.has(m.groupId) && m.roleInGroup === 'student' && statusSet.has(m.status)
      );
      return { records, total: records.length, incomplete: false };
    },
    async getUsersMap(userIds) {
      const out = new Map();
      for (const id of userIds) {
        if (users.has(id)) out.set(id, users.get(id));
      }
      return out;
    },
    async getProfilesMap(userIds) {
      const out = new Map();
      for (const id of userIds) {
        if (profiles.has(id)) out.set(id, profiles.get(id));
      }
      return out;
    },
    async listApprovedPerformanceRecordsForStatistics({ studentUserIds }) {
      const idSet = new Set(studentUserIds || []);
      const records = performances.filter(
        (p) => p.status === 'approved' && idSet.has(p.studentUserId)
      );
      return { records, total: records.length, incomplete: false };
    },
    async writeAudit(entry) {
      audits.push(entry);
    }
  };
}

function buildSeed() {
  return {
    users: [
      { _id: 'coach_a', status: 'active', roles: ['coach'], _openid: 'secret_openid_ca' },
      { _id: 'coach_b', status: 'active', roles: ['coach'], _openid: 'secret_openid_cb' },
      { _id: 'dev_1', status: 'active', roles: ['developer'] },
      { _id: 'stu_a1', status: 'active', roles: ['student'], _openid: 'secret_openid_s1', unionid: 'secret_union_s1' },
      { _id: 'stu_a2_pending', status: 'pending_review', roles: ['student'], _openid: 'secret_openid_s2' },
      { _id: 'stu_b1', status: 'active', roles: ['student'], _openid: 'secret_openid_sb1' },
      { _id: 'parent_1', status: 'active', roles: ['parent'] }
    ],
    profiles: [
      {
        userId: 'stu_a1',
        name: '林晨',
        reviewStatus: 'approved',
        primaryEventName: '100米',
        birthDate: '2009-05-01',
        heightCm: 175
      },
      {
        userId: 'stu_a2_pending',
        name: '待审同学',
        reviewStatus: 'pending',
        primaryEventName: '800米',
        birthDate: '2010-01-02'
      },
      {
        userId: 'stu_b1',
        name: '周航',
        reviewStatus: 'approved',
        primaryEventName: '跳远'
      }
    ],
    groups: [
      { _id: 'grp_a', name: '短跑A组', enabled: true },
      { _id: 'grp_b', name: '跳远B组', enabled: true },
      { _id: 'grp_empty', name: '空训练组', enabled: true }
    ],
    memberships: [
      { userId: 'coach_a', groupId: 'grp_a', roleInGroup: 'coach', status: 'active' },
      { userId: 'coach_a', groupId: 'grp_empty', roleInGroup: 'coach', status: 'active' },
      { userId: 'coach_b', groupId: 'grp_b', roleInGroup: 'coach', status: 'active' },
      { userId: 'stu_a1', groupId: 'grp_a', roleInGroup: 'student', status: 'active' },
      { userId: 'stu_a2_pending', groupId: 'grp_a', roleInGroup: 'student', status: 'active' },
      { userId: 'stu_b1', groupId: 'grp_b', roleInGroup: 'student', status: 'active' },
      /* 非 active 归属不应出现 */
      { userId: 'stu_b1', groupId: 'grp_a', roleInGroup: 'student', status: 'inactive' }
    ],
    performances: [
      {
        studentUserId: 'stu_a1',
        eventCode: '100m',
        eventName: '100米',
        value: 11.48,
        unit: '秒',
        achievedAt: '2026-06-14',
        status: 'approved'
      },
      {
        studentUserId: 'stu_a2_pending',
        eventCode: '800m',
        eventName: '800米',
        value: 145,
        unit: '秒',
        achievedAt: '2026-06-10',
        status: 'approved'
      }
    ]
  };
}

test('R10-2: 教练 A 仅可见负责组在组学生，看不到教练 B 组学生，且跨组筛选被拒绝', async () => {
  const repo = createMockRepository(buildSeed());
  const actions = createCoachActions({ repository: repo });
  const listGroupMembers = actions['coach.list_group_members'];

  const res = await listGroupMembers({ identity: { openid: 'coach_a' }, payload: {} });
  const ids = res.members.map((m) => m.userId);
  assert.deepEqual(ids, ['stu_a1', 'stu_a2_pending']);
  assert.ok(!ids.includes('stu_b1'), '教练 A 绝不能看到教练 B 组学生或非 active 成员');
  assert.equal(res.groups.length, 2);

  /* 未返回任何 openid / unionid / 生日 / 身高 敏感字段 */
  const rawJson = JSON.stringify(res);
  assert.ok(!rawJson.includes('secret_openid'), '不得泄露 openid');
  assert.ok(!rawJson.includes('secret_union'), '不得泄露 unionid');
  assert.ok(!rawJson.includes('2009-05-01'), '不得泄露出生日期');

  /* 已实名学生有最近一次已审核成绩摘要；待审核学生仅标状态且不展示敏感信息 */
  const activeStu = res.members.find((m) => m.userId === 'stu_a1');
  assert.equal(activeStu.accountStatus, 'active');
  assert.equal(activeStu.canViewProfile, true);
  assert.equal(activeStu.latestPerformance.eventCode, '100m');
  assert.equal(activeStu.latestPerformance.displayValue, '11.48 秒');

  const pendingStu = res.members.find((m) => m.userId === 'stu_a2_pending');
  assert.equal(pendingStu.accountStatus, 'pending_review');
  assert.equal(pendingStu.statusLabel, '待审核');
  assert.equal(pendingStu.canViewProfile, false);
  assert.equal(pendingStu.latestPerformance, null);
  assert.equal(pendingStu.primaryEventName, '');

  /* 教练 A 尝试筛选教练 B 的训练组 -> OUT_OF_SCOPE */
  await assert.rejects(
    () => listGroupMembers({ identity: { openid: 'coach_a' }, payload: { groupId: 'grp_b' } }),
    (err) => err && err.code === 'OUT_OF_SCOPE'
  );

  /* 空训练组返回干净空列表 */
  const emptyRes = await listGroupMembers({
    identity: { openid: 'coach_a' },
    payload: { groupId: 'grp_empty' }
  });
  assert.deepEqual(emptyRes.members, []);
  assert.equal(emptyRes.total, 0);
  assert.equal(emptyRes.hasMore, false);
});

test('R10-2: 学生与家长调用 coach.list_group_members 一律被拒绝 (FORBIDDEN)', async () => {
  const repo = createMockRepository(buildSeed());
  const listGroupMembers = createCoachActions({ repository: repo })['coach.list_group_members'];

  for (const caller of ['stu_a1', 'parent_1']) {
    await assert.rejects(
      () => listGroupMembers({ identity: { openid: caller }, payload: {} }),
      (err) => err && err.code === 'FORBIDDEN'
    );
  }
});

test('R10-2: 开发者可查看全部训练组学生，且必须写入审计日志', async () => {
  const repo = createMockRepository(buildSeed());
  const listGroupMembers = createCoachActions({ repository: repo })['coach.list_group_members'];

  const res = await listGroupMembers({ identity: { openid: 'dev_1' }, payload: {} });
  assert.equal(res.total, 3);
  assert.equal(res.groups.length, 3);
  assert.equal(repo.audits.length, 1);
  assert.equal(repo.audits[0].action, AUDIT_ACTIONS.COACH_GROUP_MEMBERS_VIEWED);
  assert.equal(repo.audits[0].actorUserId, 'dev_1');
});

test('R10-2: 单次返回严格限流最多 100 条并正确分页', async () => {
  const seed = buildSeed();
  for (let i = 0; i < 120; i += 1) {
    const id = `bulk_stu_${String(i).padStart(3, '0')}`;
    seed.users.push({ _id: id, status: 'active', roles: ['student'] });
    seed.profiles.push({ userId: id, name: `学员${String(i).padStart(3, '0')}`, reviewStatus: 'approved' });
    seed.memberships.push({ userId: id, groupId: 'grp_a', roleInGroup: 'student', status: 'active' });
  }
  const repo = createMockRepository(seed);
  const listGroupMembers = createCoachActions({ repository: repo })['coach.list_group_members'];

  const page1 = await listGroupMembers({
    identity: { openid: 'coach_a' },
    payload: { groupId: 'grp_a', limit: 999, offset: 0 }
  });
  assert.equal(page1.limit, 100);
  assert.equal(page1.members.length, 100);
  assert.equal(page1.total, 122);
  assert.equal(page1.hasMore, true);

  const page2 = await listGroupMembers({
    identity: { openid: 'coach_a' },
    payload: { groupId: 'grp_a', limit: 100, offset: 100 }
  });
  assert.equal(page2.members.length, 22);
  assert.equal(page2.hasMore, false);
});

test('R10-2: 前端路由、目录与教练工作台入口均正确挂载我的组员', () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/app.json'), 'utf8'));
  assert.ok(appJson.pages.includes('pages/coach-group-members/coach-group-members'));

  const catalog = require(path.join(PROJECT_ROOT, 'miniprogram/config/feature-catalog.js'));
  const coachIds = catalog.featuresForRole('coach').map((i) => i.id);
  assert.ok(coachIds.includes('coach-group-members'), '教练目录应包含 coach-group-members');

  const coachWxml = fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/pages/coach/coach.wxml'), 'utf8');
  const coachJs = fs.readFileSync(path.join(PROJECT_ROOT, 'miniprogram/pages/coach/coach.js'), 'utf8');
  assert.ok(coachWxml.includes('bindtap="goGroupMembers"'));
  assert.ok(coachJs.includes('/pages/coach-group-members/coach-group-members'));
});
