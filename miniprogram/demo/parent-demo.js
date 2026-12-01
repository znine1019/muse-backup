'use strict';

/**
 * 家长端演示数据（开发者专用，100% 本地虚构数据，严格只读）
 *
 * 严格约束：
 *   1. 完全离线本地数据，不访问云端数据库、不引入业务接口层、不读写真实业务集合。
 *   2. 仅包含家长端允许查看的白名单字段：
 *      - 不展示精确 GPS 位置 / 经纬度
 *      - 不展示请假原因细节
 *      - 不展示教练内部评价
 *      - 不展示未审核或已驳回成绩
 *      - 不出现任何写入或审批动作
 *   3. 严格与正式版 pages/parent/parent 对齐：
 *      - 7 个分区锚点（sec-overview / sec-plans / sec-performance / sec-attendance / sec-feedback / sec-events / sec-account）
 *      - 4 段只读胶囊切换（计划 / 成绩 / 考勤 / 反馈与赛）
 *      - 训练计划支持展开只读训练明细（togglePlanDetail）
 *      - CATALOG 的 9 个模块 ID 与 config/feature-catalog.js 的 parent 角色严格一一对应
 *   4. 所有瓦片图标均为语义化 SVG 图标 key，与 app.wxss 的 .jg-ic-* 一一对应。
 */

const DEMO_PERIOD_LABEL = '演示周期';

/* 与服务端 PARENT_LINK_STATUS 完全一致的正式状态集合 */
const PARENT_LINK_STATUS = Object.freeze({
  OPEN: 'open',
  USED: 'used',
  EXPIRED: 'expired',
  LOCKED: 'locked',
  PENDING_STUDENT: 'pending_student',
  PENDING_REVIEW: 'pending_review',
  ACTIVE: 'active',
  REJECTED: 'rejected',
  REVOKED: 'revoked'
});

const LINK_STATE_LABELS = Object.freeze({
  [PARENT_LINK_STATUS.OPEN]: '待申请',
  [PARENT_LINK_STATUS.USED]: '已使用',
  [PARENT_LINK_STATUS.EXPIRED]: '已过期',
  [PARENT_LINK_STATUS.LOCKED]: '已锁定',
  [PARENT_LINK_STATUS.PENDING_STUDENT]: '待学生确认',
  [PARENT_LINK_STATUS.PENDING_REVIEW]: '待开发者核验',
  [PARENT_LINK_STATUS.ACTIVE]: '已生效',
  [PARENT_LINK_STATUS.REJECTED]: '已驳回',
  [PARENT_LINK_STATUS.REVOKED]: '已解除'
});

const LINK_DENY_REASONS = Object.freeze({
  [PARENT_LINK_STATUS.OPEN]: '绑定凭证尚未完成家长申请与双步核验，当前不可查看学生数据。',
  [PARENT_LINK_STATUS.USED]: '关联凭证已被使用，请等待正式生效后再查看。',
  [PARENT_LINK_STATUS.EXPIRED]: '本次关联凭证已过期，请重新向学生获取一次性凭证后再发起关联申请。',
  [PARENT_LINK_STATUS.LOCKED]: '该关联凭证因连续错误已锁定，请由学生重新生成凭证。',
  [PARENT_LINK_STATUS.PENDING_STUDENT]: '学生尚未在小程序内确认本次家长关联申请，确认并由俱乐部核验生效后才可查看学生数据。',
  [PARENT_LINK_STATUS.PENDING_REVIEW]: '学生已确认关联申请，正在等待开发者核验；核验通过生效前不展示任何学生训练数据。',
  [PARENT_LINK_STATUS.REJECTED]: '该关联申请已被驳回，当前无权查看学生训练数据。',
  [PARENT_LINK_STATUS.REVOKED]: '家长与学生的关联已解除，当前无权查看学生训练数据。'
});

