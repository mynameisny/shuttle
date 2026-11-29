# 通知中心使用文档

> **生成日期**: 2026-11-29 | **实现状态**: 规则匹配 + 接收人解析 + 模板渲染 + 站内信已端到端跑通；外部渠道（短信/邮件/飞书/微信）发送待 Delivery 阶段接入
> **关联文档**: [事件中心与 CDC](./EVENT_CENTER.md)、[架构文档](./arch.md)

---

## 1. 概述

通知中心是事件中心的**第一个下游消费方**：业务模块发布领域事件后，通知中心按预配置的规则，把事件翻译成「发给谁、通过什么渠道、说什么」的**通知**，并落库留痕。

它由「规则 + 模板 + 接收人解析器 + 渠道」四个概念构成：

| 概念 | 说明 | 状态 |
|------|------|------|
| 通知规则 | 事件类型 + 触发条件 + 级别 + 渠道 + 接收人 + 模板 的组合 | ✅ 已完成（可视化配置） |
| 条件表达式 | JSON AST，支持 AND/OR/NOT 嵌套与多种运算符 | ✅ 已完成 |
| 接收人解析器 | 按事件动态决定「发给谁」（司机/车长/指定人员） | ✅ 已完成（3 种） |
| 消息模板 | `{{变量名}}` 占位符渲染标题与正文 | ✅ 已完成 |
| 站内信 | INBOX 渠道落库，支持已读/未读 | ✅ 已完成 |
| 外部渠道发送 | 短信/邮件/飞书/微信/Webhook 实际投递 | ⏳ 待 Delivery 阶段 |

核心设计目标：

- **业务与通知解耦**：业务模块只发布事件，不感知通知规则、渠道、接收人；新增通知需求只需配规则，不改业务代码。
- **失败隔离**：通知处理在业务事务**提交后**异步执行，通知失败不影响已提交的业务。
- **幂等去重**：同一「规则 + 事件」只生成一次通知，可安全重放事件。
- **快照语义**：通知落库时保存规则编码/名称/版本与级别快照，规则后续变更不影响历史通知。

---

## 2. 整体链路

```
业务方法 (@Transactional)
    │
    ├── 修改业务数据 + eventPublisher.publish(...)
    │        └── 同事务写入 sys_event_box（EventBox 落库）
    │
    └── 事务提交 ────────────────────────────► MySQL

                    （事务提交后，异步解耦）

Spring 事务提交 AFTER_COMMIT
    │
    ▼
NotificationEventListener（@Async("notificationExecutor")）
    │  EventEnvelope（eventType / eventId / subject / data 快照）
    ▼
NotificationService.process
    │
    ├── 1. RuleMatcher.match      —— 按 eventType 取启用规则 → 过滤生效时间 → 求值条件表达式
    ├── 2. resolveRecipients      —— 按规则接收人配置逐个调用解析器
    ├── 3. TemplateRenderer.render —— 用事件 data 快照渲染标题/正文占位符
    ├── 4. 幂等检查               —— (rule_id, event_id) 已存在则跳过
    │
    └── 落库
         ├── sys_notification            （通知主记录）
         ├── sys_notification_recipient  （接收人快照）
         └── sys_notification_inbox      （站内信，仅 AUTO + INBOX 渠道）
```

---

## 3. 包结构与组件职责

代码位于 `me.ningyu.app.shuttle.notification`：

