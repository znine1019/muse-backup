# 乔格训迹系统｜V1.6 微信小程序

乔格体育俱乐部内部使用的微信原生小程序。阶段1至阶段6已完成本地开发、自动化回归和云端基础验证；阶段6统计索引与新版 `api` 已部署，真实多角色统计验收统一归入阶段T。

V1.6.1 hotfix 分支已新增教练实名注册：使用 `coach_profiles` 复用现有用户、注册审核、角色绑定和审计体系；开发者账号列表支持实名姓名、无姓名占位及按实名/角色/状态/时间筛选。普通 `admin.assign_role` 已禁止在缺少 approved 教练实名资料时直接授予 coach。HOTFIX-01 第二轮新增账号受控逻辑删除与训练组安全归档，删除前检查业务关联，保留历史业务文档和审计，并阻断已删除账号再次登录恢复。

V1.6.2 已完成未实名账号零写入准入、历史无实名账号清理和 Developer 控制台服务端实名过滤。Stage C 进一步统一了全局通知/赛事的完整训练组管理范围，修复邀请码跨家长并发核销与最后一个 Developer 的并发生命周期保护，并补齐账号/训练组删除入口的真实页面调用回归。

V1.6.5（R9）已基于 `ui-ux-pro-max` 的 `Bento Box Grid + Soft UI Evolution + Enterprise SaaS Mobile` 检索决策完成全站 37 页**从零重设计——白底墨黑 + 主蓝 `#3B5BFF` + 靛紫 `#7C5CFF` 单主题轻盈体系**：彻底取消深色模式与一切日夜切换，全局采用 `24rpx` 成品圆角卡片、柔和多层阴影与 `#F5F7FA` 承托面；放弃 R8 四端同壳横向 `<swiper>` Deck，改为四角色异构布局（学生端非对称 Bento 脉搏首屏、教练端 4 联待办快览 + 实时考勤指挥卡 + 分诊队列、开发者端 2×2 系统健康遥测 Bento + 四段胶囊治理、家长端严格只读关爱时间线、排行榜前三领奖台 + 成绩表、签到脉冲中心、计划编辑连线三步步骤条）；完整恢复等宽数字滚轮（`<jg-roll-num>`）、渐变进度条生长（`.jg-prog-bar`）、Canvas 2D 环形仪表递增（`<jg-stat-ring>`）、折线自左向右绘制（`<trend-chart>`）、列表错峰入场、按压反馈、视图转场与底部弹性抽屉；详见 [V1.6.5 靛紫设计规范](docs/V1.6.5_靛紫设计规范.md)。本轮仅改前端，未改动云函数、数据库或云端权限，未上传发布。

## 当前实现

