'use strict';

/**
 * 学生端演示数据（开发者专用，100% 本地虚构数据）
 *
 * 严格约束：
 *   1. 完全离线本地数据，不访问云端数据库、不引入业务接口层、不读写真实业务集合。
 *   2. 姓名、成绩、日期、场次均为固定虚构示例，与真实学生无关。
 *   3. CATALOG 的 12 个模块 ID 与 config/feature-catalog.js 的 student 角色严格一一对应。
 *   4. 「运动数据报告（student-report）」不再保留简化演示模板，统一直跳真实报告页
 *      /pages/student-report/student-report?demo=1，与开发者端入口完全一致。
 *   5. 所有瓦片图标均为语义化 SVG 图标 key，与 app.wxss 的 .jg-ic-* 一一对应。
 */

const DEMO_PERIOD_LABEL = '演示周期';
const STUDENT_REPORT_DEMO_URL = '/pages/student-report/student-report?demo=1';
const PLAN_STATUS = Object.freeze({
  DRAFT: 'draft',
  PUBLISHED: 'published'
});

const STUDENT_PROFILE = Object.freeze({
  name: '林晨（演示学生）',
  trainingGroupName: '短跑提高组（演示）',
  primaryEventName: '100米',
  goalText: '目标 11.20 秒（演示）'
});

/* 训练计划数据源：同时包含已发布与未发布草稿，用于验证学生端可见性边界 */
const TRAINING_PLANS = Object.freeze([
  {
    planId: 'demo_plan_1',
    title: '短跑速度耐力周计划（演示）',
    status: 'published',
    rangeText: '2026-06-08 至 2026-06-14',
    itemsCount: 4,
    summary: '加速跑 6×30m · 节奏跑 4×150m · 核心稳定',
    coach: '示例教练'
  },
  {
    planId: 'demo_plan_2',
    title: '起跑反应与途中跑强化（演示）',
    status: 'published',
    rangeText: '2026-06-15 至 2026-06-21',
    itemsCount: 3,
    summary: '蹲踞式起跑 8×20m · 弯道衔接 3×120m',
    coach: '示例教练'
  },
  {
    planId: 'demo_plan_draft_1',
    title: '暑期周期备选草稿（未发布）',
    status: 'draft',
    rangeText: '2026-07-01 至 2026-07-07',
    itemsCount: 5,
    summary: '教练内部草稿，未发布前不得出现在学生端',
    coach: '示例教练'
  }
]);

/* 学生端只允许看到已发布计划（与正式业务规则一致） */
function getVisiblePlans() {
  return TRAINING_PLANS.filter((item) => item.status === 'published');
}

/* 演示公告数据源：工作台列表、通知模块与详情页共用同一份数据 */
const NOTICES = Object.freeze([
  {
    id: 'demo_notice_1',
    title: '周六测验安排通知（演示）',
    categoryLabel: '训练安排',
    publishedAt: '2026-06-15 18:00',
    author: '示例教练',
    scopeText: '短跑提高组（演示）',
    isImportant: true,
    isRead: false,
    preview: '请提前 20 分钟到田径场热身，并带齐钉鞋与饮水。',
    content:
      '本周六上午 08:30 在示例田径场进行 100 米与立定跳远阶段测验。\n' +
      '1. 请提前 20 分钟到场完成动态热身与起跑器调试。\n' +
      '2. 测验成绩将由教练现场核对，通过审核后才会计入个人最好成绩与排行榜。\n' +
      '3. 如因伤病无法参加，请提前在考勤模块提交请假申请。\n' +
      '（本条为演示通知正文，不代表真实训练安排。）'
  },
  {
    id: 'demo_notice_2',
    title: '夏季训练补水提醒（演示）',
    categoryLabel: '安全提示',
    publishedAt: '2026-06-12 09:30',
    author: '俱乐部安全组（演示）',
    scopeText: '全体训练组（演示）',
    isImportant: false,
    isRead: true,
    preview: '气温升高，训练间隙请少量多次补水，避免剧烈暴饮。',
    content:
      '近期室外训练温度较高，请所有同学随身携带足够饮水或淡盐水。\n' +
      '1. 每组高强度跑后先慢走放松 3–5 分钟，再小口补充水分。\n' +
      '2. 如出现头晕、恶心或抽筋前兆，请立即向当场教练报告并停止训练。\n' +
      '（本条为演示通知正文，不代表真实俱乐部公告。）'
  }
]);

