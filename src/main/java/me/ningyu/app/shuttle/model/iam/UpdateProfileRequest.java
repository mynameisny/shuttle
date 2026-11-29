package me.ningyu.app.shuttle.model.iam;

/**
 * 当前用户更新个人资料请求（不含用户名、密码、状态——这些本人不可自改）。
 */
public record UpdateProfileRequest(
        String displayName,
        String phone,
        String email)
{
}
