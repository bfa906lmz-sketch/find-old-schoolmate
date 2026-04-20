# 云数据库 Schema / Collection 设计稿

## 当前 P0 范围（2026-04-04）

当前先以这 5 个集合为最小真链路：
- `users`
- `schools`
- `classGroups`
- `memberships`
- `joinRequests`

说明：
- 微信云开发集合通常在首次写入时自动形成，不必单独“建表”
- 但索引、字段约束、seed 数据、权限规则仍需按本文档继续补齐
- 本轮服务端化目标只覆盖学校创建、班级创建/激活、入班申请/审核

## 目标

这份文档用于把当前 mock 数据结构，整理成下一阶段可落地的微信云开发数据模型。

原则：
- 先服务主链路：学校创建、班级创建、入班申请
- 先把写操作服务端化，再逐步替换高频读取
- 字段命名尽量贴近当前 `miniprogram/types/*` 与 `mock/database.ts`
- 允许前端 DTO 与数据库字段存在轻微差异，但领域语义要一致

---

## 一、Collection 总表

| Collection | 用途 | 阶段 |
| --- | --- | --- |
| `users` | 用户档案、绑定状态、隐私配置、最近活跃 | P0 |
| `regions` | 地域树，只读基础数据 | P0 |
| `schools` | 学校词条与校验状态 | P0 |
| `classGroups` | 班级主体信息与激活状态 | P0 |
| `memberships` | 用户与班级关系、角色、认证状态 | P0 |
| `joinRequests` | 入班申请与审核轨迹 | P0 |
| `founderInvites` | 共同创始人邀请与接受状态，按用户ID精确邀请并由被邀请人本人确认 | P1 |
| `messageBoardPosts` | 班内留言与公告 | P1 |
| `contactRequests` | 本班 / 跨班联系申请 | P1 |
| `crossClassLeads` | 跨班可见的模糊线索卡片 | P1 |
| `notifications` | 站内通知 | P1 |
| `auditLogs` | 审计日志 / 治理留痕 | P1 |
| `officialFeedbacks` | 误建 / 重复反馈工单 | P1 |

说明：
- **P0**：先打通最小真链路必须落的集合。
- **P1**：主链路跑真后尽快补齐的治理与体验集合。

---

## 二、P0 Collection 设计

## 1. `users`

### 用途
- 存用户基础资料
- 绑定微信 openid
- 存隐私设置与档案完成状态
- 支撑身份判断

### 关键字段
```ts
{
  _id: string,
  openid: string,
  unionId?: string,
  realName: string,
  nickname: string,
  avatar: string,
  wechatBound: boolean,
  phoneBound: boolean,
  profileInitialized: boolean,
  intro: string,
  classIds: string[],
  status: 'active' | 'blocked',
  lastActiveAt: string,
  lastLoginAt: string,
  privacy: {
    showAvatar: boolean,
    showContact: boolean,
    crossClassScope: 'closed' | 'same_school' | 'same_region' | 'nearby_years' | 'all_verified',
    reviewerAvailable: boolean,
  },
  createdAt: string,
  updatedAt: string,
}
```

### 推荐索引
- `openid` 唯一索引
- `status, lastLoginAt`

---

## 2. `regions`

### 用途
- 存省 / 市 / 区县地域树
- 作为学校搜索与创建的地域锚点

### 关键字段
```ts
{
  _id: string,
  parentId?: string,
  level: 'province' | 'city' | 'district',
  name: string,
}
```

### 推荐索引
- `level, parentId`
- `name`

说明：
- 该集合基本只读，可通过脚本一次性初始化。

---

## 3. `schools`

### 用途
- 存学校词条
- 记录校验状态、别名、曾用名
- 支撑学校搜索与班级创建

### 关键字段
```ts
{
  _id: string,
  regionId: string,
  schoolName: string,
  schoolType: 'primary' | 'middle' | 'high' | 'other',
  aliases: string[],
  formerNames: string[],
  normalizedName: string,
  normalizedAliases: string[],
  remark: string,
  verifyStatus: 'verified' | 'pending_review',
  createdBy: string,
  createdAt: string,
  updatedAt: string,
}
```