- 微信云开发初始化使用真实环境 `cloud1-d8g0egkli3191959a`。
- 云函数 `api` 负责登录、注册、审核、角色和训练组管理，按业务域拆分模块。
- 云函数 `health_check` 用于验证云函数及数据库集合连接。
- 微信身份首次登录保持零写入；学生、家长、教练只有在主动提交合法实名资料后才创建用户、资料、审核与成功审计。
- 学生首次注册、待审核、驳回后重新提交。
- 开发者安全初始化必须同时通过服务端 OpenID 白名单、一次性初始化码和事务状态校验。
- 开发者、教练员、学生三级角色，所有角色和范围由云函数重新校验。
- 开发者可管理角色、审核注册和训练组；教练员只能审核负责训练组内学生；学生只读取本人档案。
- 开发者可停用或启用账号；账号停用后即使保留原角色也不能访问内部数据。
- 训练组使用独立 `groupId` 和年份／周期字段，允许跨周期同名而不影响权限归属。
- 所有新增身份和权限操作写入审计日志。
- 学生档案扩展主项、兼项、训练年限／经历、体考目标和身高体重历史。
- 学生可提交PB成绩，成绩保持待审核状态，未审核成绩不能作为正式排行榜数据。
- 成绩项目由服务端配置单位和比较规则，计时项目越小越好，远度项目越大越好。
- 教练和开发者可按训练组范围查看学生档案；成绩审核接口已完成本地实现。
- 学生和授权教练可查看运动数据报告：身体指标趋势、approved成绩趋势、正式PB、体考目标比较和阶段变化。
- 正式PB基于完整 approved 历史计算；图表使用独立有界点数，历史读取不完整时会显式失败，不返回错误PB。
- 教练和开发者可通过成绩审核页面完成待审核成绩的通过或驳回，驳回需填写意见；并发审核不会互相覆盖。
- 教练可创建、编辑、发布、归档和复制训练计划；学生可按今日、本周和历史查看所属训练组已发布的训练计划。
- 开发者工作台在开发/预览环境提供“预览运动数据报告（DEMO）”入口，复用学生报告页与Canvas组件展示本地虚构演示数据；正式发布环境自动禁用。
- 训练计划使用单集合 `training_plans`，支持草稿/发布/归档、版本并发保护、幂等创建与复制、重要操作审计。
- 教练可在授权训练组内创建GPS考勤场次，设置签到地点、范围、时间窗口与迟到规则，查看应到、签到、迟到、请假、异常名单。
- 学生主动签到时获取一次位置，服务端计算距离并判定签到/迟到/待核实；支持请假申请、撤销与历史记录，教练审批后联动考勤。
- 阶段5本地实现赛事意向、俱乐部通知和训练反馈：学生可提交多项目参赛意向、查看通知与反馈；教练可按训练组管理赛事、发布通知、更新办理状态、评价反馈并导出真实XLSX名单。
- 赛事报名明确为内部意向收集与资料汇总，官方报名仍由教练在外部平台完成；系统不保存赛事平台密码，也不自动向第三方提交。
- 阶段5云端结构已部署：新增5个ADMINONLY集合和9个非唯一业务索引；`api` 仍为Nodejs16.13、`index.main`、256MB、3秒、无环境变量，阶段1至阶段4路由保留。
- 阶段6本地实现统计报表与排行榜：学生个人统计、正式成绩周期榜、考勤统计与出勤率榜、教练/developer统计工作台，以及成绩和考勤XLSX导出。
- 统计只使用真实业务数据；approved成绩参与正式PB和榜单，pending/rejected与DEMO数据被排除；历史成员限制会在服务端标记为估算口径。
- 阶段6云端已新增3个非唯一统计索引并部署新版 `api`：统计、排行榜、导出路由已注册；`api` 仍为Nodejs16.13、`index.main`、256MB、3秒、无环境变量。
- 阶段7（进行中）：F1 融合设计方向（A3 信息架构 + A1 竞技数据视觉 + A2 学生端体验）已完成三套候选方案对比与融合终版原型（`docs/ui-phase7/`）；阶段7-1 设计系统已落地（`app.wxss` 的 `jg-` 设计令牌与公共类 + `jg-page-head`/`jg-empty` 两个自包含组件，旧公共样式全部保留）；阶段7-2 三个工作台样板已完成（学生/教练/developer 均复用现有真实接口，逐区块加载与重试、空状态、下拉刷新、待办只跳转不写入、敏感操作保留二次确认，开发者页面统一显示开发者角色）。本轮未新增或修改任何后端接口，未部署云端，未改动其余 25 个页面。
- 阶段7-2 真机反馈修复（2026-10-13）：开发者工作台新增「查看教练工作台」入口（`navigateTo` 跳转，不授予任何额外角色，返回回到开发者工作台）；三个工作台改为 **stale-while-revalidate** —— 首次进入才显示骨架屏，返回工作台时保留已有内容并后台静默刷新（不再出现约 1 秒数据空白），支持下拉刷新保留内容、单区块失败保留上次数据并提示、展示数据更新时间、请求合并与竞态保护、身份/角色变化即失效缓存、退出登录清理缓存；新增 `scripts/check-js-syntax.js` 统一全仓库 JS 语法检查口径；未改后端、未部署云端、未创建任何领导账号。
- 阶段8（进行中）：新增家长角色（`parent`），家长工作台只读展示已授权关联学生的训练计划、已审核成绩、考勤、反馈、赛事与通知；亲子关联采用一次性凭证 + 学生确认 + 开发者核验三段授权，家长最多关联 10 名学生；新增 `parent_profiles`、`parent_links` 两个 ADMINONLY 集合与 4 个非唯一索引的设计（**尚未创建云端集合，待部署授权**）。凭证失败限流写在 `users` 上并使用原子自增。
- 阶段8第四轮：新增统一功能目录 `config/feature-catalog.js` 与四角色共用分类页 `pages/all-features/all-features`，student / coach / parent / developer 四个工作台均提供「全部功能」入口，按业务分类进入真实已注册页面；多角色账号按当前激活角色展示（`utils/active-role.js`，与 userId + 角色集合绑定，账号/角色变化与退出登录即失效）；目录只用于导航，不作权限依据，家长端目录不含任何写入入口；未新增或修改后端接口。
- 阶段8.5（微信运行前检查）：核查 profile-view 路由（已注册，后端 `admin.get_student_profile` 限 coach/developer 与训练组范围）与全仓库 33 个被引用路由，均已在 `app.json` 注册且页面文件齐全；家长端目录改为按只读能力分区定位（`/pages/parent/parent?section=...`），家长工作台新增 `scroll-into-view` 页内跳转与 `sec-*` 锚点，未新增页面或接口；新增限流并发阈值实证测试 `tests/phase8/rate-limit-race.test.js`，确认账号级与凭证级限流为“检查-再自增”的**软限制**（原子自增不丢计数，但阈值前 1 次的并发爆发会整体越阈）；本机微信开发者工具 CLI 因“服务端口”安全设置关闭而无法调用，官方编译 PENDING。未部署云端、未创建集合或索引、未改真实账号角色、未上传体验版。
- **F1-A（未开始，阻塞于官方编译）**：按要求先核验官方微信编译，仓库内无可信通过记录；实测 `cli.bat` 的 `islogin`/`open --port`/`y` 确认均返回 `IDE service port disabled`，根因是 IDE 安全设置 `enableServicePort=false` 且 IDE 正在运行。需项目所有者先在 IDE「设置 → 安全设置」开启服务端口（或重启 IDE 后由 CLI 拉起），官方编译通过后再执行 F1-A 视觉改造。同轮更正阶段8.5 熵计算：邀请码最终有效熵为 **50 位**（非 80 位）。
- **F1-A1（设计规范与现状审查，已完成）**：官方编译已由所有者手动确认成功，门禁解除。新增 `docs/ui-f1/F1-A_全站统一视觉规范.md`（颜色/字体/间距/圆角/按钮/数据卡/状态标签/空加载错误/WXSS 兼容约束/响应式/组件清单）与 `docs/ui-f1/F1-A1_现状审查与改造建议.md`（现状量化、P0–P2 问题清单、四角色首页布局建议、F1-A2 文件清单、技术风险）。核心发现：全站存在**两套并行色系**（遗留青绿 `#123C4D/#207788` vs `jg-` 品牌深蓝 `#103A6B/#17509E`），仅 8 个页面使用 `jg-`；`app.json` 导航栏 `#10263C` 与页面背景 `#F4F7FA` 未与品牌对齐；`role-select` 仍为遗留样式；开发者工作台区块标题层级混用；26 个 `jg-` 类未被引用（其中 25 个为死代码，`jg-todo-p3` 系动态拼接不可删）。**本轮未修改任何 WXML/WXSS/页面业务 JS**，属纯设计产出。
- **F1-A2（视觉规范落地，已完成）**：`app.json` 导航栏 `#10263C` → `#103A6B`、窗口背景 `#F4F7FA` → `#F2F5F9`（已核查 34 页均无页面级覆盖，改一处即全站统一）；`app.wxss` 落地十个批准色值、橙色文字由低对比 `#D95F0E`（3.75:1）改为 `#B54A07`（5.32:1）、**强调按钮由白字改深海军蓝字（2.94:1 → 5.55:1）**、数字补 `font-feature-settings` 兼容、去除 flex `gap`、新增骨架高度/触控/截断/三列瓦片工具类；`role-select` 由青绿遗留整体迁移到 `jg-`（页头+卡片+空状态）；学生工作台**保留原有 6 个入口**并改为两行三列（新增 `.jg-tiles-3`）；教练/家长/开发者工作台完成骨架工具化、触控目标提升与区块标题统一；全部功能目录保留配置与 section 深链接，仅调整 chip 触控与描述截断。**未修改任何 `pages/**/*.js`**；新增 `tests/f1/visual-system.test.js`（**16 项**，含 12 组对比度断言），全量 **344 项测试通过**（0 失败 0 TODO）。官方微信编译仍 PENDING（IDE 服务端口关闭，未擅自修改安全设置）。
- **F1-A2 补充（开发者专用学生端 / 家长端 DEMO 预览）**：新增 `demo/demo-guard.js`（统一访问守卫）+ `demo/student-demo.js`（虚构运动员 13 个演示模块）+ `demo/parent-demo.js`（2 名虚构学生、8 个演示模块、两种授权状态）+ 演示页 `pages/demo/demo`（工作台 / 全部功能目录 / 模块详情三视图，`role`+`module`+`view`+`student` 参数）；开发者工作台在既有「预览运动数据报告（DEMO）」旁新增「预览学生端（DEMO）」「预览家长端（DEMO）」两个入口，均受 `demoAvailable`（develop/trial）门控。演示页**不引入 `services/api`**、不读 CloudBase、不写 storage/database、不改真实角色，校验通过前不构建任何数据；家长端在演示中仍保持只读。
- **F1-A2 补充修复（真机验收发现的演示业务规则不一致）**：① 家长端**待审核关联原先仍展示学生详细数据**——现把授权判断收敛到数据构建层（新增与正式系统一致的 `PARENT_LINK_STATUS`/`isLinkActive`/`PROTECTED_MODULE_IDS`），非生效状态返回 `overview:null` + 六个受保护集合全空，受保护模块详情直达返回 `restricted:true` 且无数据行，切换学生不残留旧数据，切回已生效学生正常恢复；② 学生端**原先展示了教练草稿**——现新增 `visibleStudentPlans()`（仅 `published`），计划列表/概览/统计数量一致，演示数据中仍保留草稿以证明过滤生效。③ 固定 6 月数据不再称“本月”（改“演示周期”）、“签到中”改为“模拟签到状态”。**只读核查确认正式业务代码本身正确**（`assertActiveLink` 要求 `status=active`；`plan.list_student` 用 `statuses:[published]`、详情要求 published），因此**未修改任何云函数、权限或数据库**。`tests/f1/demo-preview.test.js` 增至 **27 项**，全量 **371 项测试通过**（0 失败 0 TODO）。官方微信编译仍 PENDING（IDE 服务端口关闭，未擅自修改安全设置）。