/* 页内跳转锚点：与正式版 pages/parent/parent.js JUMP_SECTIONS 与 id="sec-*" 严格一一对应 */
const JUMP_SECTIONS = Object.freeze([
  { key: 'overview', label: '学生概览' },
  { key: 'plans', label: '训练计划' },
  { key: 'performance', label: '成绩' },
  { key: 'attendance', label: '考勤' },
  { key: 'feedback', label: '反馈' },
  { key: 'events', label: '赛事通知' },
  { key: 'account', label: '个人中心' }
]);

/* 受保护的业务模块：必须关联状态为 active 才允许读取（使用 feature-catalog 正式 ID） */
const PROTECTED_MODULE_IDS = Object.freeze([
  'parent-overview',
  'parent-plans',
  'parent-performance',
  'parent-attendance',
  'parent-feedback',
  'parent-events'
]);

function isLinkActive(linkState) {
  return linkState === PARENT_LINK_STATUS.ACTIVE;
}

function getLinkStateLabel(linkState) {
  return LINK_STATE_LABELS[linkState] || '未生效';
}

function getLinkDenyReason(linkState) {
  return (
    LINK_DENY_REASONS[linkState] ||
    '当前家长与学生的关联尚未生效，仅「已生效」状态允许只读查看学生业务数据。'
  );
}

