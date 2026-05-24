# 絮语 · whisper

> 一个本地优先的碎碎念 / 意识流 / 散文记录器。
> A quiet, local-first stream-of-consciousness journal.

写一闪而过的灵感、未完成的诗句、对昨天的回忆、对明天的期待。所有内容自动保存在你自己的设备里，不上传，不联网，不打扰。

## 特性

- 暖纸色 + 宋体衬线，安静的写作界面
- 时间线分组（今天 / 昨天 / 周X / 月份），支持 📌 置顶
- 右键片段：置顶、重命名、复制、单独导出、删除
- 心情标签：☀️ 🌤️ ☁️ 🌧️ 🌙
- 自动保存（450 ms 防抖），底部弹「已保存」提示
- 全量 / 单条 Markdown 导出
- 浅 / 深主题（跟随系统初次偏好）
- 多窗口同步（同一台机器多个标签页 / 实例）
- 快捷键：`Ctrl + N` 新建，`Ctrl + /` 搜索，`Esc` 清空搜索
- 文本框右键调出 Electron 原生剪切 / 复制 / 粘贴 / 全选
- 零运行时依赖（除 Electron 本身），纯 HTML + CSS + 原生 JS

## 安装

### 方式一：下载安装程序（推荐）

到 [Releases](../../releases/latest) 下载 `絮语 Setup x.y.z.exe`，双击安装即可。

> Windows SmartScreen 可能提示「未知发布者」（因为没有花钱买代码签名证书）。
> 点「更多信息 → 仍要运行」即可，这是任何未签名 Windows 应用的常规遭遇。

### 方式二：从源码运行

```bash
pnpm install
pnpm start
```

### 方式三：自己打包安装程序

```bash
pnpm install
pnpm run dist
# 输出：dist/絮语 Setup x.y.z.exe
```

> 国内网络下首次打包可能因 GitHub 下载失败而出错。本项目通过 `electronDist`
> 指向本地 `node_modules/electron/dist/` 来跳过下载，已规避此问题。

## 数据存储

所有记录写入浏览器 / Electron 的 `localStorage`，键名 `whisper:entries:v1`，
对应文件位于：

- **Electron 安装版**：`%AppData%\絮语\Local Storage\`
- **浏览器版**：`File:` 来源的 localStorage 分区

完全本地，离线可用。

## 技术栈

- [Electron](https://www.electronjs.org/) 37
- 原生 HTML / CSS / JavaScript（无前端框架，无构建步骤）
- [electron-builder](https://www.electron.build/) 用于打 NSIS 安装包

## 协议

MIT — 见 [LICENSE](./LICENSE)。
