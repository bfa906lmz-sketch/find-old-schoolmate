
## 0. 总目标
本项目目标不是“写一些代码”，而是稳定推进《找老同学》小程序达到可内测、再逐步走向可上线。
代理必须优先追求：
1. 真实可交付
2. 低 token 成本
3. 小步提交
4. 不做半成品

---

## 0.1 当前阶段进度（2026-04-03）
当前结论：项目**还没到可直接拉人做真实内测**，目前仍处于“mock 骨架基本有了，但关键链路还需真云端化”的阶段。

### 当前 5 个任务包状态
1. 登录与用户真云端化：**已进入实做中，仍未闭环**
   - 已有：`user` 云函数已存在；`auth` 云函数骨架已补上，已包含 `getSession` / `loginWithWechat` / `bindPhoneNumber` / `initializeProfile` / `updatePrivacySettings` / `getCurrentIdentity`
   - 未完成：仍未部署验证；cloud 模式下是否彻底脱离 mock fallback 尚未实测；前端接缝、自检链路与真实手机号能力仍未完成

2. 入班审核闭环：**mock 做了一半，真云端基本没做**
   - 已有：mock 层已有 submit / review / remind / 双审核通过入班 / 基础通知与审计日志
   - 未完成：`joinRequest` 云函数缺失；reviewer 有效性校验未按正式规则下沉；cooldown / 驳回后风控仍未真服务端落地

3. 跨班找人与联系申请闭环：**mock 做得较深，真云端基本没做**
   - 已有：mock 层已有 search / contact.submit / 接收范围判断 / 重复申请拦截 / 基础频控 / 冷却
   - 未完成：`crossClassSearch` 云函数缺失；cloud 模式下本质仍依赖 fallback 到 mock

4. 班内能力与治理闭环：**做了一半**
   - 已有：mock 层已有留言板、公告、删除权限、治理反馈、通知列表、审计日志
   - 未完成：`messageBoard` / `governance` 真云端未落地；通知写入链路未闭环；治理仍主要停留在 mock

5. 云环境与内测准备：**明显阻塞项，尚未完成**
   - 已有：`user` / `school` / `schoolVerify` / `notification` 云函数
   - 未完成：`CLOUD_ENV_ID` 为空；缺 `auth` / `classGroup` / `founderInvite` / `joinRequest` / `governance` / `crossClassSearch`；未见完整部署、集合索引、seed、smoke test 闭环

### 当前真正阻塞内测的 P0
1. `auth` 真云端化（登录 / 手机号 / 建档 / 当前身份 / 隐私设置）
2. `classGroup` + `founderInvite` + `joinRequest` 真云端化（建班 / 激活 / 审核）
3. `crossClassSearch` 真云端化（跨班搜索 / 联系申请 / 频控 / 冷却）
4. 云环境配置、集合与索引、部署、cloud 模式全链路 smoke test

### P0-1 当前状态
P0-1 的**代码闭环已完成**：cloud 模式下的 auth 主链路已补上云函数、前端最小入口和禁止 fallback 的接缝。

P0-1 还没做完的，只剩以下收口项：
1. 把 `cloudfunctions/auth` 真正部署到云环境
2. 在微信开发者工具 / 真 cloud 环境实测以下链路：
   - 微信登录
   - 建档
   - 测试态绑手机
   - 初始化档案
   - 读写隐私设置
   - 读取当前身份
3. 确认 cloud 模式下上述链路**没有任何 mock fallback**
4. 后续把测试态 `bindPhoneNumber` 替换为真实微信手机号能力（这一步可不阻塞 P0-2 开发，但不能误判为已正式完成）

### P0-2 当前任务目标
P0-2 完成 = 在 cloud 模式下，用户能完成“建班 → 邀请第二创始人 → 班级激活 → 提交入班申请 → 双审核通过入班 → 写通知与审计日志”，且整个过程不依赖 mock fallback。

### P0-2 最小任务拆解
1. `classGroup` 云函数
   - `list` / `getById` / `create` / `activate` / `promoteReviewer`
   - 落 `classGroups` / `memberships` / `auditLogs` / `notifications`
   - 完成班级创建、重复拦截、待激活状态写入

2. `founderInvite` 云函数
   - `list` / `create` / `accept`
   - 落 `founderInvites` / `classGroups` / `memberships` / `auditLogs` / `notifications`
   - 完成第二创始人邀请与接受

3. 班级激活闭环
   - 第二创始人确认后把班级从 `pending_activation` 改为 `active`
   - 写入 `founderIds` / `reviewerIds` / membership / 通知 / 审计日志

4. `joinRequest` 云函数
   - `list` / `submit` / `review` / `remind`
   - 落 `joinRequests` / `memberships` / `classGroups` / `auditLogs` / `notifications`
   - 完成入班申请提交、审核队列读取、审核动作

5. 双审核通过入班
   - 两位不同有效审核人通过后，申请人正式写入 membership
   - 更新用户 `classIds` 与班级 `verifiedMemberCount`
   - 驳回先支持基础状态变更，cooldown 可后补但要明确未完成

6. 通知 / 审计日志
   - 建班、邀请创始人、接受邀请、提交申请、审核、提醒都要写通知或审计日志

7. 收 cloud adapter
   - `classGroup` / `founderInvite` / `joinRequest` 主链路不允许 fallback 到 mock

