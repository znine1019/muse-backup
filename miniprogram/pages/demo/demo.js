'use strict';

/**
 * 开发者专用演示预览页（学生端 / 家长端）
 *
 * 硬性安全约束：
 *   1. 不引入 services/api，不直接或间接调用任何业务读写接口。
 *   2. 仅在 develop / trial 环境，且 getApp().ensureSession({ force: true }) 返回的真实身份
 *      包含已启用的 developer 角色时才允许渲染；否则显示拒绝说明并不构建任何演示数据。
 *   3. 不修改真实账号角色，不写业务存储；退出演示时清理演示临时状态并回到开发者工作台。
 *   4. 学生端「运动数据报告（student-report）」直跳真实报告页 /pages/student-report/student-report?demo=1，
 *      与开发者工作台入口完全一致，不保留简化演示版详情。
 *   5. 家长端演示结构、组件、7 个分区锚点与 4 段只读切换与正式版 pages/parent/parent 严格一致。
 */

const {
  DEMO_MARKER,
  DEMO_NOTICE,
  checkDemoAccess,
  clearDemoState,
  isSupportedDemoRole,
  roleLabel
} = require('../../demo/demo-guard');
const STUDENT_DEMO = require('../../demo/student-demo');
const PARENT_DEMO = require('../../demo/parent-demo');
const { getSessionDestination } = require('../../utils/session');

