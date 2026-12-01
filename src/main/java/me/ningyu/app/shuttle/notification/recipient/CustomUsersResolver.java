package me.ningyu.app.shuttle.notification.recipient;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import me.ningyu.app.shuttle.iam.domain.IamUser;
import me.ningyu.app.shuttle.iam.domain.IamUserRepository;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 自定义用户解析器：从规则接收人配置的 {@code customValue} 解析账号用户名（逗号分隔）。
 *
 * <p>站内信（INBOX）关联账号 username；短信（SMS）按账号手机号发送。
 * 配置了不存在的用户名时告警跳过。
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class CustomUsersResolver implements RecipientResolver
{
    public static final String TYPE = "CUSTOM_USERS";

    private final IamUserRepository userRepository;

    @Override
    public String getType()
    {
        return TYPE;
    }

    @Override
    public List<Recipient> resolve(RecipientContext context)
    {
        String customValue = context.customValue();
        if (customValue == null || customValue.isBlank())
        {
            return List.of();
        }
        List<Recipient> result = new ArrayList<>();
        for (String username : customValue.split("[,，]"))
        {
            String u = username.trim();
            if (u.isEmpty())
            {
                continue;
            }
            IamUser user = userRepository.findByUsername(u).orElse(null);
            if (user == null)
            {
                log.warn("自定义接收人账号不存在: {}", u);
                continue;
            }
            Map<String, String> contacts = new LinkedHashMap<>();
            if (user.getPhone() != null && !user.getPhone().isBlank())
            {
                contacts.put("SMS", user.getPhone());
            }
            contacts.put("INBOX", u);
            String name = (user.getDisplayName() != null && !user.getDisplayName().isBlank())
                    ? user.getDisplayName() : u;
            result.add(new Recipient(u, "CUSTOM", name, contacts));
        }
        return result;
    }
}
