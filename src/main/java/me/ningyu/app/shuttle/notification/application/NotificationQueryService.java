package me.ningyu.app.shuttle.notification.application;

import lombok.RequiredArgsConstructor;
import me.ningyu.app.shuttle.notification.domain.Notification;
import me.ningyu.app.shuttle.notification.domain.NotificationInbox;
import me.ningyu.app.shuttle.notification.domain.NotificationInboxRepository;
import me.ningyu.app.shuttle.notification.domain.NotificationRecipient;
import me.ningyu.app.shuttle.notification.domain.NotificationRecipientRepository;
import me.ningyu.app.shuttle.notification.domain.NotificationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * 通知查询服务（供运营管理端读取通知与站内信）。
 */
@Service
@RequiredArgsConstructor
public class NotificationQueryService
{
    private final NotificationRepository notificationRepository;
    private final NotificationRecipientRepository notificationRecipientRepository;
    private final NotificationInboxRepository inboxRepository;

    @Transactional(readOnly = true)
    public List<Notification> listNotifications()
    {
        return notificationRepository.findAllByOrderByCreatedDateDesc();
    }

    @Transactional(readOnly = true)
    public Notification getNotification(Long id)
    {
        return notificationRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "通知不存在: id=" + id));
    }

    @Transactional(readOnly = true)
    public List<NotificationRecipient> listRecipients(Long notificationId)
    {
        return notificationRecipientRepository.findByNotificationId(notificationId);
    }

    @Transactional(readOnly = true)
    public List<NotificationInbox> listInbox(String username)
    {
        return inboxRepository.findByRecipientIdOrderByCreatedDateDesc(username);
    }

    @Transactional(readOnly = true)
    public long unreadCount(String username)
    {
        return inboxRepository.countByRecipientIdAndIsReadFalse(username);
    }

    @Transactional
    public NotificationInbox markRead(Long inboxId)
    {
        NotificationInbox inbox = inboxRepository.findById(inboxId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "站内信不存在: id=" + inboxId));
        inbox.setIsRead(true);
        inbox.setReadAt(LocalDateTime.now());
        return inboxRepository.save(inbox);
    }

    /**
     * 标记「本人」站内信已读（个人中心视角）：仅当站内信属于当前账号时允许，
     * 否则 403，避免越权标记他人站内信。
     */
    @Transactional
    public NotificationInbox markReadOwn(Long inboxId, String username)
    {
        NotificationInbox inbox = inboxRepository.findById(inboxId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "站内信不存在: id=" + inboxId));
        if (!username.equals(inbox.getRecipientId()))
        {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "无权操作该站内信");
        }
        inbox.setIsRead(true);
        inbox.setReadAt(LocalDateTime.now());
        return inboxRepository.save(inbox);
    }
}