```
notification/
├── application/
│   ├── NotificationEventListener.java   # AFTER_COMMIT 异步监听，桥接事件 → 通知
│   ├── NotificationService.java         # 编排：匹配 → 解析 → 渲染 → 落库
│   ├── NotificationAsyncConfig.java     # 异步线程池 notificationExecutor
│   ├── NotificationQueryService.java    # 通知/站内信查询与已读
│   └── NotificationDataInitializer.java # 种子规则与模板（幂等）
├── rule/                                # 规则
│   ├── NotificationRule.java            # 规则主实体（sys_notification_rule）
│   ├── NotificationRuleChannel.java     # 规则-渠道（sys_notification_rule_channel）
│   ├── NotificationRuleRecipient.java   # 规则-接收人配置（sys_notification_rule_recipient）
│   ├── RuleMatcher.java                 # 按事件类型取启用规则 + 生效时间 + 条件过滤
│   └── ConditionEvaluator.java          # 条件表达式 JSON AST 求值
├── template/
│   ├── NotificationTemplate.java        # 模板实体（sys_notification_template）
│   └── TemplateRenderer.java            # {{变量名}} 占位符渲染
├── recipient/
│   ├── Recipient.java                   # 统一接收人模型（record）
│   ├── RecipientContext.java            # 解析上下文
│   ├── RecipientResolver.java           # 解析器接口（getType / resolve）
│   ├── RecipientResolverRegistry.java   # 按类型编码查找解析器
│   ├── TripDriverResolver.java          # TRIP_DRIVER：线路司机
│   ├── TripConductorResolver.java       # TRIP_CONDUCTOR：线路车长
│   └── CustomUsersResolver.java         # CUSTOM_USERS：指定手机号
├── domain/                              # 通知结果
│   ├── Notification.java                # 通知主记录（sys_notification）
│   ├── NotificationRecipient.java       # 接收人快照（sys_notification_recipient）
│   └── NotificationInbox.java           # 站内信（sys_notification_inbox）
└── （ChannelType / DeliveryPolicy / Severity / TriggerMode / NotificationStatus 枚举）
```

写服务在 `me.ningyu.app.shuttle.facade`：

```
facade/
├── controller/
│   ├── NotificationRuleController.java      # /api/notification-rules
│   ├── NotificationTemplateController.java  # /api/notification-templates
│   └── NotificationController.java          # /api/notifications
├── service/
│   ├── NotificationRuleService.java         # 规则写服务 + 配置元数据 meta()
│   └── NotificationTemplateService.java
└── model/notification/                      # 请求模型
    ├── NotificationRuleRequest.java
    └── NotificationRuleRecipientRequest.java
```

---

## 4. 核心数据模型

### 4.1 规则主表 `sys_notification_rule`

一条规则由「事件类型 + 触发模式 + 生效时间 + 条件表达式 + 级别 + 发送策略 + 渠道 + 接收人 + 模板」构成。渠道与接收人分别存关联表。

| 字段 | 类型 | 说明 |
|------|------|------|
| `rule_code` | VARCHAR(64) | 规则编码（唯一，`uk_notification_rule_code`） |
| `rule_name` | VARCHAR(128) | 规则名称 |
| `event_type` | VARCHAR(128) | 事件编码，如 `trip.cancelled` |
| `trigger_mode` | VARCHAR(16) | `AUTO` / `MANUAL` |
| `severity` | VARCHAR(16) | `CRITICAL` / `HIGH` / `NORMAL` / `LOW` |
| `delivery_policy` | VARCHAR(32) | 发送策略 |
| `condition_expression` | TEXT | 条件表达式 JSON AST（空 = 无条件命中） |
| `enabled` | TINYINT(1) | 是否启用（默认 1） |
| `priority` | INT | 匹配优先级（越小越先，默认 0） |
| `effective_start` / `effective_end` | DATETIME | 生效时间窗（空 = 不限） |
| `version` | INT | 规则版本（默认 1） |
| `template_code` | VARCHAR(64) | 引用的消息模板编码（可空） |

### 4.2 关联表

| 表 | 说明 | 关键字段 |
|----|------|----------|
| `sys_notification_rule_channel` | 规则-渠道（一条规则多个渠道） | `channel`、`sort_order` |
| `sys_notification_rule_recipient` | 规则-接收人配置 | `resolver_type`、`custom_value`、`sort_order` |

### 4.3 模板表 `sys_notification_template`

| 字段 | 说明 |
|------|------|
| `template_code` | 模板编码（唯一） |
| `name` | 模板名称 |
| `title` | 标题模板（可含 `{{变量}}`） |
| `content` | 正文模板（可含 `{{变量}}`） |
| `channel` | 适用渠道（空 = 通用） |

### 4.4 通知结果表

| 表 | 说明 | 关键字段 |
|----|------|----------|
| `sys_notification` | 通知主记录 | `notification_id`、`rule_id/rule_code/rule_name/rule_version`（快照）、`event_id`、`event_type`、`subject`、`severity`、`status`、`title`、`content`、`occurred_at` |
| `sys_notification_recipient` | 接收人快照 | `recipient_id`、`recipient_type`、`recipient_name`、`contacts`(JSON) |
| `sys_notification_inbox` | 站内信 | `notification_id`、`recipient_id`、`title`、`content`、`is_read`、`read_at` |

