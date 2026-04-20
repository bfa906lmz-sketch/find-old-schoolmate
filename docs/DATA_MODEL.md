# 数据模型

## 1. 核心对象

### User

- `id`
- `realName`
- `nickname`
- `avatar`
- `phoneBound`
- `intro`
- `lastActiveAt`
- `classIds`
- `privacy`

### PrivacySettings

- `showAvatar`
- `showContact`
- `crossClassScope`
- `reviewerAvailable`

说明：

- `showContact = true` 不等于直接公开手机号，只表示允许进入可联系范围或允许被申请联系
- `reviewerAvailable = false` 表示最近 14 天关闭审核职责，不计入有效审核人

### RegionNode

- `id`
- `parentId`
- `level`
- `name`

### SchoolTerm

- `id`
- `regionId`
- `schoolName`
- `schoolType`
- `aliases`
- `formerNames`
- `remark`
- `verifyStatus`
- `createdBy`
- `createdAt`

### ClassGroup

- `id`
- `schoolId`
- `regionId`
- `anchorType`
- `anchorYear`
- `classNumber`
- `displayName`
- `status`
- `memoryHints`
- `verifiedMemberCount`
- `founderIds`
- `reviewerIds`
- `createdBy`
- `createdAt`
- `reviewSlaDays`

说明：

- 班级标题由系统根据 `anchorType + anchorYear + classNumber` 生成
- `status` 当前只区分 `pending_activation` 和 `active`
- 只有 `active` 班级下的 `verified membership` 才算正式班级成员身份

### Membership

- `id`
- `userId`
- `classId`
- `role`
- `verifiedStatus`
- `joinedAt`

### JoinRequest

- `id`
- `classId`
- `applicantId`
- `relationDesc`
- `materialsText`
- `materialsImages`
- `status`
- `createdAt`
- `auditTrail`

### FounderInvite

- `id`
- `classId`
- `inviterId`
- `inviteeUserId`
- `inviteeLookupId`
- `inviteeName`
- `acceptedBy`
- `inviteeNote`
- `status`
- `createdAt`

说明：
- 创始人邀请以 `inviteeUserId` 为唯一目标标识
- `inviteeLookupId` 用于前端展示邀请时使用的用户ID
- `inviteeName` 仅作系统识别补充，不再作为用户输入或主校验字段

### MessageBoardPost

- `id`
- `classId`
- `authorId`
- `content`
- `type`
- `status`
- `createdAt`
- `replyCount`

### ContactRequest

- `id`
- `fromUserId`
- `toUserId`
- `sourceClassId`
- `relationDesc`
- `requestType`
- `status`
- `createdAt`

### CrossClassLead

- `id`
- `targetUserId`
- `schoolId`
- `regionId`
- `classHint`
- `maskedName`
- `acceptsCrossClass`
- `tags`

### NotificationItem

- `id`
- `title`
- `content`
- `category`
- `createdAt`
- `read`

### AuditLog

- `id`
- `classId`
- `operatorId`
- `actionType`
- `targetId`
- `detail`
- `createdAt`

### OfficialFeedback

- `id`
- `feedbackType`
- `targetId`
- `reporterId`
- `content`
- `status`
- `createdAt`

## 2. 关系说明

成员身份判定规则：
- 仅当 `ClassGroup.status === 'active'`
- 且用户在该班存在 `Membership.verifiedStatus === 'verified'`
- 才视为真正的班级成员，可进入班内页、成员列表、留言板、跨班能力等成员态功能


- 一个 `SchoolTerm` 下有多个 `ClassGroup`
- 一个 `ClassGroup` 下有多个 `Membership`
- 一个 `User` 可属于多个 `ClassGroup`
- `JoinRequest` 与 `ClassGroup` 一对多
- `FounderInvite` 与 `ClassGroup` 一对多
- `MessageBoardPost` 与 `ClassGroup` 一对多
- `ContactRequest` 连接两个 `User`
- `AuditLog` 记录班级治理动作

## 3. 当前 mock 数据位置

- 文件：`miniprogram/mock/database.ts`

当前已提供：

- 地域树
- 用户样本
- 学校词条
- 班级
- 成员关系
- 入班申请
- 创始人邀请
- 留言板帖子
- 联系申请
- 跨班线索
- 通知
- 审核日志

## 4. 后续云数据库建议集合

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