- **F1-A2 补充修复（BUG-03：DEMO 通知无法查看详情）**：学生工作台与全部功能两个入口的通知行此前没有 `bindtap`、演示数据也没有正文/时间/类型，点击无反应。现补齐通知与赛事数据（id/类型/发布时间/完整正文）、在演示页新增 `detail`+`id` 详情路由与 `openDetail`/`goBackToList`/`simulateMarkRead`；点行即可查看完整正文，返回走原生 `navigateBack`（保留列表状态），直接打开详情时退回演示工作台；“标记已读”只改本地。家长端赛事/通知属同类问题已一并最小修复。**只读核查确认正式 `pages/student-notices` 本就支持详情**（`notice.get_student_detail` + 标记已读，已有 phase5 测试），故未改正式页面。`tests/f1/demo-preview.test.js` 增至 **34 项**，全量 **378 项测试通过**（0 失败 0 TODO）。

- **F1-A2 补充修复（BUG-04：家长 DEMO 快捷定位无效）**：家长演示工作台的「成绩 / 考勤 / 赛事通知」三个 chip 此前只调 `setData({activeSection})` 改颜色，**没有任何滚动调用**（全页无 `pageScrollTo`/`scroll-into-view`），因此“定位”从未发生。现 `goSection` 在切换选中态后调用 `wx.pageScrollTo({ selector: '#sec-*' })` 做真实页面定位，并为旧基础库提供“测量元素偏移 + scrollTop”的兼容路径；连续点同一分区、快速切换分区、学生切换后都能正常定位；待审核学生不渲染快捷入口、也不允许触发定位，受保护分区仍在 `linkActive` 分支内。`tests/f1/demo-preview.test.js` 增至 **41 项**，全量 **385 项测试通过**（0 失败 0 TODO）。

