# 找找老同学小程序 MVP

这是“找找老同学”微信小程序第一版工程，目标是交付一个可在微信开发者工具中继续开发的原生小程序骨架，而不是一次性静态 demo。

## 当前交付内容

- 原生微信小程序工程，主目录为 `miniprogram/`
- TypeScript 页面、类型、mock 数据、服务层、基础 store
- 20 个 MVP 页面路由壳与可交互原型
- `cloudfunctions/` 云函数接口占位
- 规则落地文档：架构、数据模型、权限矩阵、状态机

## 目录说明

```text
.
├── miniprogram/
│   ├── components/          基础组件
│   ├── constants/           路由与枚举选项
│   ├── mock/                内存 mock 数据库
│   ├── pages/               MVP 页面
│   ├── services/            业务服务与接口占位
│   ├── stores/              全局状态
│   ├── types/               领域类型定义
│   └── utils/               格式化、隐私、路由工具
├── cloudfunctions/          云开发函数占位
└── docs/                    开发落地文档
```

## 如何打开

1. 打开微信开发者工具。
2. 选择“导入项目”。
3. 项目目录选择当前仓库根目录。
4. `AppID` 可先使用测试号或 `project.config.json` 中的 `touristappid`。
5. 导入后确认：
   - `miniprogramRoot = miniprogram/`
   - `cloudfunctionRoot = cloudfunctions/`

## 当前哪些是 mock

- `miniprogram/mock/database.ts`
  - 用户、地域、学校、班级、申请、通知等全部为内存 mock 数据
- `miniprogram/services/index.ts`
  - 当前通过 Promise 包一层，模拟异步接口
- `cloudfunctions/*`
  - 仅定义请求入口和返回结构，未接数据库与权限校验

## 页面覆盖

- 首页
- 地域选择页
- 学校搜索结果页
- 创建学校词条页
- 班级公开线索页
- 创建班级页
- 班级待激活页
- 创始人邀请页
- 入班申请页
- 审核队列页
- 班级内部页
- 成员列表页
- 联系申请页
- 留言板页
- 跨班找人页
- 可联系旧识页
- 通知页
- 我的页
- 权限设置页
- 误建/重复反馈页

## 开发约束

- 只做 MVP，不加聊天、好友、动态流、推荐算法
- 游客只能看公开线索，不能看完整花名册和联系方式
- 班级必须双创始人激活
- 入班审核按“两位有效审核人”建模
- 跨班找人必须基于已认证班级身份

## 下一步如何接云开发

1. 将 `miniprogram/services/index.ts` 中的内存实现替换为 `wx.cloud.callFunction`。
2. 把 `mock/database.ts` 的对象拆成云数据库集合：
   - `users`
   - `schools`
   - `classGroups`
   - `memberships`
   - `joinRequests`
   - `founderInvites`
   - `posts`
   - `contactRequests`
   - `notifications`
   - `auditLogs`
   - `feedbacks`
3. 把以下规则下沉到云函数和数据库权限：
   - 班级重复拦截
   - 双创始人激活
   - 双审核通过
   - 有效审核人判定
   - 跨班频控 / 冷却 / 防骚扰
4. 补齐能力：
   - 微信登录与 openid 绑定
   - 手机号绑定
   - 图片上传
   - 审核日志不可篡改留痕
   - 官方复核后台

## 相关文档

- [架构说明](docs/ARCHITECTURE.md)
- [数据模型](docs/DATA_MODEL.md)
- [权限矩阵](docs/PERMISSION_MATRIX.md)
- [状态机](docs/STATE_MACHINES.md)
- [接口边界](docs/API_BOUNDARY.md)
- [产品 PRD](docs/PRD.md)
