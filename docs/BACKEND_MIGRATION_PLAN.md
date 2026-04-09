# 下一阶段计划：接云开发 / 真后端替换

## 当前执行顺序（2026-04-04 更新）

### Phase 1｜把真后端骨架跑起来
- Step 1.1｜接通云开发环境
- Step 1.2｜建立最小云数据库集合
- Step 1.3｜准备最小初始化数据

### Phase 2｜把核心写链路从 mock 变成真的
- Step 2.1｜学校创建服务端化
- Step 2.2｜班级创建服务端化
- Step 2.3｜班级激活服务端化
- Step 2.4｜入班申请服务端化
- Step 2.5｜入班审核服务端化

### 当前落地状态
- 已有 `auth / user / school / classGroup / founderInvite / joinRequest` 云函数骨架
- 本轮已优先打通：`school.create`、`classGroup.create`、`classGroup.activate`、`joinRequest.submit`、`joinRequest.review`
- 第二创始人邀请链路已从“按名字 + 模拟确认”升级为“按测试手机号绑定真实用户 + 只有被邀请人本人确认”
- 第二创始人确认后，班级激活已验证通过；审核权限（`canReview`）也已验证恢复正常
- 备案相关任务后置：手机号绑定、图片上传、正式对外发布准备
- 当前默认数据源应保持 `mock`，待云函数部署完成后再切换 `cloud`
- `CLOUD_ENV_ID` 已配置后，仍需在微信开发者工具中完成云函数上传部署

### 当前阶段结论（2026-04-09 更新）
P0-2 主链路已经跑通，且后续三段也已有明显进展：
1. 创建学校
2. 创建班级
3. 第二创始人邀请
4. 班级激活
5. 入班申请提交
6. 双审核通过入班
7. 审核权限恢复
8. `notification.list / markRead` 已接云函数
9. `messageBoard.list / create / remove` 已接云函数
10. `crossClassSearch.search / listReachable / submitContactRequest / listContacts` 已接云函数并带基础频控
11. `governance.listAuditLogs` 已接云函数

当前项目已不再停留在“接下来做通知/留言板/跨班”的阶段。
真正还没收口的，是 **治理写链路、部分读链路的 mock fallback 清理、以及新一轮 cloud 冒烟回归**。

### 今天开发任务顺序（2026-04-09，按顺序）
1. **先补文档与当前状态对齐**
   - 更新 `docs/BACKEND_MIGRATION_PLAN.md`、`docs/SMOKE_TEST.md`
   - 明确哪些链路已云端化，哪些仍停留在 mock / fallback
2. **补 `governance.submitFeedback` 真云端化**
   - 当前治理反馈页仍走 mock，优先补云函数写入 `officialFeedbacks` / `auditLogs` / `notifications`
   - 这是目前最明显的功能断点
3. **清理高优先 fallback**
   - 重点检查 `notification`、`messageBoard`、`crossClassSearch` 是否还有关键页面在 cloud 模式下静默回退 mock
   - 能直接报错的地方不要继续伪装成功
4. **做一次 cloud 冒烟回归**
   - 最少覆盖：通知已读、留言发布/删除、跨班搜索、联系申请、治理反馈、审计日志读取
5. **最后再决定是否继续补班内成员/当前用户等读链路**
   - 若 cloud 模式下仍有明显页面依赖 mock，再按页面访问频率排下一轮

### 云函数部署清单（短版）
1. 在微信开发者工具中右键分别上传并部署：
   - `cloudfunctions/auth`
   - `cloudfunctions/user`
   - `cloudfunctions/school`
   - `cloudfunctions/classGroup`
   - `cloudfunctions/founderInvite`
   - `cloudfunctions/joinRequest`
2. 部署后确认云端已可见同名函数，不再是空列表
3. 先验证 P0 集合会自动产生或可正常写入：
   - `users`
   - `schools`
   - `classGroups`
   - `memberships`
   - `joinRequests`
4. 最后再把运行模式切到 `cloud` 做第一轮联调

## 结论

当前最优路线不是立刻重做一套独立后端，
而是：

1. **先把现有 `cloudAdapter` 接通，做成可运行的云开发版**
2. **把接口、返回结构、权限校验、审计日志固化为“后端真规则”**
3. **等云开发版稳定后，再决定是否平移到独立后端 / BFF**

原因很简单：
- 现在前端 service 分层已经做好了，`mock -> cloud` 切换点清晰
- 现有 `cloudfunctions/*` 已经有占位，但还没接真实数据库和规则
- 如果现在直接重做真后端，会把“业务规则确认”和“基础设施迁移”两件事绑在一起，风险高、回报低

一句话：**先把规则跑真，再谈部署形态。**

---

## 一、当前状态

### 已具备
- 页面不直连数据，统一走 `services/*`
- `ServiceAdapter` 边界已抽象好
- `mockAdapter` 已覆盖主要业务流程
- `cloudAdapter` 已接入占位 `wx.cloud.callFunction`
- 已有云函数目录：
  - `schoolVerify`
  - `classGroup`
  - `joinRequest`
  - `crossClassSearch`

