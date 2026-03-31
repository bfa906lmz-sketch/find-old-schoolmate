# 关键状态机

## 1. 班级激活状态机

### 状态

- `pending_activation`
- `active`

### 触发

1. 用户创建班级
   - 进入 `pending_activation`
   - 记录首位创始人
2. 邀请第二位创始人
   - 状态不变
   - 新增 `FounderInvite`
3. 第二位创始人确认
   - 转为 `active`
   - 允许开放正式入班审核

### 当前前端实现

- `classService.create()`
- `founderInviteService.create()`
- `founderInviteService.accept()`

### 后续服务端补充

- 校验第二创始人真实性
- 同步创建 `Membership`
- 保证激活动作幂等

## 2. 入班审核状态机

### 状态

- `pending`
- `approved`
- `rejected`
- `cooldown`

### 触发

1. 游客 / 申请者提交申请
   - 状态为 `pending`
2. 有效审核人审批
   - 记录审核日志
   - 满足双审核后转 `approved`
3. 被驳回
   - 转 `rejected`
4. 冷却策略触发
   - 转 `cooldown`

### 当前前端实现

- 单次 approve / reject 的 mock 流程
- 审核日志写入 `auditLogs`

### 后续服务端补充

- 统计两位有效审核人的独立通过票
- 冷却期结束自动恢复可申请
- 审核补位策略

## 3. 跨班申请状态机

### 状态

- `pending`
- `approved`
- `rejected`

### 前置条件

- 申请者必须已认证
- 目标用户必须开放对应接收范围
- 未触发频控 / 冷却 / 风控拦截

### 触发

1. 已认证成员搜索跨班线索
2. 选择目标线索并提交申请
3. 目标用户处理申请
   - `approved` 或 `rejected`

### 当前前端实现

- `crossClassService.search()`
- `contactService.submit()`
- 联系申请统一进入 `contactRequests`

### 后续服务端补充

- 每日限额
- 被拒后的冷却期
- 多次骚扰限制
- 风险用户拦截

## 4. 审核人有效性状态判定

### 当前文档规则

有效审核人必须同时满足：

- 当前身份为创始人或审核管理员
- 最近 30 天登录过
- 最近 14 天未关闭审核权限
- 未被系统标记失活

### 当前工程实现

- 已在文档、类型和页面结构体现
- 前端当前只真正接入了 `reviewerAvailable`

### 后续服务端补充

- 登录时间窗口
- 系统失活标记
- 自动触发补位机制