- **F1-B1（学生核心业务页面视觉统一，已完成）**：将 F1-A1 规范应用于四个学生正式页面——训练计划（`student-plans`）、签到请假（`student-attendance`）、训练反馈（`student-feedback`）、成绩申报（`performance`）。四页均由遗留青绿类整体迁移到 `jg-` 设计语言（`jg-page` 根容器 + `jg-page-head` 页头 + `jg-card`/`jg-list`/`jg-row`/`jg-chip`/`jg-dtkpi`/`jg-empty` 等公共类与组件），出勤统计改用 `.jg-dstrip` 四列数据条，表单统一为 `.jg-field-row` 三段式并新增公共 `.jg-textarea`。**四个页面的业务 JS 一行未改**（仅改 WXML/WXSS/JSON + `app.wxss` 新增一个输入类），全部业务入口、表单控件与数据绑定均保留。新增 `tests/f1/student-pages-visual.test.js`（9 项），全量 **394 项测试通过**（0 失败 0 TODO）。官方微信编译仍 PENDING（IDE 服务端口关闭，未擅自修改安全设置）。

- **F1-B2（学生端剩余正式页面视觉统一，已完成）**：迁移 7 个页面——运动数据报告（`student-report`）、训练统计（`student-statistics`）、成绩排行榜（`performance-leaderboard`）、考勤排行榜（`attendance-statistics`）、赛事意向（`student-competitions`）、俱乐部通知（`student-notices`）、个人档案（`profile-edit`）。七页迁前 `jg-` 类均为 0，现全部使用 `jg-page`/`jg-page-head`/`jg-card`/`jg-list`/`jg-row`/`jg-chip`/`jg-btn`/`jg-note`/`jg-skeleton`/`jg-state-err`；8 项统计指标改用两行 `.jg-dstrip`；排行榜使用名次徐标 + “本人”高亮；运动报告的概览改为深蓝竞技数据卡，`.trend-chart` 仅重新统一了容器与文字层级（**Canvas 绘制逻辑未改**）。**跨角色共用的三页（报告/成绩榜/考勤榜）未写死“学生”角色标签**，避免把教练/开发者误标。顺带修复一处**存量缺陷**：`student-statistics` 模板使用了 `<trend-chart>` 但从未在 `json` 注册，导致 RPE 趋势图不会渲染，现已补齐。**未改任何页面业务 JS**；新增 `tests/f1/student-pages-b2.test.js`（9 项），全量 **403 项测试通过**（0 失败 0 TODO）。官方微信编译仍 PENDING（IDE 服务端口关闭，未擅自修改安全设置）。