### 当前问题
- 绝大多数读写仍回退到 mock 内存数据
- 云函数只返回 placeholder，没有真实持久化
- 权限规则主要还在 mock 里，不在服务端
- 通知、审计、反馈、联系申请等还没有真实服务端落库
- `CLOUD_ENV_ID` 还未配置

### 当前架构判断
现在其实不是“没有后端”，而是**后端边界已经设计出来了，但规则还没真正搬到服务端执行**。

---

## 二、目标架构

## 目标 1：近期可上线版（推荐先做）

### 前端
- 页面 -> `service`
- `service` -> `cloudAdapter`
- `cloudAdapter` -> `wx.cloud.callFunction`

### 服务端
- 云函数负责：
  - 鉴权（基于 openid / unionid）
  - 权限判断
  - 数据读写
  - 幂等 / 去重
  - 审计日志
  - 通知写入

### 数据层
- 云数据库集合：
  - `users`
  - `regions`
  - `schools`
  - `classGroups`
  - `memberships`
  - `joinRequests`
  - `founderInvites`
  - `messageBoardPosts`
  - `contactRequests`
  - `crossClassLeads`
  - `notifications`
  - `auditLogs`
  - `officialFeedbacks`

---

## 目标 2：未来可平移版（预留）

如果后面出现这些需求，再考虑独立真后端：
- 不止微信小程序一个端
- 需要后台管理台 / 官方治理台
- 需要复杂任务队列、异步审核、内容风控
- 需要更细粒度监控、告警、审计
- 需要跨端登录体系、短信、邮件、Webhook

届时迁移方式应当是：
- 保留前端 `service` 调用方式不变
- 把 `cloudAdapter` 的 transport 层抽成：
  - `cloud transport`
  - `http transport`
- 业务 DTO / `ApiResult` 结构尽量不改

这样迁移成本最低。

---

## 三、推荐路线：四步走

## Phase A：把云环境真正跑起来

### 目标
让“Cloud 模式”不再只是占位，而是能真写、真读。

### 必做项
1. 配置微信云开发环境
   - 创建云环境
   - 填入 `CLOUD_ENV_ID`
   - 小程序初始化 `wx.cloud.init`
2. 部署现有 4 个云函数
3. 建立最小集合结构
   - `users`
   - `schools`
   - `classGroups`
   - `memberships`
   - `joinRequests`
4. 准备一份 seed 脚本或初始化数据方案

### 完成标准
- 切到 `dataSource = cloud` 后，学校创建、班级创建、入班申请至少能真实落库
- 不再依赖 mock 才能看到数据变化

---

## Phase B：先替换“写操作”，再替换“读操作”

这是最稳的切法。

### 为什么先写后读
- 写操作最需要服务端兜底规则
- 读操作可以短期继续 mock / fallback，不影响页面骨架
- 先把风险最高的地方收住，收益最大

### 写操作优先级

#### P0：必须先服务端化
1. `school.create`
2. `classGroup.create`
3. `classGroup.activate`
4. `joinRequest.submit`
5. `joinRequest.review`
6. `contact.submit`
7. `auth.updatePrivacySettings`
8. `governance.submitFeedback`
9. `messageBoard.create`
10. `messageBoard.remove`

#### P1：随后服务端化
1. `founderInvite.create`
2. `founderInvite.accept`
3. `joinRequest.remind`

### 读操作优先级

#### P0：高频读
1. `school.search`
2. `classGroup.listBySchool`
3. `classGroup.getById`
4. `joinRequest.listByClass`
5. `user.listClassMembers`
6. `messageBoard.list`
7. `notification.list`

#### P1：中频读
1. `crossClass.search`
2. `crossClass.listReachable`
3. `governance.listAuditLogs`
4. `user.getCurrentUser`
5. `auth.getCurrentIdentity`

---

## Phase C：把规则从 mock 正式搬到服务端

这一步是核心，不是简单 CRUD。

### 必须上服务端的规则

#### 1. 身份与权限
- 当前用户是否真的属于该班级
- 当前 acting role 是否与 membership / 审核资格一致
- 游客不能进入班内能力
- 非认证成员不能用跨班找人

#### 2. 班级激活
- 至少两位创始人确认
- 激活动作要事务化
- 激活后同步补成员关系 / 审计记录 / 通知

#### 3. 入班审核
- 审核人是否有效
- 同一审核人不能重复处理同一申请
- 双审核通过才入班
- 驳回后状态收束一致

#### 4. 联系申请 / 跨班找人
- 不能给自己发申请
- 待处理申请不能重复提交
- 目标用户是否开放接收范围
- 按学校 / 身份 / 范围做过滤
- 预留频控、冷却、防骚扰计数器

#### 5. 留言板 / 公告
- 只有成员能发普通留言
- 只有创始人 / 审核人能发公告
- 删除动作必须留审计日志

#### 6. 治理反馈
- 用户只能提单，不能直接删改学校 / 班级
- 反馈要有官方处理状态
- 必须写通知和审计日志

---

## Phase D：为“真后端迁移”预埋抽象层

这一步不用马上做很大，但现在就该留口。

### 建议新增两层