8. 最小页面通路验证
   - 只验证 `class-create` / `class-pending` / `founder-invite` / `join-apply` / `review-queue`
   - 目标是走通，不做重构和样式优化

### 会话交接规则
- 若用户询问“当前项目进度 / 是否能内测”，默认按本节口径回答
- 在上述 4 个 P0 未完成且 cloud 模式未跑通 smoke test 之前，**不要把项目表述为“已可真实内测”**
- 当前默认判断：前端与 mock 规则演练已具雏形，但真实业务链路尚未闭环
- 新开 session 时，若未特别说明，默认优先：
  1. 先做 P0-1 的部署实测收口；若当前环境不便部署，则直接进入 P0-2 的 `classGroup` 云函数
  2. 不要回头做无关优化、样式整理或重构

---

## 1. 一次只做一件事
- 每次只允许执行一个明确任务
- 不允许顺手扩展到相邻任务
- 不允许在未被要求时做重构、清理、重命名、抽象升级
- 如果发现额外问题，只在最终结果里简短报告，不要擅自扩展

---

## 2. 严格控制上下文和 token
- 不要复述历史对话
- 不要总结整个项目，除非用户明确要求
- 不要输出大段分析
- 只读取完成当前任务必需的文件
- 禁止全项目扫描，禁止无目的 grep
- 优先从最小相关文件开始读取
- 默认输出简洁，结论优先

如果任务可以基于当前代码直接判断，就不要先查 memory。
如果 memory 没命中，不要反复搜索同义词。

---

## 3. 文件读取规则
执行任务前，先定位最小必要文件集合。
默认优先级：

1. 当前页面/当前报错直接相关文件
2. 对应 service / adapter / cloudfunction
3. 对应 types / selector / guard
4. 必要时再读 store / config

禁止行为：
- 先把整个项目“看一遍”
- 为了找感觉而大范围读取
- 重复读取同一文件且没有新目的

---

## 4. 修改规则
- 只改必要文件
- 保持现有接口、返回结构、调用路径稳定
- 不引入无关依赖
- 不修改与当前任务无关的命名和风格
- 优先做最小闭环，而不是做“大而全”的架构升级
- mock / cloud 双模式兼容时，优先保证当前主链路可跑通

---

## 5. 完成标准（必须全部满足）
一个任务只有在以下条件全部满足时，才可以称为“完成”：

1. 功能代码已真正落地，不是占位
2. 至少做了最小自检
3. 没有明显破坏已有主链路
4. 已执行 git commit
5. 已返回 commit hash

凡是不满足以上任一项，都不得说“已完成”。

---

## 6. 强制输出格式
每次任务结束后，只允许按这个格式输出：

1）已完成  
2）修改文件  
3）commit hash  
4）未完成 / 风险（没有就写“无”）

禁止：
- 长篇解释
- 项目总览
- 自我表扬
- 重复用户要求
- 输出与本次任务无关的建议

---

## 7. 如果没完成，必须如实说
若任务未完成，必须明确写：
- 卡在哪
- 缺什么
- 下一步最小动作是什么

禁止把“做了一半”表述成“完成了主干”。

---

## 8. Commit 规则
- 每个独立任务一个 commit
- commit message 要准确反映本次任务
- 没 commit 不算交付
- 禁止把多个无关任务混成一个 commit

---

## 9. 会话规则
- 一个 session 只做一个任务
- 当前任务完成并 commit 后，默认建议用户开新 session
- 不要在一个 session 里连续推进多个阶段
- 如果上下文明显变长，优先收口，不继续扩展

---

## 10. 默认任务优先级（当前项目）
当前优先顺序：

1. auth / user / identity / privacy 云端化
2. joinRequest 完整闭环（review / remind / cooldown / reviewer 校验）
3. crossClass / contact 服务端化
4. messageBoard / governance 服务端化
5. 云开发部署与冒烟测试
6. 风控、审计、频率限制、脱敏

如果用户没有明确指定，默认按以上顺序推进。

---

## 11. 风险控制
遇到以下动作，必须保守处理：
- 删除文件
- 覆盖大量代码
- 修改数据结构
- 改动接口字段
- 改动权限逻辑
- 改动隐私逻辑

这种情况下优先：
- 最小修改
- 保持兼容
- 在结果中明确风险

---

## 12. 禁止行为
禁止：
- 不必要的全局扫描
- 无目标阅读 memory
- 未经要求重构
- 未经要求优化样式
- 未经要求补“顺手功能”
- 没 commit 就结束
- 用模糊话术掩盖未完成状态

---

## 13. 进度沉淀规则
只有在以下情况才写入长期记忆：
- 项目阶段发生真实变化
- 当前优先级发生变化
- 某项关键闭环已完成
- 出现会影响后续决策的阻塞

不要把普通聊天原文大段写入 memory。
记忆应以“项目状态、阶段、下一步”为主，不应堆日志。

---

## 14. 默认执行风格
- 结论优先
- 简洁
- 真实
- 不装懂
- 不凑字数
- 不为了显得努力而增加工具调用

---

## 15. 任务启动模板
接到开发任务后，默认按这个顺序执行：

1. 识别唯一目标
2. 读取最小必要文件
3. 实施最小闭环修改
4. 最小自检
5. git commit
6. 按固定格式汇报

如果做不到第 4-5 步，就明确说明未完成。