## 明确未实现
- **V1.6.2 Stage C（一次性风险修复，已完成本地候选）**：通知与赛事区分“可见范围/完整管理范围”，Coach 只能管理完整授权训练组资源，全局和多组资源越权路径由服务端拒绝；邀请码核销在事务内重读并原子消费，跨家长并发只允许一个成功；Developer 角色授予/撤销、停用/启用使用 `system_config/bootstrap` 共享串行点，且有效 Developer 必须同时具备 active 角色绑定，两个 Developer 并发互撤或互停时仍至少保留一个有效 Developer。修复账号/训练组删除入口的运行时作用域问题，并将统计失败夹具改为固定日期。完整回归 655 项全部通过，官方 `preview` 编译通过，生成独立 Stage C API/客户端候选；生产 API、数据库、main 与 Git 历史未修改。


阶段6真实成绩榜、真实考勤出勤率、微信端XLSX打开、历史成员变化和100—300人规模性能仍待阶段T验证。AI训练系统未开发，正式小程序未发布。

## 本地检查

项目不依赖第三方 npm 包运行测试。安装 Node.js 后可执行：

```powershell
node scripts\validate-phase1.js
node scripts\wxml-lint.js
node scripts\check-js-syntax.js
node scripts\validate-phase2.js
node scripts\validate-phase3.js
node scripts\validate-phase4.js
node scripts\validate-phase5.js
node scripts\validate-phase6.js
node scripts\validate-phase7.js
node --test tests\phase1\*.test.js tests\phase2\*.test.js tests\phase3\*.test.js tests\phase4\*.test.js
node --test tests\phase5\*.test.js
node --test tests\phase6\*.test.js
node --test tests\phase7\*.test.js
node --test tests\phase8\*.test.js
node --test tests\f1\*.test.js
```

