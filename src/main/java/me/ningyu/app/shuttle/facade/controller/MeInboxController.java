package me.ningyu.app.shuttle.facade.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import me.ningyu.app.shuttle.notification.application.NotificationQueryService;
import me.ningyu.app.shuttle.notification.domain.NotificationInbox;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 个人中心 - 我的站内信。
 *
 * <p>挂在 {@code /api/me/inbox}（仅要求登录、不叠加 ABAC，见 {@code SecurityConfig}），
 * 任何已登录账号（含 VIEWER）都能查自己的站内信，且不接收 username 参数、天然无越权。
 *
 * <p>管理端按账号查任意人的站内信走 {@code /api/notifications/inbox}（ABAC 管理权限）。
 */
@Tag(name = "个人中心 - 我的站内信")
@RestController
@RequestMapping("/api/me/inbox")
@RequiredArgsConstructor
public class MeInboxController
{
    private final NotificationQueryService queryService;

    @GetMapping
    @Operation(summary = "我的站内信列表")
    public ResponseEntity<List<NotificationInbox>> myInbox(Authentication authentication)
    {
        return ResponseEntity.ok(queryService.listInbox(authentication.getName()));
    }

    @GetMapping("/unread-count")
    @Operation(summary = "我的站内信未读数")
    public ResponseEntity<Long> myUnreadCount(Authentication authentication)
    {
        return ResponseEntity.ok(queryService.unreadCount(authentication.getName()));
    }

    @PutMapping("/{id}")
    @Operation(summary = "标记我的站内信已读")
    public ResponseEntity<NotificationInbox> markRead(@Parameter(description = "站内信主键") @PathVariable Long id,
                                                       Authentication authentication)
    {
        return ResponseEntity.ok(queryService.markReadOwn(id, authentication.getName()));
    }
}