**幂等约束**：`sys_notification` 的唯一键 `uk_notification_rule_event(rule_id, event_id)` 保证同一规则对同一事件只生成一次通知。

---

## 5. 规则配置项

### 5.1 触发模式 `TriggerMode`

| 值 | 含义 | 通知初始状态 |
|----|------|--------------|
| `AUTO` | 事件发生后自动匹配、生成并分发 | 含 INBOX → `COMPLETED`；否则 `PENDING_DELIVERY` |
| `MANUAL` | 事件发生后生成待人工确认事项，管理员确认后再发送 | `PENDING_CONFIRMATION` |

### 5.2 通知级别 `Severity`

`CRITICAL`（紧急）/ `HIGH`（高）/ `NORMAL`（普通）/ `LOW`（低）。**仅表示业务紧急程度，不自动决定渠道**——渠道由规则独立配置。

### 5.3 发送策略 `DeliveryPolicy`

| 值 | 含义 |
|----|------|
| `ALL` | 对所有指定渠道分别发送，互不阻塞 |
| `ANY` | 任意一个渠道成功即可满足策略目标 |
| `FALLBACK` | 按顺序发送，失败后尝试下一个渠道 |
| `PRIMARY_WITH_FALLBACK` | 主渠道发送失败时启用备用渠道 |

### 5.4 优先级与生效时间窗

- `priority`：同一事件命中多条规则时，按优先级升序处理（越小越先）。
- `effective_start` / `effective_end`：规则仅在时间窗内生效，空值表示不限。

---

## 6. 条件表达式（JSON AST）

规则可携带 `condition_expression`，为空表示**无条件命中该事件的所有实例**。结构分「组节点」与「叶子节点」：

```json
{
  "operator": "AND",
  "children": [
    { "field": "directionId", "operator": "EQ", "value": 0 },
    {
      "operator": "OR",
      "children": [
        { "field": "routeShortName", "operator": "CONTAINS", "value": "昌平" },
        { "field": "newStatus", "operator": "IN", "value": ["休假", "停用"] }
      ]
    }
  ]
}
```

### 6.1 组节点（`operator` + `children`）

| 运算符 | 语义 |
|--------|------|
| `AND` | 全部子节点命中 |
| `OR` | 任一子节点命中 |
| `NOT` | 取反（单子节点） |

### 6.2 叶子节点（`field` + `operator` + `value`）

| 运算符 | 语义 | 值类型 |
|--------|------|--------|
| `EQ` / `NE` | 等于 / 不等于 | single |
| `GT` / `LT` / `GTE` / `LTE` | 大于 / 小于 / 大于等于 / 小于等于 | single（数字或字符串） |
| `IN` / `NOT_IN` | 属于 / 不属于 | multi（数组） |
| `CONTAINS` / `NOT_CONTAINS` | 包含 / 不包含 | single（集合或子串） |
| `IS_NULL` / `IS_NOT_NULL` | 为空 / 不为空 | none |

> 数字比较走 `BigDecimal` 数值语义；字符串比较走字典序。日期相对值 `TODAY` / `TOMORROW` 求值时转为当天/次日的 `LocalDate` 字符串。

---

## 7. 接收人解析器

规则通过 `resolver_type` 指定接收人解析器，可配置多条（结果合并）。解析器从事件 `data` 快照取 `routeId` 等字段动态解析。

| 编码 | 中文名 | 解析逻辑 | 是否需要 `custom_value` |
|------|--------|----------|------------------------|
| `TRIP_DRIVER` | 班次司机 | 按 `data.routeId` 查线路长期分配司机 | 否 |
| `TRIP_CONDUCTOR` | 班次车长 | 按 `data.routeId` 查线路分配车长（可空） | 否 |
| `CUSTOM_USERS` | 指定人员 | 从 `custom_value` 解析手机号（逗号/中文逗号分隔） | 是 |

> 注：代班（`TripSubstitution`）覆盖暂未接入，司机/车长解析当前只取线路**长期分配**关系；需代班覆盖时事件须携带服务日期。

统一接收人模型 `Recipient`：

```java
public record Recipient(String recipientId, String recipientType,
                        String recipientName, Map<String, String> contacts) {}
```