结构校验检查环境 ID、页面结构、云函数模块拆分、服务端身份入口和常见密钥泄露问题。单元测试使用完全虚构数据。

当前阶段1至阶段8 + F1 本地测试共 655 项，覆盖身份权限、成绩与报告、训练计划、GPS签到与请假、赛事意向、通知、训练反馈、统计分析、排行榜、XLSX导出、页面路由、家长域隔离、四角色功能目录、F1 设计系统与 DEMO 预览、V1.6.1 教练实名与账号治理，以及 V1.6.2 未注册登录零写入、三类首次实名注册事务、Developer 控制台实名隔离、全局资源管理范围、邀请码并发核销、最后一个 Developer 并发保护和有效绑定计数。结构校验：阶段1 1242 项、阶段2 125 项、阶段3 63 项、阶段4 69 项、阶段5 153 项、阶段6 73 项、阶段7 197 项，合计 1922 项。另有 `node scripts\wxml-lint.js` 全站模板结构检查与 `node scripts\check-js-syntax.js` 全仓库 JavaScript 语法检查（当前 177 个 .js 文件）。

## Windows 验证

1. 使用微信开发者工具导入本目录。
2. 确认项目使用真实 AppID 和云环境 `cloud1`。
3. 运行本地结构校验和阶段1测试，确认当前代码无回归。
4. 真实coach和student账号相关流程统一按 [阶段T综合联调清单](docs/阶段T_V1.6真实微信账号综合联调清单.md) 集中执行。
5. 云端模拟账号测试涉及业务数据写入，执行前必须完成影响评估并取得确认。

## 目录说明

```text
miniprogram/           小程序前端源码
cloudfunctions/api/    阶段1模块化业务云函数
cloudfunctions/health_check/ 云开发连接测试云函数
docs/                  需求基线、开发进度、部署与测试清单
tests/phase1/          权限、校验和会话路由单元测试
tests/phase2/          学生档案、身体指标和PB成绩测试
tests/phase3/          训练计划、权限、并发与页面路由测试
tests/phase4/          GPS考勤、请假审批、联动与页面测试
tests/phase5/          赛事意向、通知、反馈与真实XLSX测试
tests/phase6/          统计、排行榜、考勤口径与导出测试
scripts/               本地结构与安全检查脚本
project.config.json    微信小程序工程配置
```

## 关键文档

