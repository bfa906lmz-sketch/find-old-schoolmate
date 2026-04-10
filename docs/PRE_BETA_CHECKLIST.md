# 正式内测前 Checklist

> 目标：在不继续扩功能的前提下，把《找找老同学》当前 cloud 版本收口到“可小范围正式内测”的状态。

## A. 代码收口

- [ ] 部署 `cloudfunctions/governance`
- [ ] 确认前端 `governance.submitFeedback` 已走云函数，不再回退 mock
- [ ] 确认 `notification.list` 在 cloud 不可用时直接报错，不再静默回退 mock
- [ ] 提交当前改动并记录 commit hash

### 本轮涉及文件
- `cloudfunctions/governance/index.js`
- `miniprogram/services/adapters/cloud.ts`
- `docs/BACKEND_MIGRATION_PLAN.md`
- `docs/SMOKE_TEST.md`
- `docs/PRE_BETA_CHECKLIST.md`

## B. Cloud 人工冒烟回归

### B1. 通知
- [ ] 打开通知列表，确认 cloud 模式可正常读取
- [ ] 执行通知已读，确认状态真实更新
- [ ] 确认失败时有明确报错，不是假成功

### B2. 留言板
- [ ] 进入班内留言板，确认列表真实读取
- [ ] 发布普通留言，确认真实落库
- [ ] 删除留言，确认权限与删除结果正常

### B3. 跨班找人 / 联系申请
- [ ] 执行跨班搜索，确认结果来自 cloud
- [ ] 打开“可联系旧识”，确认列表正常
- [ ] 提交联系申请，确认真实落库
- [ ] 验证不能重复提交、不能给自己发申请

### B4. 治理反馈 / 审计日志
- [ ] 提交学校或班级治理反馈
- [ ] 确认 `officialFeedbacks` 有真实写入
- [ ] 确认 `auditLogs` 有对应留痕
- [ ] 确认通知有对应写入
- [ ] 打开审计日志页，确认可正常读取

## C. 去 mock 化确认

- [ ] 核查通知主链路不依赖 mock fallback
- [ ] 核查留言板主链路不依赖 mock fallback
- [ ] 核查跨班搜索 / 联系申请主链路不依赖 mock fallback
- [ ] 核查治理反馈主链路不依赖 mock fallback
- [ ] 继续确认高频读链路里是否仍有 cloud 下回退 mock 的页面

### 当前优先关注的读链路
- [ ] `user.getCurrentUser`
- [ ] `user.listClassMembers`
- [ ] `auth.getCurrentIdentity`

## D. 文档与测试记录

- [ ] 在 `docs/SMOKE_TEST.md` 中补齐本轮通过项 / 失败项 / 复现条件
- [ ] 在 `docs/BACKEND_MIGRATION_PLAN.md` 中同步真实阶段判断
- [ ] 记录哪些链路“已真云端化”，哪些链路“仍有 fallback 风险”

## E. 正式内测前必须明确说明的限制

- [ ] 手机号绑定当前仍为测试态，不按正式能力对外承诺
- [ ] 图片上传能力仍未纳入本轮验收
- [ ] 治理反馈通知当前实现仍偏临时，需注意是否过宽广播
- [ ] 当前结论只能在 cloud 冒烟通过后，才能升级为“可正式内测准备”

## F. 通过标准

只有以下条件同时满足，才可对外使用“进入正式内测准备”口径：

- [ ] 本轮改动已完成自检并提交
- [ ] 通知 / 留言板 / 跨班 / 联系申请 / 治理反馈 / 审计日志冒烟通过
- [ ] 对应主链路不再依赖 mock fallback
- [ ] 文档已同步到最新状态
- [ ] 已明确记录当前剩余限制项
