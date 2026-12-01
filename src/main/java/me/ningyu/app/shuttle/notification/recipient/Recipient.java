package me.ningyu.app.shuttle.notification.recipient;

import java.util.Map;

/**
 * 统一接收人模型。
 *
 * <p>{@code contacts} 按渠道按需携带联系方式（SMS → 手机号，INBOX → 账号用户名），
 * 遵循数据最小化，避免把完整个人联系方式长期复制到通知快照中。
 *
 * @param recipientId   接收人标识（有账号时为账号 username，无账号时降级为业务标识如 driver/12）
 * @param recipientType 接收人类型（DRIVER / CAPTAIN / CUSTOM）
 * @param recipientName 接收人姓名
 * @param contacts      渠道 → 联系方式映射（含 INBOX 表示有账号、会落站内信）
 */
public record Recipient(
        String recipientId,
        String recipientType,
        String recipientName,
        Map<String, String> contacts)
{
}
