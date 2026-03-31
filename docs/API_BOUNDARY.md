# API / 云函数边界

## 1. 设计原则

- 页面不直接操作数据库
- 前端统一走 service
- service 后续统一切换为 `wx.cloud.callFunction`
- 云函数负责规则判定和数据写入

## 2. 当前云函数占位

### `schoolVerify`

用途：

- 校验学校词条真实性
- 返回 `verified / pending_review`

### `classGroup`

用途：

- 重复班级检查
- 创建班级
- 激活班级

### `joinRequest`

用途：

- 提交入班申请
- 审核入班申请
- 读取审核队列

### `crossClassSearch`

用途：

- 查询可联系旧识线索
- 提交跨班联系申请

## 3. 建议请求结构

### schoolVerify

```json
{
  "regionId": "d-ns",
  "schoolName": "南山实验学校",
  "schoolType": "middle",
  "remark": "简称南实"
}
```

### classGroup

```json
{
  "action": "create",
  "schoolId": "s-ns-experiment",
  "regionId": "d-ns",
  "anchorType": "enrollment",
  "anchorYear": 1999,
  "classNumber": 1,
  "memoryHints": ["班主任姓黄"]
}
```

### joinRequest

```json
{
  "action": "submit",
  "classId": "c-1999-1",
  "relationDesc": "我是原班同学",
  "materialsText": "可补毕业照片段"
}
```

### crossClassSearch

```json
{
  "action": "search",
  "schoolId": "s-ns-experiment",
  "keyword": "张*"
}
```

## 4. 建议响应结构

```json
{
  "success": true,
  "requestId": "mock-1710000000000",
  "message": "placeholder response",
  "data": {}
}
```

## 5. 当前未落地的服务端能力

- openid 级鉴权
- 云数据库事务
- 频控计数器
- 审核补位规则
- 官方复核工作流