### 推荐索引
- `regionId, normalizedName`
- `regionId, schoolType, verifyStatus`
- `createdBy, createdAt`

### 服务端职责
- 做重名 / 近似名检查
- 生成 `normalizedName`
- 决定 `verifyStatus`
- 记录创建审计日志

---

## 4. `classGroups`

### 用途
- 存班级主体信息
- 管理激活状态与班级展示名

### 关键字段
```ts
{
  _id: string,
  schoolId: string,
  regionId: string,
  anchorType: 'enrollment' | 'graduation',
  anchorYear: number,
  classNumber: number,
  displayName: string,
  status: 'pending_activation' | 'active',
  memoryHints: string[],
  verifiedMemberCount: number,
  founderIds: string[],
  reviewerIds: string[],
  createdBy: string,
  createdAt: string,
  updatedAt: string,
  activatedAt?: string,
  reviewSlaDays: number,
}
```

### 推荐索引
- `schoolId, anchorType, anchorYear, classNumber` 唯一索引
- `schoolId, status, createdAt`
- `createdBy, createdAt`

### 服务端职责
- 重复班级拦截
- 统一生成 `displayName`
- 激活时用事务同步更新成员关系 / 创始人状态 / 审计日志

---

## 5. `memberships`

### 用途
- 存用户与班级的归属关系
- 支撑角色判断、审核权限、班内访问权限

### 关键字段
```ts
{
  _id: string,
  userId: string,
  classId: string,
  role: 'member' | 'founder' | 'reviewer',
  verifiedStatus: 'verified' | 'pending_review',
  isActive: boolean,
  joinedAt: string,
  verifiedAt?: string,
  createdAt: string,
  updatedAt: string,
}
```

### 推荐索引
- `userId, classId` 唯一索引
- `classId, role, verifiedStatus`
- `userId, role`

---

## 6. `joinRequests`

### 用途
- 存入班申请
- 支撑双审核、驳回、提醒、状态流转

### 关键字段
```ts
{
  _id: string,
  classId: string,
  applicantId: string,
  relationDesc: string,
  materialsText: string,
  materialsImages: string[],
  status: 'pending' | 'approved' | 'rejected' | 'cooldown',
  approvalCount: number,
  reviewerIds: string[],
  reviewRecords: Array<{
    reviewerId: string,
    decision: 'approve' | 'reject',
    createdAt: string,
    note?: string,
  }>,
  auditTrail: string[],
  createdAt: string,
  updatedAt: string,
  closedAt?: string,
}
```

### 推荐索引
- `classId, status, createdAt`
- `applicantId, classId, status`
- `classId, applicantId, createdAt`

### 服务端职责
- 拦截重复待处理申请
- 校验申请人是否已是成员
- 校验审核人是否有效
- 双审核通过后创建 / 更新 membership
- 写通知与审计日志

---

## 三、P1 Collection 设计

## 7. `founderInvites`
```ts
{
  _id: string,
  classId: string,
  inviterId: string,
  inviteeUserId: string,
  inviteeLookupId?: string,
  inviteeName?: string,
  inviteeNote: string,
  status: 'pending' | 'accepted' | 'expired',
  acceptedBy?: string,
  createdAt: string,
  updatedAt: string,
}
```

说明：
- 邀请凭据以 `inviteeUserId` 为准，不再使用手机号或姓名作为邀请入口
- `inviteeLookupId` 用于保留发起邀请时输入的用户ID展示值
- `inviteeName` 仅作为系统识别到的附加信息，不参与邀请校验

推荐索引：
- `classId, status, createdAt`
- `inviteeUserId, status`

## 8. `messageBoardPosts`
```ts
{
  _id: string,
  classId: string,
  authorId: string,
  content: string,
  type: 'post' | 'announcement',
  status: 'visible' | 'hidden',
  replyCount: number,
  createdAt: string,
  updatedAt: string,
}
```

推荐索引：
- `classId, status, createdAt`
- `classId, type, createdAt`