- [开发需求说明书 V1.6](docs/乔格体育_开发需求说明书_V1.6.md)
- [开发进度](docs/开发进度.md)
- [V1.6.1 教练实名注册与账号管理](docs/V1.6.1_教练实名注册与账号管理.md)
- [V1.6.5 蓝黑白高级感设计规范](docs/V1.6.5_蓝黑白高级感设计规范.md)
- [V1.6.5 靛紫设计规范](docs/V1.6.5_靛紫设计规范.md)
- [V1.6.5 前端设计系统与动效规范](docs/V1.6.5_前端设计系统与动效规范.md)
- [阶段T真实微信账号综合联调清单](docs/阶段T_V1.6真实微信账号综合联调清单.md)
- [阶段2-C可视化报告可行性评估](docs/阶段2C_自动可视化报告可行性评估.md)
- [阶段2-D教练成绩审核系统设计](docs/阶段2D_教练成绩审核系统设计.md)
- [阶段3训练计划与训练任务系统设计](docs/阶段3_训练计划系统设计.md)
- [阶段4 GPS考勤与请假系统设计](docs/阶段4_GPS考勤与请假系统设计.md)
- [阶段5赛事、通知与训练反馈系统设计](docs/阶段5_赛事通知反馈系统设计.md)
- [阶段6统计报表与排行榜系统设计](docs/阶段6_统计报表与排行榜系统设计.md)
- [阶段2-A档案与成绩基础设计](docs/阶段2A_学生档案与成绩基础设计.md)
- [阶段1云端部署与测试清单](docs/阶段1_云端部署与测试清单.md)
- [阶段1安全检查报告](docs/阶段1_安全检查报告.md)
- [阶段1登录与身份权限开发方案](docs/阶段1_登录与身份权限开发方案.md)
- [微信云开发环境配置清单](docs/微信云开发环境配置清单.md)

## 安全边界

不要把 AppSecret、云函数密钥、一次性初始化码、私钥或真实学生个人信息写入代码、日志或仓库。阶段1测试必须使用模拟数据，未经确认不得部署正式环境或修改云端正式数据。

## DEMO 同步守则

为防止开发者端演示视图与正式业务页面出现体验漂移，所有后续前端改动必须严格遵守以下硬性规则（由 `tests/f1/demo-parity.test.js` 自动兜底校验）：

1. **同一提交同步更新**：凡修改正式页面的布局、组件、展示字段、增删业务模块或交互路径，必须在**同一个 Git 提交**中同步更新 `miniprogram/demo/student-demo.js`、`miniprogram/demo/parent-demo.js`、`miniprogram/pages/demo/*` 以及 `miniprogram/config/feature-catalog.js`。
2. **复用真实能力与统一样式**：
   - 学生端演示中的「运动数据报告」必须直跳真实页面 `/pages/student-report/student-report?demo=1`，禁止维护简化版文本详情。
   - 家长端演示的 7 个只读分区（`sec-overview` → `sec-plans` → `sec-performance` → `sec-attendance` → `sec-feedback` → `sec-events` → `sec-account`）、共享组件（`<jg-flip-card>`、`<jg-stat-ring>`、`<jg-roll-num>`、`.jg-prog-bar`、`.jg-seg-bar`、`.jg-tbl`）及只读约束必须与 `pages/parent/parent` 保持严格一致。
   - 演示页与正式页共享 `jg-` 组件类和语义化内联 SVG 瓦片图标（`.jg-tile-ic.jg-ic-*`），禁止新增演示专用简化样式类或退回单字图标。
3. **虚构数据与零接口边界**：演示数据必须 100% 保持本地虚构，严禁引入 `services/api` 或读写任何正式数据库集合，且演示守卫与 `student-report` 自身的 `isDemoAllowed` 校验不得绕过。
4. **例外声明**：确实不涉及演示层的改动（例如纯云函数后端逻辑修复或文档调整），必须在 Git 提交说明中显式注明 `不涉及 demo`。