const STUDENTS = Object.freeze([
  {
    id: 'demo_stu_1',
    name: '林晨（演示学生）',
    primaryEventName: '100米',
    trainingGroupName: '短跑提高组（演示）',
    trainingGroupNames: ['短跑提高组（演示）'],
    linkState: PARENT_LINK_STATUS.ACTIVE,
    tag: '短跑组 · 演示档案 A',
    overview: {
      pb: { eventName: '100米', value: '11.48', unit: '秒', date: '2026-06-14' },
      approvedCount: 6,
      performance: {
        approvedCount: 6,
        personalBests: [
          { eventCode: 'sprint_100m', eventName: '100米', value: '11.48', unit: '秒', date: '2026-06-14' },
          { eventCode: 'standing_long_jump', eventName: '立定跳远', value: '2.71', unit: '米', date: '2026-06-10' }
        ]
      },
      attendance: {
        validAttendance: 12,
        actualExpected: 14,
        late: 1,
        absent: 0,
        approvedLeave: 1,
        pendingVerification: 1
      },
      attendanceRatePercent: 86,
      attendanceRateText: '86%'
    },
    plans: [
      {
        planId: 'p_plan_1',
        title: '短跑速度耐力周计划（演示）',
        startDate: '2026-06-08',
        endDate: '2026-06-14',
        rangeText: '2026-06-08 至 2026-06-14',
        itemCount: 4,
        itemCountText: '共 4 项训练内容',
        hasTruncatedItems: false,
        items: [
          { key: 'p_plan_1_1', name: '动态热身与高抬腿激活', requirementText: '2 组 · 30 米 · 恢复 60 秒' },
          { key: 'p_plan_1_2', name: '站立式加速跑', requirementText: '6 组 · 30 米 · 恢复 120 秒' },
          { key: 'p_plan_1_3', name: '节奏速度耐力跑', requirementText: '4 组 · 150 米 · 恢复 240 秒' },
          { key: 'p_plan_1_4', name: '核心稳定与拉伸放松', requirementText: '3 组 · 12 次 · 恢复 45 秒' }
        ]
      },
      {
        planId: 'p_plan_2',
        title: '起跑反应与途中跑强化（演示）',
        startDate: '2026-06-15',
        endDate: '2026-06-21',
        rangeText: '2026-06-15 至 2026-06-21',
        itemCount: 3,
        itemCountText: '共 3 项训练内容',
        hasTruncatedItems: false,
        items: [
          { key: 'p_plan_2_1', name: '蹲踞式听令起跑', requirementText: '8 组 · 20 米 · 恢复 90 秒' },
          { key: 'p_plan_2_2', name: '弯道衔接途中跑', requirementText: '3 组 · 120 米 · 恢复 210 秒' },
          { key: 'p_plan_2_3', name: '踝膝力量弹跳练习', requirementText: '3 组 · 15 次 · 恢复 60 秒' }
        ]
      }
    ],
    performanceRows: [
      {
        eventCode: 'sprint_100m',
        eventName: '100米',
        date: '2026-06-14',
        dateText: '2026-06-14 · 已审核',
        valueText: '11.48 秒'
      },
      {
        eventCode: 'standing_long_jump',
        eventName: '立定跳远',
        date: '2026-06-10',
        dateText: '2026-06-10 · 已审核',
        valueText: '2.71 米'
      }
    ],
    /* 家长考勤严格仅展示状态，不含精确 GPS / 坐标 / 请假原因 */
    attendanceRows: [
      { attendanceDate: '2026-06-14', dateText: '2026-06-14', status: '已签到', chip: '已签到' },
      { attendanceDate: '2026-06-11', dateText: '2026-06-11', status: '已请假', chip: '已请假' },
      { attendanceDate: '2026-06-09', dateText: '2026-06-09', status: '迟到', chip: '迟到' }
    ],
    /* 仅展示完成度与学生自评 RPE，不展示教练内部评价 */
    feedbackRows: [
      {
        attendanceDate: '2026-06-14',
        dateText: '2026-06-14',
        rpe: 7,
        completionLabel: '全部完成',
        metaText: '全部完成 · 自评 RPE 7'
      },
      {
        attendanceDate: '2026-06-12',
        dateText: '2026-06-12',
        rpe: 8,
        completionLabel: '部分完成',
        metaText: '部分完成 · 自评 RPE 8'
      }
    ],
    competitionRows: [
      {
        id: 'demo_parent_comp_1',
        competitionId: 'demo_parent_comp_1',
        title: '2026 市青少年田径测试赛（演示）',
        itemsText: '意向项目：100米',
        metaText: '意向项目：100米 · 教练办理中',
        statusLabel: '教练处理中',
        chip: '教练处理中',
        detailText:
          '参赛意向项目：100米（演示）。\n' +
          '当前办理状态：教练处理中。\n' +
          '说明：报名意向不等于官方报名成功，正式报名由教练在赛事官方渠道办理并回填进度。（本条为演示数据。）'
      }
    ],
    noticeRows: [
      {
        id: 'demo_parent_notice_1',
        noticeId: 'demo_parent_notice_1',
        title: '周六测验安排通知（演示）',
        priority: 'important',
        categoryLabel: '训练安排',
        publishedAt: '2026-06-15 18:00',
        chip: '重要',
        detailText:
          '本周六上午 08:30 在示例田径场进行阶段测验，请家长协助提醒孩子保证睡眠并提前 20 分钟到场热身。\n' +
          '测验成绩经教练审核后将同步展示在家长端只读成绩区。（本条为演示通知正文。）'
      },
      {
        id: 'demo_parent_notice_2',
        noticeId: 'demo_parent_notice_2',
        title: '夏季训练补水提醒（演示）',
        priority: 'normal',
        categoryLabel: '安全提示',
        publishedAt: '2026-06-12 09:30',
        chip: '通知',
        detailText:
          '近期气温升高，请家长协助准备充足饮水，训练后及时更换干爽衣物。\n' +
          '（本条为演示通知正文，不代表真实俱乐部公告。）'
      }
    ]
  },
  {
    id: 'demo_stu_2',
    name: '林悦（演示学生）',
    primaryEventName: '800米',
    trainingGroupName: '中长跑基础组（演示）',
    trainingGroupNames: ['中长跑基础组（演示）'],
    /* 待俱乐部核验：模拟真实未生效授权状态，此时绝不返回受保护业务数据 */
    linkState: PARENT_LINK_STATUS.PENDING_REVIEW,
    tag: '中长跑组 · 演示档案 B',
    overview: {
      pb: { eventName: '800米', value: '2:18.40', unit: '', date: '2026-06-11' },
      approvedCount: 3,
      performance: {
        approvedCount: 3,
        personalBests: [
          { eventCode: 'mid_800m', eventName: '800米', value: '2:18.40', unit: '', date: '2026-06-11' }
        ]
      },
      attendance: {
        validAttendance: 9,
        actualExpected: 10,
        late: 0,
        absent: 0,
        approvedLeave: 1,
        pendingVerification: 0
      },
      attendanceRatePercent: 90,
      attendanceRateText: '90%'
    },
    plans: [
      {
        planId: 'p_plan_3',
        title: '有氧耐力与配速建立（演示）',
        startDate: '2026-06-08',
        endDate: '2026-06-14',
        rangeText: '2026-06-08 至 2026-06-14',
        itemCount: 3,
        itemCountText: '共 3 项训练内容',
        hasTruncatedItems: false,
        items: [
          { key: 'p_plan_3_1', name: '匀速有氧跑', requirementText: '1 组 · 2000 米' },
          { key: 'p_plan_3_2', name: '400 米配速间歇', requirementText: '4 组 · 400 米 · 恢复 150 秒' },
          { key: 'p_plan_3_3', name: '核心拉伸恢复', requirementText: '2 组 · 10 次' }
        ]
      }
    ],
    performanceRows: [
      {
        eventCode: 'mid_800m',
        eventName: '800米',
        date: '2026-06-11',
        dateText: '2026-06-11 · 已审核',
        valueText: '2分18.40秒'
      }
    ],
    attendanceRows: [
      { attendanceDate: '2026-06-13', dateText: '2026-06-13', status: '已签到', chip: '已签到' },
      { attendanceDate: '2026-06-10', dateText: '2026-06-10', status: '已请假', chip: '已请假' }
    ],
    feedbackRows: [
      {
        attendanceDate: '2026-06-13',
        dateText: '2026-06-13',
        rpe: 6,
        completionLabel: '全部完成',
        metaText: '全部完成 · 自评 RPE 6'
      }
    ],
    competitionRows: [],
    noticeRows: [
      {
        id: 'demo_parent_notice_3',
        noticeId: 'demo_parent_notice_3',
        title: '中长跑组配速训练说明（演示）',
        priority: 'normal',
        categoryLabel: '训练安排',
        publishedAt: '2026-06-11 17:00',
        chip: '通知',
        detailText: '中长跑组本周重点保持均匀分段配速。（本条为演示通知正文。）'
      }
    ]
  }
]);