function parseStudentIndex(raw) {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

const PARENT_SECTION_KEYS = PARENT_DEMO.JUMP_SECTIONS.map((item) => item.key);

function sectionToTabIndex(section) {
  if (section === 'performance') {
    return 1;
  }
  if (section === 'attendance') {
    return 2;
  }
  if (section === 'feedback' || section === 'events') {
    return 3;
  }
  return 0;
}

Page({
  data: {
    loading: true,
    ready: false,
    error: '',
    deniedDestination: '/pages/index/index',
    demoMarker: DEMO_MARKER,
    demoNotice: DEMO_NOTICE,
    role: '',
    isParent: false,
    view: 'workbench',
    pageTitle: '演示预览',
    pageMeta: '',
    roleLabel: '',
    roleTone: 'brand',
    student: null,
    parent: null,
    parentTab: 0,
    expandedPlanId: '',
    scopeRevealing: false,
    catalogGroups: [],
    module: null,
    detail: null,
    localRead: false,
    simulatedSubmit: '',
    activeSection: ''
  },

  onLoad(options = {}) {
    this.routeOptions = {
      role: String(options.role || '').trim(),
      view: String(options.view || '').trim(),
      module: String(options.module || '').trim(),
      detail: String(options.detail || '').trim(),
      id: String(options.id || '').trim(),
      studentIndex: parseStudentIndex(options.student)
    };
    this.initDemo();
  },

  onHide() {
    this.clearUiTimers();
  },

  onUnload() {
    this.clearUiTimers();
  },

  clearUiTimers() {
    if (this._revealTimer) {
      if (typeof clearTimeout === 'function') {
        clearTimeout(this._revealTimer);
      }
      this._revealTimer = null;
    }
  },

  async initDemo() {
    this.setData({
      loading: true,
      ready: false,
      error: '',
      student: null,
      parent: null,
      catalogGroups: [],
      module: null,
      detail: null,
      localRead: false,
      simulatedSubmit: '',
      activeSection: '',
      parentTab: 0,
      expandedPlanId: '',
      scopeRevealing: false
    });

    try {
      const session = await getApp().ensureSession({ force: true });
      const access = checkDemoAccess(session);
      if (!access.ok) {
        const destination = getSessionDestination(session);
        this.setData({
          loading: false,
          ready: false,
          error: access.reason,
          deniedDestination: (destination && destination.url) || '/pages/index/index'
        });
        return;
      }

      const { role } = this.routeOptions;
      if (!isSupportedDemoRole(role)) {
        this.setData({
          loading: false,
          ready: false,
          error: '演示参数无效，仅支持预览学生端或家长端界面。',
          deniedDestination: '/pages/admin/admin'
        });
        return;
      }

      this.applyDemoData();
    } catch (error) {
      this.setData({
        loading: false,
        ready: false,
        error: (error && error.message) || '演示预览加载失败，请返回开发者工作台重试。',
        deniedDestination: '/pages/admin/admin'
      });
    }
  },

  applyDemoData() {
    const { role, view, module, detail, id, studentIndex } = this.routeOptions;
    const isParent = role === 'parent';
    const label = `${roleLabel(role)} · 演示`;
    const tone = isParent ? 'accent' : 'brand';

    /* 学生端运动数据报告：已通过开发者守卫校验后，直接跳转真实报告页 ?demo=1（无简化版） */
    if (!isParent && module && STUDENT_DEMO.isStudentReportModule(module)) {
      const target = STUDENT_DEMO.STUDENT_REPORT_DEMO_URL;
      if (typeof wx.redirectTo === 'function') {
        wx.redirectTo({ url: target });
      } else {
        wx.navigateTo({ url: target });
      }
      return;
    }

    /* 详情视图：通知正文 / 家长赛事意向详情（均来自本地演示数据集，禁止回落串台） */
    if (detail) {
      const detailData = isParent
        ? PARENT_DEMO.buildParentDetail(detail, id, studentIndex)
        : detail === 'notice'
          ? STUDENT_DEMO.buildStudentNoticeDetail(id)
          : null;
      if (!detailData) {
        this.setData({
          loading: false,
          ready: false,
          error: '未找到对应的演示详情内容，或当前关联状态无权查看。',
          deniedDestination: `/pages/demo/demo?role=${role}`
        });
        return;
      }
      this.setData({
        loading: false,
        ready: true,
        role,
        isParent,
        view: 'detail',
        pageTitle: detailData.title,
        pageMeta: detailData.metaLine,
        roleLabel: label,
        roleTone: tone,
        detail: detailData,
        localRead: Boolean(detailData.initialRead)
      });
      return;
    }

    if (view === 'catalog') {
      const groups = isParent
        ? PARENT_DEMO.groupCatalog(PARENT_DEMO.catalog)
        : STUDENT_DEMO.groupCatalog(STUDENT_DEMO.catalog);
      this.setData({
        loading: false,
        ready: true,
        role,
        isParent,
        view: 'catalog',
        pageTitle: isParent ? '家长端全部功能（演示）' : '学生端全部功能（演示）',
        pageMeta: '按业务分类浏览演示入口，点击任意条目查看模拟界面',
        roleLabel: label,
        roleTone: tone,
        catalogGroups: groups
      });
      return;
    }

    if (module) {
      const canonicalParentModule = isParent ? PARENT_DEMO.resolveParentModuleId(module) : '';
      if (isParent && canonicalParentModule === 'parent-workbench') {
        const parentData = PARENT_DEMO.buildParentWorkbench(studentIndex);
        this.setData({
          loading: false,
          ready: true,
          role,
          isParent: true,
          view: 'workbench',
          pageTitle: '家长工作台（演示）',
          pageMeta: '只读演示视图 · 可切换两名虚构学生查看页面排版',
          roleLabel: label,
          roleTone: tone,
          parent: parentData,
          parentTab: 0,
          activeSection: 'overview',
          expandedPlanId: ''
        });
        return;
      }
      const moduleData = isParent
        ? PARENT_DEMO.buildParentModule(module, studentIndex)
        : STUDENT_DEMO.buildStudentModule(module);
      this.setData({
        loading: false,
        ready: true,
        role,
        isParent,
        view: 'module',
        pageTitle: moduleData.title,
        pageMeta: moduleData.subtitle,
        roleLabel: label,
        roleTone: tone,
        module: moduleData
      });
      return;
    }

    if (isParent) {
      const parentData = PARENT_DEMO.buildParentWorkbench(studentIndex);
      this.setData({
        loading: false,
        ready: true,
        role,
        isParent: true,
        view: 'workbench',
        pageTitle: '家长工作台（演示）',
        pageMeta: '只读演示视图 · 可切换两名虚构学生查看页面排版',
        roleLabel: label,
        roleTone: tone,
        parent: parentData,
        parentTab: 0,
        activeSection: parentData.linkActive ? 'overview' : '',
        expandedPlanId: ''
      });
      return;
    }

    const studentData = STUDENT_DEMO.buildStudentWorkbench();
    this.setData({
      loading: false,
      ready: true,
      role,
      isParent: false,
      view: 'workbench',
      pageTitle: '学生工作台（演示）',
      pageMeta: `${studentData.profile.name} · ${studentData.profile.trainingGroupName}`,
      roleLabel: label,
      roleTone: tone,
      student: studentData,
      catalogGroups: studentData.catalogGroups
    });
  },

  onStudentChange(event) {
    if (!this.data.isParent) {
      return;
    }
    const index = parseStudentIndex(event && event.detail && event.detail.value);
    this.routeOptions.studentIndex = index;
    const parentData = PARENT_DEMO.buildParentWorkbench(index);
    this.clearUiTimers();
    this.setData({
      parent: parentData,
      parentTab: 0,
      expandedPlanId: '',
      scopeRevealing: true,
      activeSection: parentData.linkActive ? 'overview' : ''
    });
    if (typeof setTimeout === 'function') {
      this._revealTimer = setTimeout(() => {
        this._revealTimer = null;
        this.setData({ scopeRevealing: false });
      }, 240);
    } else {
      this.setData({ scopeRevealing: false });
    }
  },

  onParentTabSelect(event) {
    if (!this.data.isParent || !this.data.parent || !this.data.parent.linkActive) {
      return;
    }
    const index = Number(
      event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.index
    );
    const keys = ['plans', 'performance', 'attendance', 'feedback'];
    if (Number.isFinite(index) && index !== this.data.parentTab) {
      this.setData({
        parentTab: index,
        activeSection: keys[index] || 'plans'
      });
    }
  },

  togglePlanDetail(event) {
    const planId =
      event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.planId;
    if (!planId) {
      return;
    }
    this.setData({
      expandedPlanId: this.data.expandedPlanId === planId ? '' : planId
    });
  },

  goSection(event) {
    const section = event && event.currentTarget && event.currentTarget.dataset.section;
    if (!section || PARENT_SECTION_KEYS.indexOf(section) === -1) {
      return;
    }
    /* 未生效关联不允许定位到受保护分区，与数据隔离保持一致 */
    if (!this.data.parent || !this.data.parent.linkActive) {
      return;
    }
    const nextTab = sectionToTabIndex(section);
    const tabChanged = nextTab !== this.data.parentTab;
    this.setData({
      activeSection: section,
      parentTab: nextTab
    });
    const runScroll = () => this.scrollToParentSection(section);
    if (tabChanged && typeof wx !== 'undefined' && typeof wx.nextTick === 'function') {
      wx.nextTick(runScroll);
    } else {
      runScroll();
    }
  },

  scrollToParentSection(section) {
    const selector = `#sec-${section}`;
    const fallbackScroll = () => {
      if (typeof wx.createSelectorQuery !== 'function') {
        return;
      }
      const query = wx.createSelectorQuery();
      let rectTop = null;
      let scrollTop = 0;
      let done = 0;
      const commit = () => {
        done += 1;
        if (done < 2 || rectTop === null) {
          return;
        }
        const targetTop = Math.max(0, Math.round(scrollTop + rectTop - 12));
        wx.pageScrollTo({ scrollTop: targetTop, duration: 240 });
      };
      query.select(selector).boundingClientRect((rect) => {
        if (rect && typeof rect.top === 'number') {
          rectTop = rect.top;
        }
        commit();
      }).exec();
      query.selectViewport().scrollOffset((viewport) => {
        if (viewport && typeof viewport.scrollTop === 'number') {
          scrollTop = viewport.scrollTop;
        }
        commit();
      }).exec();
    };

    if (typeof wx.pageScrollTo === 'function') {
      wx.pageScrollTo({
        selector,
        duration: 240,
        fail: fallbackScroll
      });
    } else {
      fallbackScroll();
    }
  },

  goModule(event) {
    const moduleId = event && event.currentTarget && event.currentTarget.dataset.module;
    if (!moduleId) {
      return;
    }
    /* 学生端「运动数据报告」直跳真实报告页 ?demo=1，与开发者端入口完全一致 */
    if (!this.data.isParent && STUDENT_DEMO.isStudentReportModule(moduleId)) {
      wx.navigateTo({ url: STUDENT_DEMO.STUDENT_REPORT_DEMO_URL });
      return;
    }
    const query = [`role=${this.data.role}`, `module=${encodeURIComponent(moduleId)}`];
    if (this.data.isParent && this.data.parent) {
      query.push(`student=${this.data.parent.studentIndex}`);
    }
    wx.navigateTo({ url: `/pages/demo/demo?${query.join('&')}` });
  },

  openDetail(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const detailType = String(dataset.detail || '').trim();
    const detailId = String(dataset.id || '').trim();
    if (!detailType || !detailId) {
      return;
    }
    const query = [
      `role=${this.data.role}`,
      `detail=${encodeURIComponent(detailType)}`,
      `id=${encodeURIComponent(detailId)}`
    ];
    if (this.data.isParent && this.data.parent) {
      query.push(`student=${this.data.parent.studentIndex}`);
    }
    wx.navigateTo({ url: `/pages/demo/demo?${query.join('&')}` });
  },

  goCatalog() {
    const query = [`role=${this.data.role}`, 'view=catalog'];
    if (this.data.isParent && this.data.parent) {
      query.push(`student=${this.data.parent.studentIndex}`);
    }
    wx.navigateTo({ url: `/pages/demo/demo?${query.join('&')}` });
  },

  goWorkbench() {
    const query = [`role=${this.data.role}`];
    if (this.data.isParent) {
      query.push(`student=${this.routeOptions.studentIndex || 0}`);
    }
    wx.navigateTo({ url: `/pages/demo/demo?${query.join('&')}` });
  },

  /* 详情页返回列表：存在上一页时原生返回以保留列表状态，否则回到当前角色演示工作台 */
  goBackToList() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    if (pages && pages.length > 1 && typeof wx.navigateBack === 'function') {
      wx.navigateBack({ delta: 1 });
      return;
    }
    this.goWorkbench();
  },

  /* 通知演示详情标记已读：仅改变本地演示状态，绝不调用正式已读接口 */
  simulateMarkRead() {
    if (!this.data.detail || !this.data.detail.isNotice) {
      return;
    }
    this.setData({ localRead: true });
  },

  /* 仅用于学生演示表单的纯本地交互反馈，不触达任何接口或存储 */
  simulateSubmit() {
    this.setData({
      simulatedSubmit: '已完成本地模拟提交（演示模式不发送网络请求，不写入任何正式数据）。'
    });
  },

  goAdmin() {
    clearDemoState();
    wx.reLaunch({ url: '/pages/admin/admin' });
  },

  goDeniedDestination() {
    clearDemoState();
    wx.reLaunch({ url: this.data.deniedDestination || '/pages/index/index' });
  }
});
