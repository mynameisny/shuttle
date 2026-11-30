package me.ningyu.app.shuttle.model.iam;

import java.util.List;

/**
 * 当前登录用户的个人信息视图（含角色），供右上角个人中心展示与编辑。
 */
public record MeProfileResponse(
        Long id,
        String username,
        String displayName,
        String phone,
        String email,
        String avatarUrl,
        List<String> roles)
{
}
