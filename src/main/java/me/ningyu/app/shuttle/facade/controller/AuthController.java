package me.ningyu.app.shuttle.facade.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import me.ningyu.app.shuttle.iam.abac.AccessDecisionService;
import me.ningyu.app.shuttle.iam.application.AuthService;
import me.ningyu.app.shuttle.model.iam.LoginRequest;
import me.ningyu.app.shuttle.model.iam.LoginResponse;
import me.ningyu.app.shuttle.model.iam.PermissionCheckRequest;
import me.ningyu.app.shuttle.model.iam.PermissionCheckResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Tag(name = "认证")
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController
{
    private final AuthService authService;
    private final AccessDecisionService accessDecisionService;

    @PostMapping("/login")
    @Operation(summary = "登录", description = "用户名密码登录，成功返回 JWT")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request)
    {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/check")
    @Operation(summary = "批量权限判定", description = "查询当前登录用户对多组「资源+动作」的授权结果，供前端按权限显隐菜单与按钮")
    public ResponseEntity<PermissionCheckResponse> check(@RequestBody PermissionCheckRequest request,
                                                         Authentication authentication)
    {
        String subject = authentication.getName();
        List<PermissionCheckRequest.Check> checks = request.checks() == null ? List.of() : request.checks();
        List<PermissionCheckResponse.Result> results = checks.stream()
                .map(c -> new PermissionCheckResponse.Result(
                        c.resource(), c.action(),
                        accessDecisionService.allow(subject, c.resource(), c.action())))
                .toList();
        return ResponseEntity.ok(new PermissionCheckResponse(results));
    }
}
