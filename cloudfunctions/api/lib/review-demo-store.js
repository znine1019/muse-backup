'use strict';

/**
 * 审核体验通道隔离演示数据引擎（R11）
 *
 * 硬隔离保证：
 *   1. 纯进程内内存态（按 sessionId 隔离），零数据库依赖，严禁读写任何正式集合。
 *   2. 全部姓名、训练组、成绩、通知、赛事均为显式虚构演示数据（「演示学生 A」等），绝不含真实学员信息或 openid/unionid/手机号。
 *   3. 附件上传路径强制限定为 review-demo/<sessionId>/...，不触碰正式云存储路径。
 *   4. 家长视角（role === 'parent'）严格只读，任何写操作在服务端直接返回 FORBIDDEN。
 *   5. 未审核成绩严禁进入正式排行榜与运动报告 PB，审核通过后实时重算排行榜与曲线点。
 */

const { fail } = require('./errors');

const MAX_SESSIONS = 50;
const SESSION_IDLE_TTL_MS = 2 * 60 * 60 * 1000;
const REVIEW_MATERIAL_PREFIX = 'review-demo/';
const ALLOWED_MATERIAL_EXTS = Object.freeze(['jpg', 'jpeg', 'png', 'pdf']);

const EVENT_DEFS = Object.freeze({
  sprint_100m: { code: 'sprint_100m', name: '100米', unit: '秒', comparison: 'lower', min: 8, max: 60 },
  run_800m: { code: 'run_800m', name: '800米', unit: '秒', comparison: 'lower', min: 100, max: 600 },
  standing_long_jump: { code: 'standing_long_jump', name: '立定跳远', unit: '米', comparison: 'higher', min: 0.5, max: 4.5 },
  long_jump: { code: 'long_jump', name: '跳远', unit: '米', comparison: 'higher', min: 1, max: 10 }
});

const ATTENDANCE_DISABLED_NOTICE = Object.freeze({
  enabled: false,
  title: '考勤（GPS 签到与请假）当前暂不开放',
  summary: '考勤（GPS 签到与请假）当前暂不开放，日常训练安排请以训练计划与俱乐部通知为准。',
  detail: '本版本专注训练计划、成绩申报与审核、运动报告、反馈与赛事管理，GPS 定位签到与请假审批待后续版本统一开放。'
});

function formatMetricValue(value, unit) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return `${value || ''}`;
  }
  if (unit === '秒' && num >= 60) {
    const mins = Math.floor(num / 60);
    const secs = Math.round((num - mins * 60) * 100) / 100;
    const secStr = secs < 10 ? `0${secs}` : `${secs}`;
    return `${mins}分${secStr}秒`;
  }
  const rounded = Math.round(num * 100) / 100;
  return `${rounded} ${unit}`;
}

function parseNumericValue(raw, eventDef) {
  const str = String(raw || '').trim().replace(/：/g, ':');
  if (!str) {
    fail('INVALID_FIELD', `请填写${eventDef.name}成绩数值。`);
  }
  let num = NaN;
  if (eventDef.unit === '秒' && /^\d{1,2}:\d{1,2}(\.\d{1,2})?$/.test(str)) {
    const [m, s] = str.split(':');
    const secVal = Number(s);
    if (secVal < 60) {
      num = Number(m) * 60 + secVal;
    }
  } else {
    num = Number(str);
  }
  if (!Number.isFinite(num) || num < eventDef.min || num > eventDef.max) {
    fail(
      'INVALID_FIELD',
      `${eventDef.name}成绩须在 ${eventDef.min}–${eventDef.max} ${eventDef.unit}之间（当前 ${str}）。`
    );
  }
  return Math.round(num * 100) / 100;
}

function normalizeIsoDate(raw, fallback = '2026-12-07') {
  const text = String(raw || '').trim();
  if (!text) {
    return fallback;
  }
  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) {
    fail('INVALID_FIELD', '日期格式请使用 YYYY-MM-DD。');
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 2000 || y > 2035 || m < 1 || m > 12 || d < 1 || d > 31) {
    fail('INVALID_FIELD', '日期超出有效范围。');
  }
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function sanitizeFileName(raw) {
  const base = String(raw || 'demo-material.jpg').trim().replace(/[\\/]/g, '_');
  const cleaned = base.replace(/[^A-Za-z0-9._\-\u4e00-\u9fa5]/g, '_').slice(0, 60);
  return cleaned || 'demo-material.jpg';
}

