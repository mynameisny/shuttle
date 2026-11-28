package me.ningyu.app.shuttle.model.iam;

import jakarta.validation.constraints.NotBlank;

/**
 * 授予/撤销权限请求（资源为 jCasbin 正则模式，动作为正则或 HTTP 方法，eft 为 allow/deny）。
 *
 * <p>{@code eft} 未显式指定时默认 {@code allow}（放行）；传 {@code deny} 表示显式拒绝。
 */
public record GrantPermissionRequest(
        @NotBlank(message = "资源不能为空") String resource,
        @NotBlank(message = "动作不能为空") String action,
        String eft)
{
    /** 未显式指定 effect 时默认 allow。 */
    public String eftOrDefault()
    {
        return (eft == null || eft.isBlank()) ? "allow" : eft.trim().toLowerCase();
    }
}
