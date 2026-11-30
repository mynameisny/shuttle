package me.ningyu.app.shuttle.facade.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import me.ningyu.app.shuttle.iam.application.UserService;
import me.ningyu.app.shuttle.model.iam.ChangePasswordRequest;
import me.ningyu.app.shuttle.model.iam.MeProfileResponse;
import me.ningyu.app.shuttle.model.iam.UpdateProfileRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 个人中心：当前登录用户查看 / 维护自己的资料与密码。
 *
 * <p>挂在 {@code /api/me}（而非 {@code /api/iam/...}）——后者的 ABAC 权限被 OPERATOR/VIEWER
 * 排除，会导致非 ADMIN 无法维护自身资料。此处仅要求登录（见 {@code SecurityConfig}），
 * 任何账号都能改自己的信息。
 */
@Tag(name = "个人中心")
@RestController
@RequestMapping("/api/me")
@RequiredArgsConstructor
public class IamMeController
{
    private final UserService userService;

    @GetMapping
    @Operation(summary = "查询我的个人信息")
    public ResponseEntity<MeProfileResponse> me(Authentication authentication)
    {
        return ResponseEntity.ok(userService.me(authentication.getName()));
    }

    @PutMapping
    @Operation(summary = "更新我的个人信息")
    public ResponseEntity<MeProfileResponse> updateProfile(Authentication authentication,
                                                           @Valid @RequestBody UpdateProfileRequest request)
    {
        return ResponseEntity.ok(userService.updateProfile(authentication.getName(), request));
    }

    @PutMapping("/password")
    @Operation(summary = "修改我的密码")
    public ResponseEntity<Void> changePassword(Authentication authentication,
                                               @Valid @RequestBody ChangePasswordRequest request)
    {
        userService.changePassword(authentication.getName(), request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/avatar")
    @Operation(summary = "上传我的头像", description = "压缩后存盘，更新并返回最新个人信息")
    public ResponseEntity<MeProfileResponse> uploadAvatar(Authentication authentication,
                                                          @RequestParam("file") MultipartFile file)
    {
        return ResponseEntity.ok(userService.updateAvatar(authentication.getName(), file));
    }
}