const WORKBENCH = Object.freeze({
  profile: STUDENT_PROFILE,
  todaySessions: [
    {
      sessionId: 'demo_sess_1',
      title: '短跑起跑与加速训练（演示）',
      locationName: '示例田径场 1 号跑道',
      windowText: '16:30–18:00',
      phaseLabel: '模拟签到状态',
      statusLabel: '演示 GPS 签到',
      canCheckIn: true
    },
    {
      sessionId: 'demo_sess_2',
      title: '核心稳定与放松拉伸（演示）',
      locationName: '示例体能馆 2 号区',
      windowText: '19:00–19:45',
      phaseLabel: '模拟未开始',
      statusLabel: '查看模拟考勤',
      canCheckIn: false
    }
  ],
  pb: {
    eventName: '100米',
    value: '11.48',
    unit: '秒',
    achievedAt: '2026-06-14',
    approvedCount: 6,
    goalText: '距演示目标 0.28 秒'
  },
  monthStats: {
    periodLabel: DEMO_PERIOD_LABEL,
    attendanceRateText: '86%',
    attendanceRatePercent: 86,
    validAttendance: 12,
    actualExpected: 14,
    late: 1,
    absent: 0,
    pendingVerification: 1
  },
  progress: [
    {
      eventName: '100米',
      metaText: '首条 11.82 秒 → 最新 11.48 秒',
      changeText: '提升 0.34 秒'
    },
    {
      eventName: '立定跳远',
      metaText: '首条 2.58 米 → 最新 2.71 米',
      changeText: '提升 0.13 米'
    }
  ],
  notices: NOTICES
});

/* 学生端全部 12 个功能模块：与 config/feature-catalog.js 的 student 角色严格一一对应 */
const CATALOG = Object.freeze([
  {
    id: 'student-plans',
    group: '训练与计划',
    name: '训练计划',
    desc: '查看本人训组已发布的训练安排',
    tone: 'brand',
    icon: 'plan'
  },
  {
    id: 'student-attendance',
    group: '训练与计划',
    name: '签到与请假',
    desc: 'GPS 签到、请假申请与历史记录',
    tone: 'ok',
    icon: 'checkin'
  },
  {
    id: 'student-feedback',
    group: '训练与计划',
    name: '训练反馈',
    desc: '提交完成情况与主观用力程度',
    tone: 'plain',
    icon: 'feedback'
  },
  {
    id: 'performance',
    group: '成绩与数据',
    name: '成绩申报',
    desc: '申报成绩，需教练审核后生效',
    tone: 'accent',
    icon: 'submit'
  },
  {
    id: 'student-report',
    group: '成绩与数据',
    name: '运动数据报告',
    desc: '身体指标与正式成绩趋势',
    tone: 'brand',
    icon: 'report',
    directUrl: STUDENT_REPORT_DEMO_URL
  },
  {
    id: 'student-statistics',
    group: '成绩与数据',
    name: '训练统计',
    desc: '个人考勤、成绩与反馈统计',
    tone: 'ok',
    icon: 'stats'
  },
  {
    id: 'performance-leaderboard',
    group: '成绩与数据',
    name: '成绩排行榜',
    desc: '仅使用已审核的正式成绩',
    tone: 'plain',
    icon: 'rank'
  },
  {
    id: 'attendance-statistics',
    group: '成绩与数据',
    name: '考勤统计与排行',
    desc: '出勤率与最低样本口径',
    tone: 'brand',
    icon: 'attendance'
  },
  {
    id: 'student-competitions',
    group: '赛事与通知',
    name: '赛事意向',
    desc: '提交参赛意向并查看教练办理进度',
    tone: 'accent',
    icon: 'event'
  },
  {
    id: 'student-notices',
    group: '赛事与通知',
    name: '俱乐部通知',
    desc: '重要通知置顶与已读状态',
    tone: 'brand',
    icon: 'notice'
  },
  {
    id: 'profile-edit',
    group: '个人中心',
    name: '完善个人档案',
    desc: '身高体重、主项与体考目标',
    tone: 'brand',
    icon: 'profile'
  },
  {
    id: 'link-manage',
    group: '个人中心',
    name: '亲子关联',
    desc: '生成家长关联凭证、确认或解除关联',
    tone: 'ok',
    icon: 'parent'
  }
]);