/* 家长端全部 9 个功能模块：与 config/feature-catalog.js 的 parent 角色严格一一对应 */
const CATALOG = Object.freeze([
  {
    id: 'parent-overview',
    group: '学生概览',
    name: '学生概览',
    desc: '关联学生的 PB、出勤与关键指标（只读）',
    tone: 'accent',
    icon: 'overview'
  },
  {
    id: 'parent-plans',
    group: '学生概览',
    name: '训练计划',
    desc: '演示周期已发布训练安排（只读）',
    tone: 'brand',
    icon: 'plan'
  },
  {
    id: 'parent-performance',
    group: '学生概览',
    name: '运动成绩',
    desc: '仅展示教练已审核的正式成绩（只读）',
    tone: 'ok',
    icon: 'result'
  },
  {
    id: 'parent-attendance',
    group: '学生概览',
    name: '考勤记录',
    desc: '演示周期签到状态，不展示精确位置（只读）',
    tone: 'plain',
    icon: 'attendance'
  },
  {
    id: 'parent-feedback',
    group: '学生概览',
    name: '训练反馈',
    desc: '学生完成情况与自评强度（只读）',
    tone: 'brand',
    icon: 'feedback'
  },
  {
    id: 'parent-events',
    group: '学生概览',
    name: '赛事与通知',
    desc: '赛事意向进度与俱乐部通知（只读）',
    tone: 'accent',
    icon: 'event'
  },
  {
    id: 'parent-workbench',
    group: '学生概览',
    name: '家长工作台',
    desc: '从页面顶部开始查看全部只读分区',
    tone: 'brand',
    icon: 'workbench'
  },
  {
    id: 'parent-bind',
    group: '关联与账号',
    name: '关联学生管理',
    desc: '使用凭证申请关联、查看状态与解除关联',
    tone: 'brand',
    icon: 'parent'
  },
  {
    id: 'parent-account',
    group: '关联与账号',
    name: '个人中心',
    desc: '关联状态与退出当前会话',
    tone: 'plain',
    icon: 'account'
  }
]);

