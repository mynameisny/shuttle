package me.ningyu.app.shuttle.facade.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import me.ningyu.app.shuttle.iam.application.ResourceGroupService;
import me.ningyu.app.shuttle.model.iam.ResourceGroup;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 可授权资源分组清单接口，供前端可视化权限配置器使用。
 */
@Tag(name = "资源分组")
@RestController
@RequestMapping("/api/iam/resource-groups")
@RequiredArgsConstructor
public class IamResourceGroupController
{
    private final ResourceGroupService resourceGroupService;

    @GetMapping
    @Operation(summary = "资源分组清单")
    public ResponseEntity<List<ResourceGroup>> list()
    {
        return ResponseEntity.ok(resourceGroupService.list());
    }
}
