# 发布 `pi-user-prompt-style` 到 GitHub（分发计划）

## Context

`pi-user-prompt-style` 目前位于 `/Users/wyq/AIWork/pi-user-prompt-style`，是一个标准 Pi Package（`package.json` 中已声明 `pi.extensions` 与 `keywords: ["pi-package"]`），但尚未纳入 Git 仓库。用户确认仅通过 GitHub 分发，其他人可用一条命令安装：

```bash
pi install git:github.com/yuyedaidao/pi-user-prompt-style
```

本机 GitHub CLI 已登录账号 `yuyedaidao`（token 具备 `repo` 权限），可直接创建仓库并推送。

## Files to modify / create

- `/Users/wyq/AIWork/pi-user-prompt-style/.gitignore`（新增：忽略 `node_modules/`、`.DS_Store` 等）
- `/Users/wyq/AIWork/pi-user-prompt-style/README.md`：将安装章节补充 GitHub 一键安装命令作为首选方式
- git 初始化与提交：`.git` 仓库、`main` 分支、tag `v0.1.0`

## Steps

- [x] 新增 `.gitignore`（`node_modules/`、`.DS_Store`、`*.log` 等）
- [x] 更新 `README.md` 的 Install 章节，首推 `pi install git:github.com/yuyedaidao/pi-user-prompt-style`
- [ ] 在项目目录执行 `git init -b main`、`git add -A`、首次 commit
- [ ] 用 `gh repo create yuyedaidao/pi-user-prompt-style --public --source=. --push` 创建公开仓库并推送
- [ ] 创建并推送 tag `v0.1.0`（`git tag v0.1.0 && git push origin v0.1.0`），便于他人锁定版本 `@v0.1.0`
- [ ] 验证：`git ls-remote` 确认远端与 tag；运行 `npm test` 确认 10/10 通过

## Verification

- `npm test` 10/10 通过
- 远端仓库可访问，包含 `package.json`、`extensions/`、`README.md`、`LICENSE`
- 给出他人安装命令：`pi install git:github.com/yuyedaidao/pi-user-prompt-style`