/* 向后兼容历史短 ID（旧测试与链接），统一归口到 feature-catalog 正式 ID */
const MODULE_ALIASES = Object.freeze({
  overview: 'parent-overview',
  plans: 'parent-plans',
  performance: 'parent-performance',
  attendance: 'parent-attendance',
  feedback: 'parent-feedback',
  events: 'parent-events',
  workbench: 'parent-workbench',
  link: 'parent-bind',
  account: 'parent-account'
});

function resolveParentModuleId(moduleId) {
  const key = String(moduleId || '').trim();
  return MODULE_ALIASES[key] || key;
}

function getStudent(index) {
  const safeIndex = Number.isInteger(index) && index >= 0 && index < STUDENTS.length ? index : 0;
  return { student: STUDENTS[safeIndex], index: safeIndex };
}

function groupCatalog(items) {
  const map = new Map();
  for (const item of items) {
    if (!map.has(item.group)) {
      map.set(item.group, { label: item.group, items: [] });
    }
    map.get(item.group).items.push({ ...item });
  }
  return Array.from(map.values());
}

/**
 * 构建家长演示工作台数据：
 *   - 仅当学生关联状态为 active 时返回受保护业务数据；
 *   - 其他状态（pending_student / pending_review / rejected / unbound / expired）
 *     仅返回学生基础标识与授权状态提示，所有受保护字段置空，严格避免越权泄露。
 */
function buildParentWorkbench(studentIndex = 0, options = {}) {
  const { student, index } = getStudent(studentIndex);
  const linkState = options.linkState || student.linkState;
  const linkActive = isLinkActive(linkState);
  const linkStateLabel = getLinkStateLabel(linkState);

  const studentSummaryList = STUDENTS.map((item) => ({
    id: item.id,
    name: item.name,
    primaryEventName: item.primaryEventName,
    trainingGroupName: item.trainingGroupName,
    trainingGroupNames: item.trainingGroupNames.slice(),
    linkState: item.linkState,
    linkStateLabel: getLinkStateLabel(item.linkState)
  }));

  const currentStudent = {
    id: student.id,
    name: student.name,
    primaryEventName: student.primaryEventName,
    trainingGroupName: student.trainingGroupName,
    trainingGroupNames: student.trainingGroupNames.slice(),
    tag: student.tag,
    linkState,
    linkStateLabel
  };

  if (!linkActive) {
    return {
      students: studentSummaryList,
      studentIndex: index,
      currentStudent,
      linkState,
      linkStateLabel,
      linkActive: false,
      accessNotice: getLinkDenyReason(linkState),
      jumpItems: [],
      overview: null,
      attendanceRatePercent: 0,
      attendanceRateText: '—',
      plans: [],
      performanceRows: [],
      attendanceRows: [],
      feedbackRows: [],
      competitionRows: [],
      noticeRows: [],
      catalogGroups: groupCatalog(CATALOG)
    };
  }

  return {
    students: studentSummaryList,
    studentIndex: index,
    currentStudent,
    linkState,
    linkStateLabel,
    linkActive: true,
    accessNotice: '',
    jumpItems: JUMP_SECTIONS.map((item) => ({ ...item })),
    overview: student.overview,
    attendanceRatePercent: student.overview.attendanceRatePercent,
    attendanceRateText: student.overview.attendanceRateText,
    plans: student.plans,
    performanceRows: student.performanceRows,
    attendanceRows: student.attendanceRows,
    feedbackRows: student.feedbackRows,
    competitionRows: student.competitionRows,
    noticeRows: student.noticeRows,
    catalogGroups: groupCatalog(CATALOG)
  };
}

