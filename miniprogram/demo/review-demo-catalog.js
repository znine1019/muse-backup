'use strict';

/**
 * 审核体验通道四端演示目录与静态配置（R11）
 *
 * 与既有 miniprogram/demo/（student-demo.js / parent-demo.js / sport-report-demo.js）
 * 协同补齐学生、教练、开发者、家长（只读）四端全部流程入口。
 */

const REVIEW_BANNER = '审核演示 · 虚构数据';

const ROLE_TABS = Object.freeze([
  { key: 'student', label: '学生', badge: '学生端' },
  { key: 'coach', label: '教练', badge: '教练端' },
  { key: 'developer', label: '开发者', badge: '开发者端' },
  { key: 'parent', label: '家长', badge: '只读' }
]);

const ROLE_SUB_TABS = Object.freeze({
  student: [
    { key: 'overview', label: '概览' },
    { key: 'plans', label: '计划' },
    { key: 'performance', label: '成绩·排行' },
    { key: 'report', label: '报告·统计' },
    { key: 'community', label: '反馈·赛·通' },
    { key: 'attendance', label: '考勤' }
  ],
  coach: [
    { key: 'overview', label: '概览' },
    { key: 'review', label: '审绩·排行' },
    { key: 'members', label: '我的组员' },
    { key: 'plans', label: '计划' },
    { key: 'community', label: '反馈·赛·通' },
    { key: 'attendance', label: '考勤' }
  ],
  developer: [
    { key: 'approvals', label: '实名审批' },
    { key: 'accounts', label: '账号治理' },
    { key: 'groups', label: '训练组' },
    { key: 'global', label: '全局·排行' },
    { key: 'attendance', label: '考勤' }
  ],
  parent: [
    { key: 'overview', label: '只读概览' },
    { key: 'plans', label: '训练计划' },
    { key: 'performance', label: '成绩报告' },
    { key: 'attendance', label: '考勤' },
    { key: 'events', label: '反馈·赛·通' }
  ]
});

const PERFORMANCE_EVENT_OPTIONS = Object.freeze([
  { code: 'sprint_100m', name: '100米', unit: '秒', hint: '100米 · 秒 · 8–60（数字越小越快）' },
  { code: 'run_800m', name: '800米', unit: '秒', hint: '800米 · 秒 · 100–600（支持 2:15 分:秒格式）' },
  { code: 'standing_long_jump', name: '立定跳远', unit: '米', hint: '立定跳远 · 米 · 0.5–4.5' },
  { code: 'long_jump', name: '跳远', unit: '米', hint: '跳远 · 米 · 1–10' }
]);

module.exports = {
  PERFORMANCE_EVENT_OPTIONS,
  REVIEW_BANNER,
  ROLE_SUB_TABS,
  ROLE_TABS
};