/* 向后兼容旧短模块别名（历史测试与内部链接使用），统一归口到 feature-catalog 正式 ID */
const MODULE_ALIASES = Object.freeze({
  plans: 'student-plans',
  attendance: 'student-attendance',
  feedback: 'student-feedback',
  'performance-submit': 'performance',
  report: 'student-report',
  statistics: 'student-statistics',
  leaderboard: 'performance-leaderboard',
  competitions: 'student-competitions',
  notices: 'student-notices',
  profile: 'profile-edit',
  link: 'link-manage'
});

function resolveStudentModuleId(moduleId) {
  const key = String(moduleId || '').trim();
  return MODULE_ALIASES[key] || key;
}

function isStudentReportModule(moduleId) {
  return resolveStudentModuleId(moduleId) === 'student-report';
}

/* 每个演示子页面对应的数据（student-report 不保留简化版，由页面直跳真实报告页 ?demo=1） */
const MODULE_BUILDERS = Object.freeze({
  'student-plans': () => {
    const visible = getVisiblePlans();
    return {
      subtitle: '仅展示教练已正式发布的虚构训练计划（未发布草稿不可见）',
      summary: {
        label: '已发布计划（演示）',
        value: String(visible.length),
        unit: '份',
        meta: '固定示例周期 2026-06-08 至 2026-06-21 · 草稿对学生不可见'
      },
      rows: visible.map((plan) => ({
        t: plan.title,
        m: `${plan.rangeText} · ${plan.itemsCount} 项训练内容 · ${plan.summary}`,
        chip: '已发布',
        tone: 'ok'
      })),
      note: '学生端只显示教练已正式发布的计划；草稿或归档前未发布的计划不会出现在学生视图。'
    };
  },

  'student-attendance': () => ({
    subtitle: '模拟签到窗口、请假申请与历史考勤（不调用定位接口）',
    summary: {
      label: `${DEMO_PERIOD_LABEL}出勤率（演示）`,
      value: '86',
      unit: '%',
      meta: '有效出勤 12 / 应签到 14 · 迟到 1 · 请假 1（固定示例数据）'
    },
    rows: [
      { t: '2026-06-15 · 短跑起跑与加速训练', m: '16:30–18:00 · 模拟签到窗口（不代表实时场次）', chip: '模拟签到状态', tone: 'brand' },
      { t: '2026-06-14 · 周末合练', m: '示例田径场 · 模拟 GPS 距离 35 米', chip: '已签到', tone: 'ok' },
      { t: '2026-06-11 · 速度耐力课', m: '学校活动请假 · 教练已批准', chip: '已请假', tone: 'plain' },
      { t: '2026-06-09 · 核心与起跑', m: '距场次开始 12 分钟签到', chip: '迟到', tone: 'warn' }
    ],
    note: '演示模式不会调用 wx.getLocation，也不会写入任何真实考勤或请假记录。'
  }),

  'student-feedback': () => ({
    subtitle: '查看虚拟训练反馈与教练公开评价',
    summary: {
      label: '已提交反馈（演示）',
      value: '5',
      unit: '条',
      meta: '近 5 次平均 RPE 7.2 / 10'
    },
    rows: [
      { t: '2026-06-14 · 全部完成', m: '自评 RPE 7 · 教练公开评语：后程步频保持稳定', chip: '已评阅', tone: 'ok' },
      { t: '2026-06-12 · 部分完成', m: '自评 RPE 8 · 小腿轻微紧绷，减量完成最后两组', chip: '已关注', tone: 'warn' }
    ],
    note: '演示反馈仅用于界面浏览，不写入正式记录。'
  }),

  performance: () => ({
    subtitle: '模拟成绩申报与已审核历史记录（仅本地展示，不提交真实数据）',
    summary: {
      label: '100米 PB（演示）',
      value: '11.48',
      unit: '秒',
      meta: '2026-06-14 取得 · 仅教练审核通过才计入正式成绩'
    },
    form: [
      { label: '测试项目', value: '100米（示例）' },
      { label: '申报成绩', value: '11.42 秒（示例）' },
      { label: '测试日期', value: '2026-06-15' },
      { label: '补充说明', value: '手计时模拟填报（不会写入正式库）' }
    ],
    submitText: '模拟提交申报（仅本地提示）',
    rows: [
      { t: '100米 · 11.48 秒', m: '2026-06-14 · 阶段测验 · 教练已审核', chip: '已审核', tone: 'ok' },
      { t: '立定跳远 · 2.71 米', m: '2026-06-10 · 队内测试 · 教练已审核', chip: '已审核', tone: 'ok' },
      { t: '100米 · 11.42 秒', m: '2026-06-15 · 学生自报 · 等待教练审核', chip: '待审核', tone: 'warn' }
    ],
    note: '待审核与已驳回的成绩不会计入 PB 或排行榜；演示模式不提交任何真实数据。'
  }),

  'student-statistics': () => ({
    subtitle: '固定演示周期的考勤、成绩与反馈汇总',
    summary: {
      label: `${DEMO_PERIOD_LABEL}出勤率（演示）`,
      value: '86',
      unit: '%',
      meta: '固定示例周期 2026-06 · 有效出勤 12 / 应签到 14 · 迟到 1 · 待核实 1'
    },
    rows: [
      { t: '已审核成绩', m: '100米 4 条 · 立定跳远 2 条', v: '6 条' },
      { t: '训练反馈平均 RPE', m: '近 5 次训练自评强度均值', v: '7.2' },
      { t: '未审核成绩说明', m: '待审核或已驳回记录不计入统计与榜单', chip: '口径说明', tone: 'plain' }
    ],
    note: '统计口径与正式页面一致，样本不足或未结束场次不计入缺勤。'
  }),

  'performance-leaderboard': () => ({
    subtitle: '虚构同学示例榜单（仅使用已审核的正式成绩）',
    summary: {
      label: '100米组内示例排名',
      value: '第 2',
      unit: '名',
      meta: '虚构样本 6 人 · 未审核成绩禁止上榜'
    },
    rows: [
      { t: '1. 陈宇（演示）', m: '短跑提高组 · 2026-06-12 已审核', v: '11.35 秒', chip: 'PB', tone: 'brand' },
      { t: '2. 林晨（演示）', m: '短跑提高组 · 2026-06-14 已审核', v: '11.48 秒', chip: '本人', tone: 'ok' },
      { t: '3. 周航（演示）', m: '短跑提高组 · 2026-06-10 已审核', v: '11.62 秒' }
    ],
    note: '所有姓名与成绩均为本地虚构数据，不来自任何真实排行榜接口。'
  }),

  'attendance-statistics': () => ({
    subtitle: '演示周期出勤率分布与最低样本口径说明',
    summary: {
      label: '最低样本门槛（演示）',
      value: '5',
      unit: '场',
      meta: '当前虚构应签到 14 场，已达到上榜样本门槛'
    },
    rows: [
      { t: '1. 周航（演示）', m: '有效出勤 13 / 应签到 14', v: '93%' },
      { t: '2. 林晨（演示）', m: '有效出勤 12 / 应签到 14', v: '86%', chip: '本人', tone: 'ok' },
      { t: '3. 陈宇（演示）', m: '有效出勤 11 / 应签到 14', v: '79%' }
    ],
    note: '未签到不等同于无故缺勤，已批准请假不计入缺勤惩罚。'
  }),

  'student-competitions': () => ({
    subtitle: '虚构赛事列表与教练代办进度演示',
    summary: {
      label: '已提交意向（演示）',
      value: '1',
      unit: '项',
      meta: '报名意向不等于官方报名成功'
    },
    rows: [
      { t: '2026 市青少年田径测试赛（演示）', m: '意向项目：100米 · 教练处理中', chip: '处理中', tone: 'brand' },
      { t: '2026 夏季体考模拟赛（演示）', m: '报名窗口开放中 · 仅演示', chip: '可填报', tone: 'plain' }
    ],
    note: '正式报名由教练在赛事官方渠道完成并回填进度，系统内部审核通过不等于官方报名成功。'
  }),

  'student-notices': () => ({
    subtitle: '重要通知置顶与已读状态演示（点击任一条查看演示正文）',
    summary: {
      label: '未读通知（演示）',
      value: String(NOTICES.filter((item) => !item.isRead).length),
      unit: '条',
      meta: '重要通知自动置顶展示'
    },
    rows: NOTICES.map((item) => ({
      t: item.title,
      m: `${item.publishedAt} · ${item.categoryLabel} · ${item.preview}`,
      chip: item.isImportant ? '重要' : item.isRead ? '已读' : '未读',
      tone: item.isImportant ? 'danger' : item.isRead ? 'plain' : 'brand',
      detailType: 'notice',
      detailId: item.id
    })),
    note: '点击通知可查看本地演示正文，标记已读只改变本地模拟状态，不写入正式通知记录。'
  }),

  'profile-edit': () => ({
    subtitle: '虚构个人档案展示（不读取也不修改任何真实资料）',
    rows: [
      { t: '姓名', m: '林晨（演示学生）' },
      { t: '所属训练组', m: '短跑提高组（演示）' },
      { t: '主项', m: '100米' },
      { t: '身高 / 体重（最近一次示例）', m: '176.5 cm / 63.2 kg' },
      { t: '体考目标', m: '100米 11.20 秒（演示）' }
    ],
    note: '演示页面仅用于预览信息排版，不提供保存修改。'
  }),

  'link-manage': () => ({
    subtitle: '家长关联凭证与授权状态演示（不生成真实一次性凭证）',
    rows: [
      { t: '林家长（演示）', m: '关联状态：已生效（只读查看范围）', chip: '已关联', tone: 'ok' },
      { t: '一次性绑定凭证', m: '演示模式不生成真实凭证，正式流程需学生确认与俱乐部核验' }
    ],
    note: '关联管理涉及隐私授权，演示模式下全部按钮均不写入数据库。'
  })
});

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