function buildInitialState(sessionId) {
  return {
    sessionId,
    seq: 100,
    trainingGroups: [
      {
        id: 'rvw_grp_sprint',
        name: '短跑提高组（演示）',
        seasonLabel: '2026 秋季',
        enabled: true,
        coachUserIds: ['rvw_coach_a']
      },
      {
        id: 'rvw_grp_mid',
        name: '中长跑专项组（演示）',
        seasonLabel: '2026 秋季',
        enabled: true,
        coachUserIds: ['rvw_coach_b']
      },
      {
        id: 'rvw_grp_jump',
        name: '跳远专项组（演示）',
        seasonLabel: '2026 秋季',
        enabled: true,
        coachUserIds: ['rvw_coach_a']
      }
    ],
    accounts: [
      {
        userId: 'rvw_dev_a',
        name: '演示开发者',
        roles: ['developer', 'coach'],
        status: 'active',
        groupId: 'rvw_grp_sprint',
        primaryEventCode: 'sprint_100m',
        realNameVerified: true
      },
      {
        userId: 'rvw_coach_a',
        name: '演示教练 A',
        roles: ['coach'],
        status: 'active',
        groupId: 'rvw_grp_sprint',
        primaryEventCode: 'sprint_100m',
        realNameVerified: true
      },
      {
        userId: 'rvw_coach_b',
        name: '演示教练 B',
        roles: ['coach'],
        status: 'active',
        groupId: 'rvw_grp_mid',
        primaryEventCode: 'run_800m',
        realNameVerified: true
      },
      {
        userId: 'rvw_stu_a',
        name: '演示学生 A',
        roles: ['student'],
        status: 'active',
        groupId: 'rvw_grp_sprint',
        primaryEventCode: 'sprint_100m',
        goalText: '100米目标 11.20 秒（演示）',
        heightCm: 175,
        weightKg: 64,
        realNameVerified: true
      },
      {
        userId: 'rvw_stu_b',
        name: '演示学生 B',
        roles: ['student'],
        status: 'active',
        groupId: 'rvw_grp_sprint',
        primaryEventCode: 'sprint_100m',
        goalText: '100米目标 11.60 秒（演示）',
        heightCm: 172,
        weightKg: 61,
        realNameVerified: true
      },
      {
        userId: 'rvw_stu_c',
        name: '演示学生 C',
        roles: ['student'],
        status: 'active',
        groupId: 'rvw_grp_mid',
        primaryEventCode: 'run_800m',
        goalText: '800米目标 2分05秒（演示）',
        heightCm: 169,
        weightKg: 57,
        realNameVerified: true
      },
      {
        userId: 'rvw_stu_pending',
        name: '演示学生（待审）',
        roles: ['student'],
        status: 'pending_review',
        groupId: 'rvw_grp_sprint',
        primaryEventCode: 'sprint_100m',
        realNameVerified: false
      },
      {
        userId: 'rvw_parent_a',
        name: '演示家长 A',
        roles: ['parent'],
        status: 'active',
        linkedStudentId: 'rvw_stu_a',
        relationLabel: '家长（只读演示）',
        realNameVerified: true
      }
    ],
    registrations: [
      {
        id: 'rvw_reg_1',
        applicantName: '演示学生 D',
        role: 'student',
        roleLabel: '学生实名注册',
        groupId: 'rvw_grp_sprint',
        primaryEventCode: 'sprint_100m',
        status: 'pending',
        submittedAt: '2026-12-06',
        note: '申请加入短跑提高组（演示）'
      }
    ],
    parentLinkReviews: [
      {
        id: 'rvw_plink_1',
        parentName: '演示家长 B',
        studentUserId: 'rvw_stu_b',
        studentName: '演示学生 B',
        relationLabel: '监护人',
        status: 'pending_review',
        submittedAt: '2026-12-06'
      }
    ],
    plans: [
      {
        id: 'rvw_plan_1',
        title: '短跑起跑与途中跑周计划（演示）',
        groupId: 'rvw_grp_sprint',
        status: 'published',
        dateRange: '2026-12-07 至 2026-12-13',
        coachName: '演示教练 A',
        summary: '起跑反应 6×30m · 节奏跑 4×120m · 核心稳定',
        items: [
          { name: '动态热身与高抬腿', detail: '15 分钟 · 跑道直道' },
          { name: '蹲踞式起跑加速', detail: '6 组 × 30 米，组间休 2 分钟' },
          { name: '途中跑节奏控制', detail: '4 组 × 120 米，保持步频' }
        ]
      },
      {
        id: 'rvw_plan_2',
        title: '有氧耐力与间歇跑计划（演示）',
        groupId: 'rvw_grp_mid',
        status: 'published',
        dateRange: '2026-12-07 至 2026-12-13',
        coachName: '演示教练 B',
        summary: '400米间歇 5 组 · 放松慢跑 15 分钟',
        items: [
          { name: '慢跑热身与关节激活', detail: '12 分钟' },
          { name: '400米节奏间歇', detail: '5 组 × 400 米，配速稳定' }
        ]
      },
      {
        id: 'rvw_plan_draft',
        title: '冬训力量周期草稿（未发布）',
        groupId: 'rvw_grp_sprint',
        status: 'draft',
        dateRange: '2026-12-14 至 2026-12-20',
        coachName: '演示教练 A',
        summary: '仅教练端可见草稿，发布前学生端不可见',
        items: [
          { name: '深蹲跳与爆发力组合', detail: '4 组 × 8 次' }
        ]
      }
    ],
    performances: [
      {
        id: 'rvw_perf_1',
        studentUserId: 'rvw_stu_a',
        eventCode: 'sprint_100m',
        value: 12.18,
        achievedAt: '2026-09-12',
        status: 'approved',
        sourceLabel: '队内测验',
        note: '秋季首测（演示）'
      },
      {
        id: 'rvw_perf_2',
        studentUserId: 'rvw_stu_a',
        eventCode: 'sprint_100m',
        value: 11.86,
        achievedAt: '2026-10-10',
        status: 'approved',
        sourceLabel: '队内测验',
        note: '起跑提速明显（演示）'
      },
      {
        id: 'rvw_perf_3',
        studentUserId: 'rvw_stu_a',
        eventCode: 'sprint_100m',
        value: 11.58,
        achievedAt: '2026-11-15',
        status: 'approved',
        sourceLabel: '学生自报',
        note: '已审核通过（演示）'
      },
      {
        id: 'rvw_perf_4',
        studentUserId: 'rvw_stu_b',
        eventCode: 'sprint_100m',
        value: 11.46,
        achievedAt: '2026-11-18',
        status: 'approved',
        sourceLabel: '队内测验',
        note: '当前榜首（演示）'
      },
      {
        id: 'rvw_perf_5',
        studentUserId: 'rvw_stu_c',
        eventCode: 'run_800m',
        value: 141,
        achievedAt: '2026-11-20',
        status: 'approved',
        sourceLabel: '队内测验',
        note: '中长跑阶段测验（演示）'
      },
      {
        id: 'rvw_perf_6',
        studentUserId: 'rvw_stu_a',
        eventCode: 'run_800m',
        value: 154,
        achievedAt: '2026-10-20',
        status: 'approved',
        sourceLabel: '学生自报',
        note: '耐力测试（演示）'
      },
      {
        id: 'rvw_perf_7',
        studentUserId: 'rvw_stu_a',
        eventCode: 'run_800m',
        value: 146,
        achievedAt: '2026-11-22',
        status: 'approved',
        sourceLabel: '学生自报',
        note: '配速提升（演示）'
      },
      {
        id: 'rvw_perf_pending_1',
        studentUserId: 'rvw_stu_a',
        eventCode: 'sprint_100m',
        value: 11.35,
        achievedAt: '2026-12-05',
        status: 'pending',
        sourceLabel: '学生自报',
        note: '电计时阶段测验，待教练审核通过后刷新排行榜第 1 名（演示）'
      }
    ],
    feedbacks: [
      {
        id: 'rvw_fb_1',
        studentUserId: 'rvw_stu_a',
        date: '2026-12-05',
        completion: 'completed',
        completionLabel: '已完成',
        rpe: 7,
        studentComment: '后程步频保持较稳，右小腿轻微发紧，已做好拉伸。',
        coachReply: '下节课先安排 10 分钟小腿放松，起跑前 30 米继续巩固抬头时机。',
        reviewed: true
      },
      {
        id: 'rvw_fb_2',
        studentUserId: 'rvw_stu_b',
        date: '2026-12-06',
        completion: 'partial',
        completionLabel: '部分完成',
        rpe: 8,
        studentComment: '最后两组节奏跑体力偏紧，希望教练看下配速安排。',
        coachReply: '',
        reviewed: false
      }
    ],
    competitions: [
      {
        id: 'rvw_comp_1',
        title: '2026 冬季体考模拟田径赛（演示）',
        date: '2026-12-20',
        location: '演示市田径运动中心',
        events: ['100米', '800米', '立定跳远'],
        deadline: '2026-12-15',
        status: 'published',
        officialNote: '重要提示：系统内「审核通过」仅表示俱乐部内部确认参赛意向，正式报名以教练在赛事官方渠道办理结果为准。'
      }
    ],
    competitionIntents: [
      {
        id: 'rvw_intent_1',
        competitionId: 'rvw_comp_1',
        studentUserId: 'rvw_stu_b',
        selectedEvent: '100米',
        status: 'submitted',
        statusLabel: '待教练审核',
        submittedAt: '2026-12-06',
        materials: [
          {
            id: 'rvw_mat_1',
            fileName: '体检证明示例.jpg',
            storagePath: `${REVIEW_MATERIAL_PREFIX}${sessionId}/seed_medical.jpg`,
            uploadedAt: '2026-12-06'
          }
        ]
      }
    ],
    notices: [
      {
        id: 'rvw_notice_1',
        title: '本周六阶段测验安排通知（演示）',
        categoryLabel: '训练安排',
        priority: 'important',
        publishedAt: '2026-12-06 18:00',
        authorName: '演示教练 A',
        scopeText: '短跑提高组（演示）',
        content: '本周六上午 08:30 进行 100 米阶段测验，请提前 20 分钟完成热身。测验成绩经教练审核通过后计入个人 PB 与排行榜。注：考勤（GPS 签到与请假）当前暂不开放。',
        readBy: []
      },
      {
        id: 'rvw_notice_2',
        title: '冬季训练防寒热身提示（演示）',
        categoryLabel: '安全提示',
        priority: 'normal',
        publishedAt: '2026-12-04 09:30',
        authorName: '演示教练 B',
        scopeText: '全部训练组（演示）',
        content: '近期气温偏低，请务必穿戴保暖外套完成动态热身后再进行高强度冲刺。',
        readBy: ['rvw_stu_a']
      }
    ]
  };
}