function buildParentModule(moduleId, studentIndex = 0, options = {}) {
  const canonicalId = resolveParentModuleId(moduleId);
  const meta = CATALOG.find((item) => item.id === canonicalId);
  if (!meta) {
    throw new Error(`家长端演示模块不存在：${moduleId}`);
  }
  const { student } = getStudent(studentIndex);
  const linkState = options.linkState || student.linkState;
  const linkActive = isLinkActive(linkState);
  const linkStateLabel = getLinkStateLabel(linkState);

  /* 受保护模块在关联未生效时绝不返回任何业务数据 */
  if (PROTECTED_MODULE_IDS.includes(canonicalId) && !linkActive) {
    return {
      id: meta.id,
      title: `${meta.name}（只读）`,
      group: meta.group,
      subtitle: `${student.name} · 关联状态：${linkStateLabel}`,
      restricted: true,
      linkState,
      linkStateLabel,
      restrictedReason: getLinkDenyReason(linkState),
      rows: [],
      note: '关联正式生效（学生确认且俱乐部核验通过）后，家长才可只读查看该学生的训练数据。'
    };
  }

  const base = {
    id: meta.id,
    title: `${meta.name}（只读）`,
    group: meta.group,
    restricted: false,
    linkState,
    linkStateLabel
  };

  if (canonicalId === 'parent-overview') {
    return {
      ...base,
      subtitle: `${student.name} · ${student.trainingGroupName}（只读演示）`,
      summary: {
        label: `${student.overview.pb.eventName} PB（演示）`,
        value: student.overview.pb.value,
        unit: student.overview.pb.unit,
        meta: `已审核成绩 ${student.overview.approvedCount} 条 · ${DEMO_PERIOD_LABEL}出勤 ${student.overview.attendance.validAttendance}/${student.overview.attendance.actualExpected}`
      },
      rows: [
        { t: '关联状态', m: `${student.name} · ${linkStateLabel}`, chip: '只读', tone: 'ok' },
        { t: '训练组与主项', m: `${student.trainingGroupName} · ${student.primaryEventName}` }
      ],
      note: '家长端为只读视图，不含任何修改、审批或提交操作。'
    };
  }

  if (canonicalId === 'parent-plans') {
    return {
      ...base,
      subtitle: `${student.name} · 仅展示教练已发布的训练安排`,
      rows: student.plans.map((p) => ({
        t: p.title,
        m: `${p.rangeText} · ${p.itemCountText}`,
        chip: '已发布',
        tone: 'ok'
      })),
      note: '草稿计划与教练内部备忘不会向家长展示。'
    };
  }

  if (canonicalId === 'parent-performance') {
    return {
      ...base,
      subtitle: `${student.name} · 仅展示教练审核通过的正式成绩`,
      rows: student.performanceRows.map((r) => ({ t: r.eventName, m: r.dateText, v: r.valueText })),
      note: '未审核、已驳回的成绩不会展示给家长。'
    };
  }

  if (canonicalId === 'parent-attendance') {
    return {
      ...base,
      subtitle: `${student.name} · ${DEMO_PERIOD_LABEL}签到状态（不展示精确 GPS 位置）`,
      rows: student.attendanceRows.map((r) => ({
        t: r.dateText,
        m: '仅展示签到状态，不展示精确位置或请假原因细节',
        chip: r.chip,
        tone: r.chip === '已签到' ? 'ok' : 'plain'
      })),
      note: '家长端不展示经纬度坐标、定位距离与请假原因详情。'
    };
  }

  if (canonicalId === 'parent-feedback') {
    return {
      ...base,
      subtitle: `${student.name} · 仅共享完成度与自评强度`,
      rows: student.feedbackRows.map((r) => ({ t: r.dateText, m: r.metaText })),
      note: '教练内部评价默认不向家长展示。'
    };
  }

  if (canonicalId === 'parent-events') {
    return {
      ...base,
      subtitle: `${student.name} · 赛事意向进度与俱乐部通知（点击可查看演示详情）`,
      rows: [
        ...student.competitionRows.map((c) => ({
          t: c.title,
          m: c.metaText,
          chip: c.chip,
          tone: 'brand',
          detailType: 'competition',
          detailId: c.id
        })),
        ...student.noticeRows.map((n) => ({
          t: n.title,
          m: `${n.categoryLabel} · ${n.publishedAt}`,
          chip: n.chip,
          tone: n.chip === '重要' ? 'danger' : 'plain',
          detailType: 'notice',
          detailId: n.id
        }))
      ],
      note: '报名意向不等于官方报名成功；点击条目可查看本地演示详情。'
    };
  }

  if (canonicalId === 'parent-workbench') {
    return {
      ...base,
      subtitle: '家长工作台全部只读分区总览',
      rows: JUMP_SECTIONS.map((s) => ({
        t: s.label,
        m: `对应家长工作台 #sec-${s.key} 分区（只读）`,
        chip: '只读',
        tone: 'plain'
      })),
      note: '在家长工作台页面可直接切换关联学生并定位到任意只读分区。'
    };
  }

  if (canonicalId === 'parent-bind') {
    return {
      ...base,
      subtitle: '多学生关联状态与解除说明（演示，不执行写入）',
      rows: STUDENTS.map((item) => ({
        t: item.name,
        m: `${item.tag} · ${item.trainingGroupName}`,
        chip: getLinkStateLabel(item.linkState),
        tone: isLinkActive(item.linkState) ? 'ok' : 'warn'
      })),
      note: '正式环境下，关联需学生本人生成一次性凭证并确认，再经俱乐部核验生效。'
    };
  }

  return {
    ...base,
    subtitle: '家长身份说明（演示）',
    rows: [
      { t: '演示家长账号', m: '林家长（本地虚构示例）' },
      { t: '访问权限', m: '只读查看已生效关联学生的数据；未生效关联绝不展示受保护数据' }
    ],
    note: '演示模式不读取真实用户资料，也不会改变当前开发者身份。'
  };
}

