# StellaTide Bridge

简体中文 · [English](README.md)　｜　[星汐首页](https://github.com/XingHaiHuShen/StellaTide/blob/main/README.zh-CN.md) · [下载插件](https://github.com/XingHaiHuShen/StellaTide-Bridge/releases/latest)

在 Windows 任务栏查看 [Claudian](https://github.com/YishenTu/claudian) 里哪个 Codex 会话正在等你授权或回答。星汐会显示自定义标签名。切回 Obsidian 查看最新回复后，星汐就能撤下对应的完成或报错提醒。

![在星汐里悬停查看已完成会话的自定义标签名「周报」](images/stella-claudian.png)

## 使用前准备

- 在同一个 Windows 账户下运行 **Obsidian 1.13.0 或更高版本**以及 [星汐 Windows 主程序](https://github.com/XingHaiHuShen/StellaTide/releases/latest)。
- 在目标仓库启用 Claudian，打开一个 **Codex 主会话**。Bridge 在使用时检查所需内部接口，已在 Claudian 2.3.59 和 2.3.60 上验证连接。支持范围不含侧边对话、分支预览和临时会话。
- 按[会话状态点指南](https://github.com/XingHaiHuShen/StellaTide/blob/main/docs/ACTIVITY_DOTS.zh-CN.md#首次启用)配置星汐钩子。Bridge 无需额外钩子，Claudian 里允许其他插件代你操作的选项可以保持关闭。

**账号与费用**　Bridge 免费使用，无需另设账号或 API 密钥。Codex 需单独登录，可能产生订阅或用量费用，请在 Claudian 中完成配置。Bridge 不调用模型，也不接触登录凭据。

## 安装与更新

### 通过 GitHub 安装

1. 从[最新发布页](https://github.com/XingHaiHuShen/StellaTide-Bridge/releases/latest)下载同一版本的 **[main.js](https://github.com/XingHaiHuShen/StellaTide-Bridge/releases/latest/download/main.js)** 和 **[manifest.json](https://github.com/XingHaiHuShen/StellaTide-Bridge/releases/latest/download/manifest.json)**，两个文件都需要。
2. 在目标仓库内创建 `.obsidian/plugins/stellatide-bridge/`，将这两个文件直接放入其中。若自定义了配置目录，请相应替换 `.obsidian`。
3. 在 **设置 → 第三方插件** 中刷新列表，启用 **StellaTide Bridge**。进入 **设置 → StellaTide Bridge**，确认 Claudian 版本旁显示 **已连接**。

**手动升级**　先停用 Bridge，用新版文件覆盖同名文件，再重新启用。插件 ID 和目录名与 0.3.0 一致，沿用原有目录即可。保留已有的 `data.json`，Bridge 会忽略旧的同步设置。

### 通过 Obsidian 安装

等 **设置 → 第三方插件 → 浏览** 中可以搜到 **StellaTide Bridge** 后，就可以在此安装并启用。已安装的用户可先点 **检查更新**，若出现新版，在插件旁点击 **更新**。星汐和 Bridge 独立发版，星汐内置更新只更新 Windows 主程序。

## 试一次联动

等 Codex 任务在后台完成，在星汐主面板的绿点或 `+N` 上悬停，找到对应会话。切回 Obsidian，打开该会话，等最新回复加载并保存完毕。星汐应只撤下这一轮的提醒。

| 在 Claudian 中发生的事 | 星汐如何显示 |
| --- | --- |
| 有请求等待授权 | 紫点优先于待答问题。请在 Claudian 中处理授权 |
| 还有问题待回答 | 青点。全部答完后，任务若仍在运行，主面板恢复蓝色呼吸点 |
| 本轮完成或报错 | 分别显示绿点或红点。如果你正看着该会话，回复完成时就能计为已查看 |
| 修改标签页名称 | 移开鼠标，再次悬停即可看到新名称 |

**标题**　确认来源为 Claudian 后，星汐依次采用已打开标签页的自定义名、Claudian 保存的会话标题、Codex 标题和会话编号。名称冲突时会改用下一项可确认的名称。悬停不会打开会话、改名或标记已读。

**已读状态**　Bridge 按原生会话、轮次和结果核对星汐提醒。成功回复在重新加载后仍可匹配。报错时需要在任务运行期间识别到对应轮次。Codex 自己的未读标记由 Claudian 单独处理，最新一轮正常完成时可以尝试同步。若该轮报错，请到 Codex 中查看。Bridge 不修改 Codex 的已读记录。

## 排查联动问题

打开 **设置 → StellaTide Bridge**。正常时只显示一行连接状态。遇到问题时，下方会自动列出受影响的功能、原因、处理建议和接口名，恢复后自动收起。

| 连接状态 | 含义与处理 |
| --- | --- |
| 已连接 | 已检查的接口正常。请另行确认星汐正在运行。标题相关接口只在悬停时检查 |
| 未连接 | 确认当前仓库已安装并启用 Claudian |
| 部分可用 | 按下方提示检查对应功能。例如，自定义标签名查询失败时，保存的会话标题、回执和等待状态仍可正常工作。再次悬停到同一已打开的会话可重新检查标题 |
| 接口不兼容 | 所需接口缺失或格式已变化。按提示检查 Obsidian、Claudian 或 Bridge 的更新 |
| 暂时不可用 | 请检查 Windows 运行环境、磁盘空间和文件读写权限。Bridge 会自动重试临时故障 |

**看过回复，提醒还在。** Bridge 加载时会保留屏幕上原有历史记录的状态。切到其他标签页再切回来，保持对话在前台可见，等加载和保存完成。任务很快报错时，红点可能保留到 Codex 确认已读或同一会话开始下一轮。

**反馈问题时**，在 [GitHub Issues](https://github.com/XingHaiHuShen/StellaTide-Bridge/issues) 提供组件版本、连接状态、受影响的功能及接口名即可。请勿附上会话内容、标题、个人路径、标识符或原始日志。

## 本机数据与卸载

Bridge 在内存中读取状态和消息元数据，不发起网络请求、不收集遥测数据，也不保存提示词、对话正文、凭据或命令输出。

- **仓库外的文件**　Bridge 在 `%LOCALAPPDATA%\StellaTide\bridge-v1` 下为每个仓库保留一份文件，方便独立运行的星汐在重启后核对提醒。每份最多包含 256 条已读摘要和 64 条临时等待记录。临时记录包含会话及轮次 ID、状态和时间，超过 8 秒未更新便失效。
- **悬停时的标题**　Bridge 通过本机 Windows 命名管道返回星汐请求且能准确匹配的会话标题。标题只在内存中使用，关闭悬浮提示后星汐即丢弃名称。

在 **第三方插件** 中停用或卸载 **StellaTide Bridge** 即可断开联动。若需清除所有仓库的联动记录，先确认所有仓库都已停用 Bridge，再单独删除上述 `bridge-v1` 文件夹。笔记、钩子和 Codex 的已读状态都会保留。

## 构建与许可

使用最新的 Node.js 24，依次运行 `npm ci`、`npm run check`。生产构建命令 `npm run build` 会在仓库根目录生成 `main.js`，与同目录的 `manifest.json` 一起安装。项目没有第三方 npm 依赖。

[维护与发布](docs/MAINTENANCE.md) · [MIT 许可证](LICENSE) · [独立前的集成代码](https://github.com/XingHaiHuShen/StellaTide/tree/v1.2.1/integrations/obsidian)

StellaTide Bridge 是独立开发的社区项目，与 Obsidian、OpenAI 和 Claudian 团队无隶属关系。