- `recipientId`：接收人标识（本项目无用户表，暂以手机号或业务 ID 标识）。
- `contacts`：按渠道携带联系方式（如 SMS/INBOX → 手机号），遵循数据最小化。

---

## 8. 模板与占位符

模板标题/正文支持 `{{变量名}}` 占位符，从事件 `data` 快照取值替换（缺值替换为空串）：

```
线路 {{routeShortName}} 的班次 {{tripLabel}} 已取消/停运，请合理安排出行。
司机 {{name}} 状态由「{{oldStatus}}」变更为「{{newStatus}}」。
```

占位符可用字段由 `EventMetaProvider` 反射事件 data record 自动生成，前端配置模板时可直接点选插入。复杂类型字段（如 `List<FieldChange>`）会被自动跳过，避免渲染失败。

---

## 9. 渠道与状态机

### 9.1 渠道 `ChannelType`

| 值 | 含义 | 落地状态 |
|----|------|----------|
| `INBOX` | 站内信 | ✅ 已落地 |
| `SMS` | 短信 | ⏳ 待 Delivery 阶段 |
| `EMAIL` | 邮件 | ⏳ 待 Delivery 阶段 |
| `FEISHU` | 飞书 | ⏳ 待 Delivery 阶段 |
| `WECHAT` | 微信 | ⏳ 待 Delivery 阶段 |
| `WEBHOOK` | Webhook | ⏳ 待 Delivery 阶段 |

### 9.2 通知状态 `NotificationStatus`

| 值 | 含义 |
|----|------|
| `PENDING_CONFIRMATION` | 待人工确认（MANUAL 规则生成） |
| `PENDING_DELIVERY` | 待发送（AUTO 规则生成，但渠道发送留待 Delivery 阶段） |
| `COMPLETED` | 已完成（站内信等渠道已落地） |
| `FAILED` | 失败 |
| `SKIPPED` | 已跳过（幂等去重或条件未命中） |

**状态判定逻辑**：`MANUAL` → `PENDING_CONFIRMATION`；`AUTO` 且渠道含 `INBOX` → `COMPLETED`；`AUTO` 且不含 `INBOX` → `PENDING_DELIVERY`。

---

## 10. 已配置的种子规则与模板

`NotificationDataInitializer` 启动时幂等初始化（已存在则跳过）：

### 10.1 模板

| 编码 | 名称 | 标题 | 正文 |
|------|------|------|------|
| `trip_cancelled_tpl` | 班次停运通知模板 | 【班车停运通知】 | 线路 `{{routeShortName}}` 的班次 `{{tripLabel}}` 已取消/停运，请合理安排出行。 |
| `driver_status_tpl` | 司机状态变更通知模板 | 【司机状态变更】 | 司机 `{{name}}` 状态由「`{{oldStatus}}`」变更为「`{{newStatus}}`」。 |

### 10.2 规则

| 编码 | 事件 | 级别 | 触发 | 策略 | 渠道 | 接收人 | 模板 |
|------|------|------|------|------|------|--------|------|
| `TRIP_CANCELLED_RULE` | `trip.cancelled` | CRITICAL | AUTO | ALL | INBOX + SMS | TRIP_DRIVER + TRIP_CONDUCTOR | `trip_cancelled_tpl` |
| `DRIVER_STATUS_RULE` | `driver.status_changed` | NORMAL | AUTO | ALL | INBOX | CUSTOM_USERS(13800000000) | `driver_status_tpl` |

---

## 11. 如何新增一条通知规则

### 11.1 确认事件已注册

规则引用的 `event_type` 必须在 `EventTypeRegistry` 注册（当前已注册 `trip.cancelled` / `driver.status_changed` / `driver.updated` / `captain.updated`）。创建规则时后端会校验，未注册将拒绝。

### 11.2 前端配置（推荐）

在「通知中心 → 通知规则」页点「新建规则」，填写：

1. 规则编码 / 规则名称（编码唯一）。
2. 事件类型（下拉，来自 `/api/notification-rules/meta`）。
3. 消息模板、触发模式、通知级别、发送策略、优先级、生效时间窗、是否启用。
4. 通知渠道（勾选）。
5. 接收人（按解析器动态决定，可配多条）。
6. 触发条件（可视化条件编辑器，支持 AND/OR 嵌套与取反；留空命中全部实例）。

### 11.3 后端接入（新增接收人解析器时）