/* 家长端演示详情（仅允许已生效关联学生读取） */
function buildParentDetail(detailType, detailId, studentIndex = 0, options = {}) {
  const { student } = getStudent(studentIndex);
  const linkState = options.linkState || student.linkState;
  if (!isLinkActive(linkState)) {
    return null;
  }
  if (detailType === 'notice') {
    const notice = student.noticeRows.find((entry) => entry.id === detailId);
    if (!notice) {
      return null;
    }
    return {
      id: notice.id,
      isNotice: true,
      typeLabel: '家长只读通知（演示）',
      title: notice.title,
      chip: notice.chip,
      tone: notice.chip === '重要' ? 'danger' : 'brand',
      metaLine: `${notice.publishedAt} · ${notice.categoryLabel} · ${student.name}`,
      body: notice.detailText,
      initialRead: true
    };
  }
  if (detailType === 'competition') {
    const item = student.competitionRows.find((entry) => entry.id === detailId);
    if (!item) {
      return null;
    }
    return {
      id: item.id,
      isNotice: false,
      typeLabel: '赛事意向（演示 · 只读）',
      title: item.title,
      chip: item.chip,
      tone: 'brand',
      metaLine: `${student.name} · ${item.metaText}`,
      body: item.detailText,
      initialRead: true
    };
  }
  return null;
}

module.exports = {
  DEMO_PERIOD_LABEL,
  JUMP_SECTIONS,
  PARENT_LINK_STATUS,
  PROTECTED_MODULE_IDS,
  STUDENTS,
  catalog: CATALOG,
  buildParentDetail,
  buildParentModule,
  buildParentWorkbench,
  getLinkDenyReason,
  getLinkStateLabel,
  groupCatalog,
  isLinkActive,
  resolveParentModuleId
};