## 9. `contactRequests`
```ts
{
  _id: string,
  fromUserId: string,
  toUserId: string,
  sourceClassId: string,
  relationDesc: string,
  requestType: 'same_class' | 'cross_class',
  status: 'pending' | 'approved' | 'rejected',
  cooldownUntil?: string,
  lastActionAt?: string,
  createdAt: string,
  updatedAt: string,
}
```

推荐索引：
- `fromUserId, toUserId, status`
- `toUserId, status, createdAt`
- `sourceClassId, requestType, createdAt`

## 10. `crossClassLeads`
```ts
{
  _id: string,
  targetUserId: string,
  schoolId: string,
  regionId: string,
  classHint: string,
  maskedName: string,
  acceptsCrossClass: boolean,
  tags: string[],
  updatedAt: string,
}
```

推荐索引：
- `schoolId, acceptsCrossClass`
- `targetUserId`
- `regionId, schoolId`

## 11. `notifications`
```ts
{
  _id: string,
  toUserId: string,
  title: string,
  content: string,
  category: 'activation' | 'review' | 'contact' | 'system',
  actionUrl?: string,
  read: boolean,
  createdAt: string,
}
```

推荐索引：
- `toUserId, read, createdAt`
- `toUserId, category, createdAt`

## 12. `auditLogs`
```ts
{
  _id: string,
  classId?: string,
  operatorId: string,
  operatorRole?: string,
  actionType: string,
  targetId: string,
  detail: string,
  snapshot?: Record<string, unknown>,
  createdAt: string,
}
```

推荐索引：
- `classId, createdAt`
- `operatorId, createdAt`
- `actionType, createdAt`

## 13. `officialFeedbacks`
```ts
{
  _id: string,
  feedbackType: 'school_duplicate' | 'class_duplicate' | 'wrong_school_name' | 'wrong_class_info' | 'misbuilt_entry',
  targetId: string,
  reporterId: string,
  content: string,
  status: 'pending' | 'processing' | 'resolved' | 'rejected',
  createdAt: string,
  updatedAt: string,
}
```

推荐索引：
- `targetId, feedbackType, status`
- `reporterId, createdAt`
- `status, createdAt`

---

## 四、Mock 数据到 Cloud Collection 的映射

| 当前 mock 实体 | Cloud Collection |
| --- | --- |
| `users` | `users` |
| `regions` | `regions` |
| `schools` | `schools` |
| `classGroups` | `classGroups` |
| `memberships` | `memberships` |
| `joinRequests` | `joinRequests` |
| `founderInvites` | `founderInvites` |
| `posts` | `messageBoardPosts` |
| `contactRequests` | `contactRequests` |
| `crossClassLeads` | `crossClassLeads` |
| `notifications` | `notifications` |
| `auditLogs` | `auditLogs` |
| `feedbacks` | `officialFeedbacks` |

---

## 五、优先落地顺序

## Sprint 1（必须先做）
- `users`
- `regions`
- `schools`
- `classGroups`
- `memberships`
- `joinRequests`

目标：
- 真学校创建
- 真班级创建
- 真入班申请提交

## Sprint 2
- `founderInvites`
- `notifications`
- `auditLogs`

目标：
- 双创始人激活
- 双审核通知
- 治理留痕

## Sprint 3
- `messageBoardPosts`
- `contactRequests`
- `crossClassLeads`
- `officialFeedbacks`

目标：
- 班内留言
- 联系申请
- 跨班找人
- 治理反馈

---

## 六、落地建议

1. 先用脚本初始化 `regions` 与基础测试数据。
2. `schools / classGroups / joinRequests` 先只做最小真写入。
3. 涉及状态流转的地方统一在云函数内写 `auditLogs`。
4. 前端 DTO 保持稳定，数据库内部字段允许逐步增强。
5. 所有唯一性约束，不依赖前端判断，必须由服务端最终兜底。

---

## 七、一句话版本

当前最合理的云数据库落地方式是：**先把 mock 的六个主链路实体变成真实集合，并把学校创建、班级创建、入班申请三条写链路先迁上云。**