实现 `RecipientResolver` 接口并注册为 Spring Bean：

```java
@Component
public class XxxResolver implements RecipientResolver {
    public static final String TYPE = "XXX";
    @Override public String getType() { return TYPE; }
    @Override public List<Recipient> resolve(RecipientContext context) {
        // 从 context.data() / context.customValue() 解析接收人
    }
}
```

同时在 `NotificationRuleService.RESOLVER_META` 补充中文名与「是否需要 custom_value」映射，前端即可出现该解析器选项。

---

## 12. API 接口清单

### 12.1 通知规则 `/api/notification-rules`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/notification-rules` | 规则列表 |
| GET | `/api/notification-rules/meta` | 配置元数据（事件类型与字段、运算符、枚举、接收人解析器） |
| POST | `/api/notification-rules` | 创建规则 |
| PUT | `/api/notification-rules/{id}` | 更新规则（整体覆盖式提交渠道/接收人） |
| PUT | `/api/notification-rules/{id}/enabled?enabled=` | 启停规则 |
| DELETE | `/api/notification-rules/{id}` | 删除规则 |
| GET | `/api/notification-rules/{id}` | 规则详情 |
| GET | `/api/notification-rules/{id}/channels` | 规则渠道列表 |
| GET | `/api/notification-rules/{id}/recipients` | 规则接收人配置列表 |

### 12.2 通知模板 `/api/notification-templates`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/notification-templates` | 模板列表 |
| POST | `/api/notification-templates` | 创建模板 |
| PUT | `/api/notification-templates/{id}` | 更新模板 |
| DELETE | `/api/notification-templates/{id}` | 删除模板 |

### 12.3 通知中心 `/api/notifications`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/notifications` | 通知列表 |
| GET | `/api/notifications/{id}` | 通知详情 |
| GET | `/api/notifications/{id}/recipients` | 通知接收人列表 |
| GET | `/api/notifications/inbox?recipientId=` | 站内信列表（按接收人） |
| GET | `/api/notifications/inbox/unread-count?recipientId=` | 站内信未读数 |
| PUT | `/api/notifications/inbox/{id}/read` | 标记站内信已读 |

---

## 13. 运维要点与已知坑

1. **异步隔离**：通知编排在 `@Async("notificationExecutor")`（核心 2 / 最大 4 线程，队列 200）中执行，业务事务提交后才触发（`AFTER_COMMIT`），通知失败不影响业务。批量事件风暴时注意线程池排队上限。
2. **幂等依赖唯一键**：`uk_notification_rule_event(rule_id, event_id)` 是去重的唯一防线，勿删除该约束，否则事件重放会产生重复通知。
3. **状态与渠道的耦合**：当前「AUTO 规则若不含 INBOX 渠道」会停在 `PENDING_DELIVERY`——因为外部渠道实际投递尚未实现（Delivery 阶段）。因此现阶段若要通知「完成」，规则至少应勾选 INBOX 渠道。
4. **代班未覆盖**：`TRIP_DRIVER` / `TRIP_CONDUCTOR` 只解析线路长期分配关系，代班（`TripSubstitution`）覆盖需事件携带服务日期后扩展。
5. **自定义接收人无校验**：`CUSTOM_USERS` 直接按逗号分隔手机号，无格式/有效性校验，配置时需人工保证正确。
6. **规则修改不回溯**：通知落库保存规则编码/名称/版本快照，修改规则只影响后续新事件，不改变历史通知。
7. **gtfs 包实体零改动**：通知只消费事件快照（`EventEnvelope.data`），不得为发通知而修改 `domain/entity/gtfs` 的字段/语义。

---

## 14. 相关文件清单

| 路径 | 说明 |
|------|------|
| `src/main/java/me/ningyu/app/shuttle/notification/**` | 通知中心实现（规则/模板/接收人/通知/站内信） |
| `src/main/java/me/ningyu/app/shuttle/facade/**Notification*.java` | 通知规则/模板/通知的控制器与写服务 |
| `src/main/java/me/ningyu/app/shuttle/event/meta/EventMetaProvider.java` | 事件类型与快照字段元数据（供规则条件与模板占位符） |
| `src/main/resources/static/notification-rules.html` | 通知规则 + 消息模板配置页 |
| `src/main/resources/static/notification-records.html` | 通知记录 + 站内信页 |
