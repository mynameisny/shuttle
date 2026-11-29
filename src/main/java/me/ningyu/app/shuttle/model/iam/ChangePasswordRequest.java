package me.ningyu.app.shuttle.model.iam;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 当前用户修改自己密码的请求（须提供原密码校验）。
 */
public record ChangePasswordRequest(
        @NotBlank(message = "原密码不能为空") String oldPassword,
        @NotBlank(message = "新密码不能为空") @Size(min = 6, message = "新密码至少 6 位") String newPassword)
{
}