function buildStudentWorkbench() {
  const visiblePlans = getVisiblePlans();
  return {
    ...WORKBENCH,
    planOverview: {
      publishedCount: visiblePlans.length,
      items: visiblePlans.map((plan) => ({
        title: plan.title,
        meta: `${plan.rangeText} · ${plan.itemsCount} 项`
      }))
    },
    catalogGroups: groupCatalog(CATALOG)
  };
}

function buildStudentModule(moduleId) {
  const canonicalId = resolveStudentModuleId(moduleId);
  if (canonicalId === 'student-report') {
    throw new Error('运动数据报告演示请直接前往 /pages/student-report/student-report?demo=1');
  }
  const meta = CATALOG.find((item) => item.id === canonicalId);
  const builder = MODULE_BUILDERS[canonicalId];
  if (!meta || !builder) {
    throw new Error(`学生端演示模块不存在：${moduleId}`);
  }
  return {
    id: meta.id,
    title: meta.name,
    group: meta.group,
    ...builder()
  };
}

function getStudentNotice(noticeId) {
  return NOTICES.find((entry) => entry.id === noticeId) || null;
}

/* 按 id 获取单条演示通知详情（不存在时返回 null，不回落到其他通知） */
function buildStudentNoticeDetail(noticeId) {
  const item = getStudentNotice(noticeId);
  if (!item) {
    return null;
  }
  return {
    id: item.id,
    isNotice: true,
    typeLabel: '俱乐部通知（演示）',
    title: item.title,
    chip: item.isImportant ? '重要通知' : '普通通知',
    tone: item.isImportant ? 'danger' : 'brand',
    metaLine: `${item.publishedAt} · ${item.categoryLabel} · ${item.author} · ${item.scopeText}`,
    body: item.content,
    initialRead: Boolean(item.isRead)
  };
}

module.exports = {
  ALL_PLANS: TRAINING_PLANS,
  DEMO_PERIOD_LABEL,
  PLAN_STATUS,
  STUDENT_REPORT_DEMO_URL,
  TRAINING_PLANS,
  NOTICES,
  catalog: CATALOG,
  buildStudentModule,
  buildStudentNoticeDetail,
  buildStudentWorkbench,
  getStudentNotice,
  getVisiblePlans,
  groupCatalog,
  isStudentReportModule,
  resolveStudentModuleId,
  visibleStudentPlans: getVisiblePlans
};
