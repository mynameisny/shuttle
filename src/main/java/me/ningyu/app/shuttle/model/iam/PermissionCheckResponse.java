package me.ningyu.app.shuttle.model.iam;

import java.util.List;

/**
 * 权限判定响应：与请求一一对应的允许结果（{@code allowed}）。
 */
public record PermissionCheckResponse(List<Result> results)
{
    public record Result(String resource, String action, boolean allowed)
    {
    }
}
