package me.ningyu.app.shuttle.iam.application;

import lombok.RequiredArgsConstructor;
import me.ningyu.app.shuttle.iam.domain.AccountStatus;
import me.ningyu.app.shuttle.iam.domain.IamUser;
import me.ningyu.app.shuttle.iam.domain.IamUserRepository;
import me.ningyu.app.shuttle.model.iam.AssignRolesRequest;
import me.ningyu.app.shuttle.model.iam.ChangePasswordRequest;
import me.ningyu.app.shuttle.model.iam.CreateUserRequest;
import me.ningyu.app.shuttle.model.iam.GrantPermissionRequest;
import me.ningyu.app.shuttle.model.iam.MeProfileResponse;
import me.ningyu.app.shuttle.model.iam.ResetPasswordRequest;
import me.ningyu.app.shuttle.model.iam.UpdateProfileRequest;
import me.ningyu.app.shuttle.model.iam.UpdateUserRequest;
import me.ningyu.app.shuttle.storage.StorageService;
import org.casbin.jcasbin.main.Enforcer;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * 账号用户管理服务（可复用）。角色映射走 jCasbin 的 {@code g} 策略，由 Enforcer 经适配器自动持久化。
 */
@Service
@RequiredArgsConstructor
public class UserService
{
    private final IamUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final Enforcer enforcer;
    private final StorageService storageService;

    public List<IamUser> list()
    {
        return userRepository.findAll();
    }

    @Transactional
    public IamUser create(CreateUserRequest request)
    {
        if (userRepository.existsByUsername(request.username()))
        {
            throw new IllegalArgumentException("用户名已存在: " + request.username());
        }
        return userRepository.save(IamUser.builder()
                .username(request.username())
                .passwordHash(passwordEncoder.encode(request.password()))
                .displayName(request.displayName())
                .phone(request.phone())
                .email(request.email())
                .status(AccountStatus.ACTIVE)
                .build());
    }

    @Transactional
    public IamUser update(Long id, UpdateUserRequest request)
    {
        IamUser user = get(id);
        user.setDisplayName(request.displayName());
        user.setPhone(request.phone());
        user.setEmail(request.email());
        if (request.status() != null)
        {
            user.setStatus(request.status());
        }
        return userRepository.save(user);
    }

    @Transactional
    public void resetPassword(Long id, ResetPasswordRequest request)
    {
        IamUser user = get(id);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        userRepository.save(user);
    }

    @Transactional
    public void delete(Long id)
    {
        IamUser user = get(id);
        enforcer.deleteRolesForUser(user.getUsername());
        userRepository.delete(user);
    }

    public List<String> rolesOf(Long id)
    {
        return enforcer.getRolesForUser(get(id).getUsername());
    }

    /** 用户级直接授权策略行（p 策略，每行 [sub, obj, act, eft]），不含角色继承。 */
    public List<List<String>> permissionsOf(Long id)
    {
        return enforcer.getPermissionsForUser(get(id).getUsername());
    }

    @Transactional
    public void grantPermission(Long id, String resource, String action, String eft)
    {
        enforcer.addPermissionForUser(get(id).getUsername(), resource, action, eft);
    }

    @Transactional
    public void revokePermission(Long id, String resource, String action, String eft)
    {
        enforcer.deletePermissionForUser(get(id).getUsername(), resource, action, eft);
    }

    /** 全量替换用户级直接权限：清空该用户的全部 {@code p} 策略，再按列表逐条重建。 */
    @Transactional
    public void replacePermissions(Long id, List<GrantPermissionRequest> permissions)
    {
        String username = get(id).getUsername();
        enforcer.deletePermissionsForUser(username);
        for (GrantPermissionRequest p : permissions)
        {
            enforcer.addPermissionForUser(username, p.resource(), p.action(), p.eftOrDefault());
        }
    }

    @Transactional
    public void assignRoles(Long id, AssignRolesRequest request)
    {
        IamUser user = get(id);
        enforcer.deleteRolesForUser(user.getUsername());
        List<String> roles = request.roles() == null ? List.of() : request.roles();
        for (String role : roles)
        {
            enforcer.addRoleForUser(user.getUsername(), role);
        }
    }

    private IamUser get(Long id)
    {
        return userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("用户不存在: id=" + id));
    }

    // ------------------------------------------------------------------
    // 个人中心：当前登录用户查看 / 维护自己的资料与密码
    // ------------------------------------------------------------------

    public MeProfileResponse me(String username)
    {
        return toProfile(getByUsername(username));
    }

    @Transactional
    public MeProfileResponse updateProfile(String username, UpdateProfileRequest request)
    {
        IamUser user = getByUsername(username);
        user.setDisplayName(request.displayName());
        user.setPhone(request.phone());
        user.setEmail(request.email());
        userRepository.save(user);
        return toProfile(user);
    }

    @Transactional
    public void changePassword(String username, ChangePasswordRequest request)
    {
        IamUser user = getByUsername(username);
        if (!passwordEncoder.matches(request.oldPassword(), user.getPasswordHash()))
        {
            throw new IllegalArgumentException("原密码不正确");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
    }

    @Transactional
    public MeProfileResponse updateAvatar(String username, MultipartFile file)
    {
        IamUser user = getByUsername(username);
        String oldUrl = user.getAvatarUrl();
        String url = storageService.store(file, "avatars");
        user.setAvatarUrl(url);
        userRepository.save(user);
        if (oldUrl != null)
        {
            storageService.delete(oldUrl);
        }
        return toProfile(user);
    }

    private IamUser getByUsername(String username)
    {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("用户不存在: " + username));
    }

    private MeProfileResponse toProfile(IamUser user)
    {
        return new MeProfileResponse(
                user.getId(),
                user.getUsername(),
                user.getDisplayName(),
                user.getPhone(),
                user.getEmail(),
                user.getAvatarUrl(),
                enforcer.getRolesForUser(user.getUsername()));
    }
}