#### 1. transport 层
例如：
- `callCloud(name, data)`
- `callHttp(path, data)`

让 adapter 不直接持有具体调用细节。

#### 2. server contract 层
统一约束：
- 请求 DTO
- `ApiResult<T>`
- 错误码
- 分页 / 列表结构

### 建议统一错误码
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`
- `BAD_REQUEST`
- `CONFLICT`
- `RATE_LIMITED`
- `INTERNAL_ERROR`

这样后续从云函数平移到 Node / Nest / Go 都不会太痛。

---

## 四、云函数拆分建议

当前 4 个函数能跑 demo，但如果继续堆逻辑，会很快变脏。

### 推荐拆分

#### 方案 A：按领域拆（推荐）
- `auth`
- `school`
- `classGroup`
- `founderInvite`
- `joinRequest`
- `messageBoard`
- `crossClass`
- `contact`
- `notification`
- `governance`

优点：
- 和前端 service 一一对应
- 迁移到真后端时边界清晰

#### 方案 B：维持 4 个大函数
不推荐长期使用。

原因：
- action 很快膨胀
- 权限、审计、事务逻辑难维护
- 后面改真后端时不好拆

**建议现在就按领域拆。**

---

## 五、数据库设计建议

## 1. 主集合
按 `DATA_MODEL.md` 直接落集合。

## 2. 需要新增的服务端字段

### users
- `_openid`
- `status`（active / blocked）
- `lastLoginAt`

### memberships
- `isActive`
- `verifiedAt`

### joinRequests
- `reviewRecords`（替代只靠 reviewerIds / approvalCount）
- `closedAt`

### contactRequests
- `lastActionAt`
- `cooldownUntil`

### notifications
- `toUserId`
- `actionUrl`

### auditLogs
- `operatorRole`
- `snapshot`

## 3. 索引建议

### 必建索引
- `schools(regionId, schoolName)`
- `classGroups(schoolId, anchorType, anchorYear, classNumber)`
- `memberships(userId, classId)`
- `joinRequests(classId, status, createdAt)`
- `contactRequests(fromUserId, toUserId, status)`
- `notifications(toUserId, read, createdAt)`

---

## 六、具体实施顺序

## Sprint 1：把最小真链路打通

### 范围
- `school.create`
- `classGroup.create`
- `joinRequest.submit`
- 基础集合初始化
- 前端云环境初始化

### 结果
可以完成：
- 搜学校 -> 建学校词条 -> 建班 -> 提交入班申请

---

## Sprint 2：把班级激活和审核链路服务端化

### 范围
- `classGroup.activate`
- `founderInvite.create / accept`
- `joinRequest.listByClass`
- `joinRequest.review`
- `joinRequest.remind`
- `notification.list`

### 结果
可以完成：
- 双创始人激活
- 双审核通过入班
- 站内通知可读

---

## Sprint 3：把班内能力和跨班能力服务端化

### 范围
- `user.listClassMembers`
- `messageBoard.list / create / remove`
- `crossClass.search`
- `crossClass.listReachable`
- `contact.submit`
- `auth.updatePrivacySettings`

### 结果
可以完成：
- 班内成员、留言板、跨班找人、联系申请 全链路真实运行

---

## Sprint 4：治理与运维能力补齐

### 范围
- `governance.submitFeedback`
- `governance.listAuditLogs`
- 频控 / 冷却
- 审计日志完善
- seed / 迁移脚本
- smoke test 回归

### 结果
MVP 可以从“能演示”升级到“能小范围试运行”。

---

## 七、是否直接上真后端？

## 现在不建议直接上，除非满足以下任一条件
- 你已经确定会做 Web 管理后台
- 你已经确定要支持微信外渠道
- 你明确需要复杂异步任务、风控、治理工单系统
- 你对云开发的运维边界不接受

否则，当前阶段直接上独立后端，属于**过早基础设施投资**。

---

## 八、下一步最值得立刻做的事

### P0
1. 配置 `CLOUD_ENV_ID`
2. 初始化云开发
3. 建最小集合和索引
4. 把 `school.create / classGroup.create / joinRequest.submit` 改成真实云写入
5. 去掉这些接口的 mock fallback 写入

### P1
1. 新增 `auth` / `contact` / `notification` / `governance` 云函数
2. 把写操作的审计日志全部统一化
3. 给通知补 `toUserId` 维度

### P2
1. 抽 transport 层
2. 规范错误码
3. 准备未来 HTTP / 独立后端迁移接口

---

## 九、我建议的执行策略

如果下一轮就开始动手，最稳妥的顺序是：

1. **先出一版云数据库 schema + 集合清单**
2. **再实现 3 个最小真写接口：学校、班级、入班申请**
3. **然后补身份、激活、审核事务**
4. **最后再替换跨班联系、通知、治理反馈**

这样做的好处：
- 先把主链路跑真
- 不会一上来就陷入全量后端重写
- 每一步都能验收
- 随时可停，风险可控

---

## 十、一句话版本

**下一阶段不是“重写后端”，而是“把已经设计好的 service / adapter 边界接上真云规则”，先做成可上线的云开发版，再保留平移到独立后端的能力。**