function createReviewDemoStore({ nowFn = () => Date.now() } = {}) {
  const sessions = new Map();

  function pruneExpired() {
    const now = nowFn();
    for (const [sid, entry] of sessions.entries()) {
      if (now - entry.lastTouchedAt > SESSION_IDLE_TTL_MS) {
        sessions.delete(sid);
      }
    }
    while (sessions.size >= MAX_SESSIONS) {
      const oldestKey = sessions.keys().next().value;
      if (!oldestKey) {
        break;
      }
      sessions.delete(oldestKey);
    }
  }

  function ensureState(sessionId) {
    const key = String(sessionId || 'default');
    let entry = sessions.get(key);
    if (!entry) {
      pruneExpired();
      entry = {
        state: buildInitialState(key),
        lastTouchedAt: nowFn()
      };
      sessions.set(key, entry);
    } else {
      entry.lastTouchedAt = nowFn();
    }
    return entry.state;
  }

  function nextId(state, prefix) {
    state.seq += 1;
    return `${prefix}_${state.seq}`;
  }

  function decorateGroups(state) {
    const accountMap = new Map(state.accounts.map((a) => [a.userId, a]));
    return state.trainingGroups.map((g) => {
      const coachNames = (g.coachUserIds || [])
        .map((uid) => (accountMap.get(uid) ? accountMap.get(uid).name : ''))
        .filter(Boolean);
      return {
        ...g,
        coachNames,
        coachSummary: coachNames.length ? coachNames.join('、') : '暂未分配教练'
      };
    });
  }

  function groupNameOf(state, groupId) {
    const found = state.trainingGroups.find((g) => g.id === groupId);
    return found ? found.name : '未分组';
  }

  function accountNameOf(state, userId) {
    const found = state.accounts.find((a) => a.userId === userId);
    return found ? found.name : '演示学员';
  }

  function buildLeaderboard(state, eventCode = 'sprint_100m') {
    const def = EVENT_DEFS[eventCode] || EVENT_DEFS.sprint_100m;
    const approved = state.performances.filter(
      (p) => p.eventCode === def.code && p.status === 'approved'
    );
    const bestByStudent = new Map();
    for (const rec of approved) {
      const prev = bestByStudent.get(rec.studentUserId);
      const isBetter =
        !prev ||
        (def.comparison === 'lower' ? rec.value < prev.value : rec.value > prev.value);
      if (isBetter) {
        bestByStudent.set(rec.studentUserId, rec);
      }
    }
    const rows = Array.from(bestByStudent.values()).sort((a, b) =>
      def.comparison === 'lower' ? a.value - b.value : b.value - a.value
    );
    return {
      eventCode: def.code,
      eventName: def.name,
      unit: def.unit,
      comparison: def.comparison,
      ruleNote: '仅计入教练已审核通过的最好成绩；未审核与已驳回成绩不进入正式排行。',
      items: rows.map((rec, idx) => {
        const stu = state.accounts.find((a) => a.userId === rec.studentUserId) || {};
        return {
          rank: idx + 1,
          performanceId: rec.id,
          studentUserId: rec.studentUserId,
          studentName: stu.name || '演示学生',
          groupName: groupNameOf(state, stu.groupId),
          value: rec.value,
          valueText: formatMetricValue(rec.value, def.unit),
          achievedAt: rec.achievedAt,
          isLatestApproved: Boolean(rec.justApproved)
        };
      })
    };
  }

  function buildReportForStudent(state, studentUserId, eventCode = 'sprint_100m') {
    const def = EVENT_DEFS[eventCode] || EVENT_DEFS.sprint_100m;
    const approved = state.performances
      .filter((p) => p.studentUserId === studentUserId && p.eventCode === def.code && p.status === 'approved')
      .slice()
      .sort((a, b) => String(a.achievedAt).localeCompare(String(b.achievedAt)));

    const series = approved.map((p) => ({
      date: p.achievedAt,
      value: p.value,
      displayText: formatMetricValue(p.value, def.unit)
    }));

    let pb = null;
    for (const p of approved) {
      if (!pb || (def.comparison === 'lower' ? p.value < pb.value : p.value > pb.value)) {
        pb = p;
      }
    }

    const first = approved[0] || null;
    const latest = approved[approved.length - 1] || null;
    let deltaText = '暂无阶段对比';
    if (first && latest && approved.length >= 2) {
      const diff = Math.round((latest.value - first.value) * 100) / 100;
      const improved = def.comparison === 'lower' ? diff < 0 : diff > 0;
      deltaText = `${improved ? '进步' : '波动'} ${Math.abs(diff)} ${def.unit}`;
    }

    return {
      studentUserId,
      studentName: accountNameOf(state, studentUserId),
      eventCode: def.code,
      eventName: def.name,
      unit: def.unit,
      comparison: def.comparison,
      axisHint: def.comparison === 'lower' ? '向上 = 用时更短、成绩更好' : '向上 = 距离更远、成绩更好',
      pbText: pb ? formatMetricValue(pb.value, def.unit) : '暂无已审核成绩',
      pbDate: pb ? pb.achievedAt : '',
      deltaText,
      points: series
    };
  }

  function buildCoachGroupMembers(state, coachUserId, filterGroupId = '', isGlobal = false) {
    const allowedGroupIds = isGlobal
      ? state.trainingGroups.map((g) => g.id)
      : state.trainingGroups
          .filter((g) => (g.coachUserIds || []).includes(coachUserId))
          .map((g) => g.id);

    const targetGroupIds =
      filterGroupId && allowedGroupIds.includes(filterGroupId)
        ? [filterGroupId]
        : allowedGroupIds;

    const students = state.accounts.filter(
      (a) => (a.roles || []).includes('student') && targetGroupIds.includes(a.groupId)
    );

    return students.map((stu) => {
      const verified = stu.realNameVerified === true && stu.status === 'active';
      const approved = state.performances.filter(
        (p) => p.studentUserId === stu.userId && p.status === 'approved'
      );
      const latest = approved[approved.length - 1] || null;
      const latestDef = latest ? EVENT_DEFS[latest.eventCode] || EVENT_DEFS.sprint_100m : null;
      return {
        userId: stu.userId,
        name: verified ? stu.name : '未实名学生',
        groupId: stu.groupId,
        groupName: groupNameOf(state, stu.groupId),
        primaryEventName: verified ? (EVENT_DEFS[stu.primaryEventCode]?.name || '100米') : '待核验',
        accountStatus: stu.status,
        statusLabel: stu.status === 'active' ? '正常' : '待审核',
        perfText: verified
          ? latest
            ? `${latestDef.name} ${formatMetricValue(latest.value, latestDef.unit)} · ${latest.achievedAt}`
            : '暂无已审核成绩'
          : '待实名审核后开放',
        goalText: verified ? stu.goalText || '未设置体考目标' : '',
        heightCm: verified ? stu.heightCm || '' : '',
        weightKg: verified ? stu.weightKg || '' : '',
        canViewProfile: verified
      };
    });
  }

  function buildDecoratedPerformances(state, filterFn) {
    return state.performances
      .filter(filterFn)
      .slice()
      .reverse()
      .map((p) => {
        const def = EVENT_DEFS[p.eventCode] || EVENT_DEFS.sprint_100m;
        const stu = state.accounts.find((a) => a.userId === p.studentUserId) || {};
        return {
          ...p,
          studentName: stu.name || '演示学生',
          groupName: groupNameOf(state, stu.groupId),
          eventName: def.name,
          unit: def.unit,
          valueText: formatMetricValue(p.value, def.unit),
          statusLabel:
            p.status === 'approved'
              ? '已审核通过'
              : p.status === 'rejected'
                ? '已驳回'
                : '待教练审核'
        };
      });
  }

  function getRoleSnapshot(sessionId, role, filters = {}) {
    const state = ensureState(sessionId);
    const eventCode = EVENT_DEFS[filters.eventCode] ? filters.eventCode : 'sprint_100m';
    const filterGroupId = typeof filters.trainingGroupId === 'string' ? filters.trainingGroupId : '';
    const groups = decorateGroups(state);
    const leaderboard = buildLeaderboard(state, eventCode);
    const events = Object.values(EVENT_DEFS);

    const decoratePlans = (list) =>
      list.map((pl) => ({
        ...pl,
        groupName: groupNameOf(state, pl.groupId),
        statusLabel: pl.status === 'published' ? '已发布' : '草稿'
      }));

    const decorateIntents = (list) =>
      list.map((it) => {
        const comp = state.competitions.find((c) => c.id === it.competitionId) || {};
        return {
          ...it,
          competitionTitle: comp.title || '演示赛事',
          studentName: accountNameOf(state, it.studentUserId)
        };
      });

    if (role === 'student') {
      const stu = state.accounts.find((a) => a.userId === 'rvw_stu_a');
      const myPerfs = buildDecoratedPerformances(state, (p) => p.studentUserId === 'rvw_stu_a');
      const approvedCount = myPerfs.filter((p) => p.status === 'approved').length;
      const pendingCount = myPerfs.filter((p) => p.status === 'pending').length;
      const publishedPlans = decoratePlans(
        state.plans.filter((p) => p.status === 'published' && p.groupId === stu.groupId)
      );
      const notices = state.notices.map((n) => ({
        ...n,
        isRead: (n.readBy || []).includes('rvw_stu_a')
      }));
      const unreadNoticeCount = notices.filter((n) => !n.isRead).length;
      const myFeedbacks = state.feedbacks
        .filter((f) => f.studentUserId === 'rvw_stu_a')
        .slice()
        .reverse();
      const myIntents = decorateIntents(
        state.competitionIntents.filter((i) => i.studentUserId === 'rvw_stu_a')
      );
      const report = buildReportForStudent(state, 'rvw_stu_a', eventCode);

      return {
        role: 'student',
        readonly: false,
        banner: '审核演示 · 虚构数据',
        profile: {
          userId: stu.userId,
          name: stu.name,
          groupName: groupNameOf(state, stu.groupId),
          primaryEventName: '100米',
          goalText: stu.goalText
        },
        events,
        groups,
        plans: publishedPlans,
        performances: myPerfs,
        leaderboard,
        report,
        stats: {
          approvedCount,
          pendingCount,
          publishedPlansCount: publishedPlans.length,
          feedbackCount: myFeedbacks.length,
          attendanceRatePercent: 86,
          attendanceRateText: '86%',
          periodLabel: '演示周期'
        },
        feedbacks: myFeedbacks,
        competitions: state.competitions,
        competitionIntents: myIntents,
        notices,
        unreadNoticeCount,
        registrations: state.registrations,
        attendanceNotice: ATTENDANCE_DISABLED_NOTICE
      };
    }

    if (role === 'coach') {
      const coachGroupIds = state.trainingGroups
        .filter((g) => (g.coachUserIds || []).includes('rvw_coach_a'))
        .map((g) => g.id);
      const coachGroups = groups.filter((g) => coachGroupIds.includes(g.id));
      const pendingPerformances = buildDecoratedPerformances(state, (p) => {
        const stu = state.accounts.find((a) => a.userId === p.studentUserId);
        return p.status === 'pending' && stu && coachGroupIds.includes(stu.groupId);
      });
      const pendingRegistrations = state.registrations.filter(
        (r) => r.status === 'pending' && coachGroupIds.includes(r.groupId)
      );
      const groupMembers = buildCoachGroupMembers(state, 'rvw_coach_a', filterGroupId, false);
      const feedbacks = state.feedbacks
        .slice()
        .reverse()
        .map((f) => ({
          ...f,
          studentName: accountNameOf(state, f.studentUserId)
        }));
      const report = buildReportForStudent(state, 'rvw_stu_a', eventCode);

      return {
        role: 'coach',
        readonly: false,
        banner: '审核演示 · 虚构数据',
        profile: {
          userId: 'rvw_coach_a',
          name: '演示教练 A',
          scopeSummary: coachGroups.map((g) => g.name).join('、')
        },
        events,
        groups: coachGroups,
        pendingPerformances,
        pendingRegistrations,
        allRegistrations: state.registrations,
        groupMembers,
        plans: decoratePlans(state.plans),
        leaderboard,
        report,
        stats: {
          memberCount: groupMembers.length,
          pendingPerformanceCount: pendingPerformances.length,
          pendingRegistrationCount: pendingRegistrations.length,
          unreviewedFeedbackCount: feedbacks.filter((f) => !f.reviewed).length,
          approvedTotal: state.performances.filter((p) => p.status === 'approved').length,
          ratePercent: 88,
          rateText: '88%'
        },
        feedbacks,
        competitions: state.competitions,
        competitionIntents: decorateIntents(state.competitionIntents),
        notices: state.notices,
        attendanceNotice: ATTENDANCE_DISABLED_NOTICE
      };
    }

    if (role === 'developer') {
      const pendingRegistrations = state.registrations.filter((r) => r.status === 'pending');
      const pendingParentLinks = state.parentLinkReviews.filter(
        (l) => l.status === 'pending_review'
      );
      const pendingPerformances = buildDecoratedPerformances(state, (p) => p.status === 'pending');
      const coaches = state.accounts.filter((a) => (a.roles || []).includes('coach'));
      const groupMembers = buildCoachGroupMembers(state, 'rvw_dev_a', filterGroupId, true);

      return {
        role: 'developer',
        readonly: false,
        banner: '审核演示 · 虚构数据',
        profile: {
          userId: 'rvw_dev_a',
          name: '演示开发者',
          roleLabel: '系统管理员（演示）'
        },
        events,
        pendingRegistrations,
        allRegistrations: state.registrations,
        pendingParentLinks,
        allParentLinks: state.parentLinkReviews,
        accounts: state.accounts.map((a) => ({
          ...a,
          groupName: groupNameOf(state, a.groupId),
          statusLabel:
            a.status === 'active'
              ? '正常'
              : a.status === 'disabled'
                ? '已停用'
                : '待审核'
        })),
        coaches: coaches.map((c) => ({ userId: c.userId, name: c.name })),
        groups,
        groupMembers,
        pendingPerformances,
        leaderboard,
        stats: {
          totalAccounts: state.accounts.length,
          activeGroups: groups.filter((g) => g.enabled).length,
          pendingApprovals: pendingRegistrations.length + pendingParentLinks.length,
          approvedTotal: state.performances.filter((p) => p.status === 'approved').length
        },
        attendanceNotice: ATTENDANCE_DISABLED_NOTICE
      };
    }

    /* 家长视角：严格只读白名单（仅关联已生效学生「演示学生 A」，零内部点评/零未审成绩/零GPS） */
    const stu = state.accounts.find((a) => a.userId === 'rvw_stu_a');
    const approvedPerfs = buildDecoratedPerformances(
      state,
      (p) => p.studentUserId === 'rvw_stu_a' && p.status === 'approved'
    );
    const publishedPlans = decoratePlans(
      state.plans.filter((p) => p.status === 'published' && p.groupId === stu.groupId)
    );
    const report = buildReportForStudent(state, 'rvw_stu_a', eventCode);
    const safeFeedbackSummaries = state.feedbacks
      .filter((f) => f.studentUserId === 'rvw_stu_a')
      .map((f) => ({
        id: f.id,
        date: f.date,
        completionLabel: f.completionLabel,
        summary: '已完成当日训练记录（家长只读视图不展示教练内部评语）。'
      }));

    return {
      role: 'parent',
      readonly: true,
      banner: '审核演示 · 虚构数据',
      readonlyNotice: '家长端为严格只读视角：仅展示已生效关联学生的公开训练进度与已审核成绩，不支持任何修改或审批。',
      linkedStudent: {
        userId: stu.userId,
        name: stu.name,
        groupName: groupNameOf(state, stu.groupId),
        primaryEventName: '100米',
        linkStateLabel: '已生效（演示）',
        pbText: report.pbText,
        pbDate: report.pbDate,
        approvedCount: approvedPerfs.length,
        attendanceRatePercent: 86,
        attendanceRateText: '86%'
      },
      events,
      plans: publishedPlans,
      approvedPerformances: approvedPerfs,
      report,
      feedbackSummaries: safeFeedbackSummaries,
      notices: state.notices.map((n) => ({
        id: n.id,
        title: n.title,
        categoryLabel: n.categoryLabel,
        publishedAt: n.publishedAt,
        content: n.content
      })),
      competitions: state.competitions,
      attendanceNotice: ATTENDANCE_DISABLED_NOTICE
    };
  }

  function applyAction(sessionId, role, operation, data = {}) {
    if (role === 'parent') {
      fail('FORBIDDEN', '家长端为严格只读视角，禁止执行任何写入或审批操作。');
    }
    const state = ensureState(sessionId);

    switch (operation) {
      case 'student.submit_registration': {
        if (role !== 'student' && role !== 'developer') {
          fail('FORBIDDEN', '当前视角不支持提交模拟注册。');
        }
        const applicantName = String(data.applicantName || '').trim() || `演示学生 ${state.seq + 1}`;
        const groupId = state.trainingGroups.some((g) => g.id === data.groupId)
          ? data.groupId
          : 'rvw_grp_sprint';
        const reg = {
          id: nextId(state, 'rvw_reg'),
          applicantName: applicantName.startsWith('演示') ? applicantName : `演示·${applicantName}`,
          role: 'student',
          roleLabel: '学生实名注册',
          groupId,
          primaryEventCode: EVENT_DEFS[data.primaryEventCode] ? data.primaryEventCode : 'sprint_100m',
          status: 'pending',
          submittedAt: '2026-12-07',
          note: String(data.note || '审核通道模拟实名注册申请').slice(0, 120)
        };
        state.registrations.unshift(reg);
        return { message: `已提交「${reg.applicantName}」模拟注册申请，待教练或开发者审核。`, record: reg };
      }

      case 'student.submit_performance': {
        if (role !== 'student') {
          fail('FORBIDDEN', '仅学生视角可申报成绩。');
        }
        const def = EVENT_DEFS[data.eventCode] || EVENT_DEFS.sprint_100m;
        const val = parseNumericValue(data.value, def);
        const achievedAt = normalizeIsoDate(data.achievedAt, '2026-12-07');
        const perf = {
          id: nextId(state, 'rvw_perf'),
          studentUserId: 'rvw_stu_a',
          eventCode: def.code,
          value: val,
          achievedAt,
          status: 'pending',
          sourceLabel: '学生自报',
          note: String(data.note || '审核演示申报成绩').slice(0, 120)
        };
        state.performances.push(perf);
        return {
          message: `已申报 ${def.name} ${formatMetricValue(val, def.unit)}，待教练审核通过后进入正式排行。`,
          record: perf
        };
      }

      case 'student.submit_feedback': {
        if (role !== 'student') {
          fail('FORBIDDEN', '仅学生视角可提交训练反馈。');
        }
        const comment = String(data.studentComment || '').trim();
        if (!comment) {
          fail('INVALID_FIELD', '请填写训练反馈内容。');
        }
        const completion = ['completed', 'partial', 'not_completed'].includes(data.completion)
          ? data.completion
          : 'completed';
        const labelMap = { completed: '已完成', partial: '部分完成', not_completed: '未完成' };
        const fb = {
          id: nextId(state, 'rvw_fb'),
          studentUserId: 'rvw_stu_a',
          date: '2026-12-07',
          completion,
          completionLabel: labelMap[completion],
          rpe: Math.min(10, Math.max(1, Number(data.rpe) || 7)),
          studentComment: comment.slice(0, 200),
          coachReply: '',
          reviewed: false
        };
        state.feedbacks.push(fb);
        return { message: '已提交训练反馈，等待教练查看与点评。', record: fb };
      }

      case 'student.submit_competition_intent': {
        if (role !== 'student') {
          fail('FORBIDDEN', '仅学生视角可提交赛事意向。');
        }
        const comp = state.competitions.find((c) => c.id === data.competitionId) || state.competitions[0];
        const selectedEvent = String(data.selectedEvent || '100米').trim();
        let intent = state.competitionIntents.find(
          (i) => i.competitionId === comp.id && i.studentUserId === 'rvw_stu_a'
        );
        if (!intent) {
          intent = {
            id: nextId(state, 'rvw_intent'),
            competitionId: comp.id,
            studentUserId: 'rvw_stu_a',
            selectedEvent,
            status: 'submitted',
            statusLabel: '待教练审核',
            submittedAt: '2026-12-07',
            materials: []
          };
          state.competitionIntents.unshift(intent);
        } else {
          intent.selectedEvent = selectedEvent;
          intent.status = 'submitted';
          intent.statusLabel = '待教练审核';
        }
        return {
          message: `已提交「${comp.title} · ${selectedEvent}」参赛意向（内部意向，非官方报名成功）。`,
          record: intent
        };
      }

      case 'student.upload_competition_material': {
        if (role !== 'student') {
          fail('FORBIDDEN', '仅学生视角可上传演示参赛材料。');
        }
        const fileName = sanitizeFileName(data.fileName || '演示参赛材料.jpg');
        const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
        if (!ALLOWED_MATERIAL_EXTS.includes(ext)) {
          fail('INVALID_FIELD', '仅支持 jpg、jpeg、png、pdf 格式材料。');
        }
        const comp = state.competitions[0];
        let intent = state.competitionIntents.find(
          (i) => i.competitionId === comp.id && i.studentUserId === 'rvw_stu_a'
        );
        if (!intent) {
          intent = {
            id: nextId(state, 'rvw_intent'),
            competitionId: comp.id,
            studentUserId: 'rvw_stu_a',
            selectedEvent: '100米',
            status: 'submitted',
            statusLabel: '待教练审核',
            submittedAt: '2026-12-07',
            materials: []
          };
          state.competitionIntents.unshift(intent);
        }
        const storagePath = `${REVIEW_MATERIAL_PREFIX}${state.sessionId}/${nowFn()}_${fileName}`;
        const mat = {
          id: nextId(state, 'rvw_mat'),
          fileName,
          storagePath,
          uploadedAt: '2026-12-07'
        };
        intent.materials.push(mat);
        return {
          message: `演示材料已保存至隔离路径（${storagePath}），未触碰正式存储。`,
          record: mat
        };
      }

      case 'student.mark_notice_read': {
        if (role !== 'student') {
          fail('FORBIDDEN', '仅学生视角可标记通知已读。');
        }
        const notice = state.notices.find((n) => n.id === data.noticeId);
        if (!notice) {
          fail('NOT_FOUND', '通知不存在。');
        }
        if (!notice.readBy.includes('rvw_stu_a')) {
          notice.readBy.push('rvw_stu_a');
        }
        return { message: `已将「${notice.title}」标记为已读。`, record: notice };
      }

      case 'coach.publish_plan': {
        if (role !== 'coach' && role !== 'developer') {
          fail('FORBIDDEN', '仅教练或开发者视角可发布训练计划。');
        }
        const title = String(data.title || '').trim();
        if (!title) {
          fail('INVALID_FIELD', '请填写训练计划标题。');
        }
        const groupId = state.trainingGroups.some((g) => g.id === data.groupId)
          ? data.groupId
          : 'rvw_grp_sprint';
        const plan = {
          id: nextId(state, 'rvw_plan'),
          title: title.slice(0, 60),
          groupId,
          status: 'published',
          dateRange: String(data.dateRange || '2026-12-08 至 2026-12-14').slice(0, 40),
          coachName: role === 'developer' ? '演示开发者' : '演示教练 A',
          summary: String(data.summary || '起跑加速 6×30m · 核心训练 15 分钟').slice(0, 120),
          items: [
            { name: String(data.itemName || '主课目训练').slice(0, 40), detail: String(data.summary || '按组次完成并做好拉伸').slice(0, 100) }
          ]
        };
        state.plans.unshift(plan);
        return { message: `已发布训练计划「${plan.title}」，学生端与家长端已同步可见。`, record: plan };
      }

      case 'coach.review_performance': {
        if (role !== 'coach' && role !== 'developer') {
          fail('FORBIDDEN', '仅教练或开发者视角可审核成绩。');
        }
        const decision = data.decision === 'approve' ? 'approved' : data.decision === 'reject' ? 'rejected' : '';
        if (!decision) {
          fail('INVALID_FIELD', '无效的审核操作。');
        }
        const perf = state.performances.find((p) => p.id === data.performanceId);
        if (!perf || perf.status !== 'pending') {
          fail('NOT_FOUND', '该待审成绩不存在或已处理。');
        }
        for (const item of state.performances) {
          delete item.justApproved;
        }
        perf.status = decision;
        if (decision === 'approved') {
          perf.justApproved = true;
        }
        const def = EVENT_DEFS[perf.eventCode] || EVENT_DEFS.sprint_100m;
        return {
          message:
            decision === 'approved'
              ? `已通过 ${accountNameOf(state, perf.studentUserId)} 的 ${def.name} ${formatMetricValue(perf.value, def.unit)}，正式排行榜与报告曲线已更新。`
              : `已驳回 ${accountNameOf(state, perf.studentUserId)} 的 ${def.name} 成绩申报（不进入正式排行）。`,
          record: perf
        };
      }

      case 'coach.review_registration': {
        if (role !== 'coach' && role !== 'developer') {
          fail('FORBIDDEN', '仅教练或开发者视角可审核注册申请。');
        }
        const decision = data.decision === 'approve' ? 'approved' : data.decision === 'reject' ? 'rejected' : '';
        if (!decision) {
          fail('INVALID_FIELD', '无效的审核操作。');
        }
        const reg = state.registrations.find((r) => r.id === data.registrationId);
        if (!reg || reg.status !== 'pending') {
          fail('NOT_FOUND', '该注册申请不存在或已处理。');
        }
        reg.status = decision;
        if (decision === 'approved') {
          const newUid = nextId(state, 'rvw_stu');
          state.accounts.push({
            userId: newUid,
            name: reg.applicantName,
            roles: ['student'],
            status: 'active',
            groupId: reg.groupId,
            primaryEventCode: reg.primaryEventCode || 'sprint_100m',
            goalText: '新审核通过演示学员',
            realNameVerified: true
          });
        }
        return {
          message:
            decision === 'approved'
              ? `已通过「${reg.applicantName}」注册申请并加入演示组员名单。`
              : `已驳回「${reg.applicantName}」注册申请。`,
          record: reg
        };
      }

      case 'coach.reply_feedback': {
        if (role !== 'coach' && role !== 'developer') {
          fail('FORBIDDEN', '仅教练或开发者视角可回复训练反馈。');
        }
        const fb = state.feedbacks.find((f) => f.id === data.feedbackId);
        if (!fb) {
          fail('NOT_FOUND', '训练反馈不存在。');
        }
        const reply = String(data.coachReply || '').trim() || '收到反馈，下次课前调整配速与热身强度。';
        fb.coachReply = reply.slice(0, 200);
        fb.reviewed = true;
        return { message: '已保存教练点评，学生端可见。', record: fb };
      }

      case 'coach.review_competition_intent': {
        if (role !== 'coach' && role !== 'developer') {
          fail('FORBIDDEN', '仅教练或开发者视角可审核赛事意向。');
        }
        const intent = state.competitionIntents.find((i) => i.id === data.intentId);
        if (!intent) {
          fail('NOT_FOUND', '赛事意向记录不存在。');
        }
        const nextStatus = data.status === 'processing' ? 'processing' : 'registered';
        intent.status = nextStatus;
        intent.statusLabel =
          nextStatus === 'processing' ? '内部已审（待官方渠道报名）' : '已标记官方渠道完成';
        return {
          message: `已更新赛事意向状态为「${intent.statusLabel}」（内部审核通过不等同于官方自动报名）。`,
          record: intent
        };
      }

      case 'coach.publish_notice': {
        if (role !== 'coach' && role !== 'developer') {
          fail('FORBIDDEN', '仅教练或开发者视角可发布通知。');
        }
        const title = String(data.title || '').trim();
        if (!title) {
          fail('INVALID_FIELD', '请填写通知标题。');
        }
        const notice = {
          id: nextId(state, 'rvw_notice'),
          title: title.slice(0, 60),
          categoryLabel: '训练安排',
          priority: 'important',
          publishedAt: '2026-12-07 12:00',
          authorName: role === 'developer' ? '演示开发者' : '演示教练 A',
          scopeText: '短跑提高组（演示）',
          content: String(data.content || '请同学们按时查看训练计划并做好热身准备。').slice(0, 300),
          readBy: []
        };
        state.notices.unshift(notice);
        return { message: `已发布通知「${notice.title}」，学生端已出现未读提醒。`, record: notice };
      }

      case 'developer.review_parent_link': {
        if (role !== 'developer') {
          fail('FORBIDDEN', '仅开发者视角可核验家长关联申请。');
        }
        const decision = data.decision === 'approve' ? 'active' : data.decision === 'reject' ? 'rejected' : '';
        if (!decision) {
          fail('INVALID_FIELD', '无效的核验操作。');
        }
        const link = state.parentLinkReviews.find((l) => l.id === data.linkId);
        if (!link || link.status !== 'pending_review') {
          fail('NOT_FOUND', '该家长关联申请不存在或已处理。');
        }
        link.status = decision;
        return {
          message:
            decision === 'active'
              ? `已核验通过「${link.parentName} → ${link.studentName}」只读关联。`
              : `已驳回「${link.parentName}」关联申请。`,
          record: link
        };
      }

      case 'developer.toggle_account_status': {
        if (role !== 'developer') {
          fail('FORBIDDEN', '仅开发者视角可调整账号状态。');
        }
        const acc = state.accounts.find((a) => a.userId === data.targetUserId);
        if (!acc) {
          fail('NOT_FOUND', '演示账号不存在。');
        }
        if ((acc.roles || []).includes('developer')) {
          fail('FORBIDDEN', '受保护的最后一名开发者演示账号不允许停用。');
        }
        acc.status = acc.status === 'active' ? 'disabled' : 'active';
        return {
          message: `已将「${acc.name}」状态切换为「${acc.status === 'active' ? '正常' : '已停用'}」。`,
          record: acc
        };
      }

      case 'developer.create_group': {
        if (role !== 'developer') {
          fail('FORBIDDEN', '仅开发者视角可新建训练组。');
        }
        const name = String(data.name || '').trim();
        if (!name) {
          fail('INVALID_FIELD', '请填写训练组名称。');
        }
        const coachId = state.accounts.some(
          (a) => a.userId === data.coachUserId && (a.roles || []).includes('coach')
        )
          ? data.coachUserId
          : 'rvw_coach_a';
        const grp = {
          id: nextId(state, 'rvw_grp'),
          name: name.includes('演示') ? name.slice(0, 40) : `${name.slice(0, 34)}（演示）`,
          seasonLabel: '2026 秋季',
          enabled: true,
          coachUserIds: [coachId]
        };
        state.trainingGroups.push(grp);
        return { message: `已创建演示训练组「${grp.name}」。`, record: grp };
      }

      case 'developer.toggle_group_coach': {
        if (role !== 'developer') {
          fail('FORBIDDEN', '仅开发者视角可调整教练负责范围。');
        }
        const grp = state.trainingGroups.find((g) => g.id === data.groupId);
        if (!grp) {
          fail('NOT_FOUND', '训练组不存在。');
        }
        const coachId = String(data.coachUserId || '');
        const isCoach = state.accounts.some(
          (a) => a.userId === coachId && (a.roles || []).includes('coach')
        );
        if (!isCoach) {
          fail('INVALID_FIELD', '目标教练不存在。');
        }
        const exists = grp.coachUserIds.includes(coachId);
        grp.coachUserIds = exists
          ? grp.coachUserIds.filter((id) => id !== coachId)
          : [...grp.coachUserIds, coachId];
        return {
          message: `已更新「${grp.name}」负责教练范围。`,
          record: grp
        };
      }

      case 'developer.toggle_group_status': {
        if (role !== 'developer') {
          fail('FORBIDDEN', '仅开发者视角可启停训练组。');
        }
        const grp = state.trainingGroups.find((g) => g.id === data.groupId);
        if (!grp) {
          fail('NOT_FOUND', '训练组不存在。');
        }
        grp.enabled = !grp.enabled;
        return {
          message: `已将「${grp.name}」设为${grp.enabled ? '启用' : '停用'}。`,
          record: grp
        };
      }

      default:
        fail('INVALID_ACTION', '不支持的审核演示操作。');
    }
  }

  function searchDemoRecords(sessionId, role, rawQuery) {
    const state = ensureState(sessionId);
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) {
      return { query: '', accounts: [], members: [], total: 0 };
    }
    /* 严格只查本审核会话内的虚构演示数据；真实学员 ID / 姓名永不命中 */
    const matchedAccounts =
      role === 'developer'
        ? state.accounts.filter(
            (a) =>
              a.userId.toLowerCase().includes(q) ||
              String(a.name || '').toLowerCase().includes(q)
          )
        : [];
    const members =
      role === 'coach' || role === 'developer'
        ? buildCoachGroupMembers(state, 'rvw_coach_a', '', role === 'developer').filter(
            (m) =>
              m.userId.toLowerCase().includes(q) ||
              String(m.name || '').toLowerCase().includes(q)
          )
        : [];
    return {
      query: rawQuery,
      accounts: matchedAccounts.map((a) => ({
        userId: a.userId,
        name: a.name,
        roles: a.roles,
        status: a.status
      })),
      members,
      total: matchedAccounts.length + members.length
    };
  }

  return Object.freeze({
    ensureState,
    getRoleSnapshot,
    applyAction,
    searchDemoRecords
  });
}

module.exports = {
  ATTENDANCE_DISABLED_NOTICE,
  EVENT_DEFS,
  REVIEW_MATERIAL_PREFIX,
  createReviewDemoStore
};
