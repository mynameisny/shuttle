package me.ningyu.app.shuttle.model.iam;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

/**
 * 全量替换权限请求：先清空主体的全部 {@code p} 策略，再按列表逐条重建。
 *
 * <p>列表允许为空（表示清空该主体的全部直接权限）。
 */
public record ReplacePermissionsRequest(
        @NotNull(message = "权限列表不能为空") List<@Valid GrantPermissionRequest> permissions)
{
}
