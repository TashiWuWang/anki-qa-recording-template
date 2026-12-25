# 带录音的 Anki 问答题模板

Anki 笔记类型「问答题」的卡片模板：正面、背面、CSS，以及背面模板引用的媒体文件。正面带麦克风录音，背面支持 Markdown、Markmap 与回忆遮罩。模板仅含字段占位符，不含笔记正文或个人数据。

## 功能

- **正面**：题干 + 吸顶录音条。支持开始/停止、暂停/继续、计时、回听、播放倍速记忆。录音转码为 WAV 后存入浏览器 IndexedDB（`anki_rec_db` → `recs` → `rec_history_all`），按 `{{正面}}` 作为卡片标识，最多保留最近 5 条（模板内 `MAX_HISTORY` 可调）。
- **桌面 Anki 录音**：QtWebEngine 不响应模板的 `getUserMedia`，必须安装本项目的配套插件「问答题录音助手」。插件注入 `window.ankiMicrophone = true` 并授权本地媒体服务器的音频请求；未安装时录音按钮禁用并显示提示。
- **AnkiDroid 录音**：原生支持，需在 AnkiDroid 设置中开启「允许模板录音」。
- **背面**：Markdown 正文（`markdown-it` + 自定义扩展）、Markmap 思维导图、可拖拽的回忆提示遮罩、字数统计、夜间模式适配。样式、渲染脚本与导图脚本以静态标签引用，放在 `collection.media` 即生效。
- **样式**：统一 CSS 变量配色，白天为暖白纸感、夜间为中性炭灰；正文与背景对比度 ≥ 7:1，次要文字 ≥ 4.5:1。单双色（奇偶行斑马纹）与四档强调色都和普通底色、正文灰拉开肉眼可辨的距离，同时保持强调色之间明度接近、靠色相区分。吸顶布局、表格与列表样式、录音控件样式均随主题切换。

## 目录结构

```
templates/front.html               正面模板（含录音逻辑）
templates/back.html                背面模板（含 Markdown / Markmap / 遮罩逻辑）
templates/styling.css              笔记类型 CSS
assets/                            背面模板引用的媒体文件
addon/问答题录音助手/               桌面 Anki 配套插件源码
media-references.json              引用清单：文件名、引用位置、大小、SHA-256
model-info.json                    模板元信息：字段与卡片名
tools/export_from_anki.py          从 Anki 重新导出的脚本
tests/                             回归测试（直接加载 assets/ 里的脚本运行）
THIRD-PARTY-NOTICES.md             第三方组件署名与许可说明
licenses/                          第三方许可证全文
LICENSE-APACHE-2.0.txt             Apache License 2.0 全文
LICENSE-CC-BY-NC-4.0.txt           CC BY-NC 4.0 全文
```

媒体引用（已随项目附带）：

| 文件 | 引用位置 | 用途 |
| --- | --- | --- |
| `github-markdown.css` | `back.html` | Markdown 正文样式 |
| `markdown-it.min.js` | `back.html` | Markdown 渲染 |
| `markdown-it-custom.js` | `back.html` | Markdown 自定义扩展 |
| `markmap-autoloader.js` | `back.html` | 思维导图自动渲染 |

## 媒体引用

`back.html` 用静态标签引用 4 个媒体文件，文件名必须与 `assets/` 一致，并放在 Anki 的 `collection.media` 里：

- `github-markdown.css`、`markdown-it.min.js`、`markdown-it-custom.js`（Markdown 正文）；
- `markmap-autoloader.js`（思维导图）。

说明：

- Anki 会把模板里的静态 `src` / `href` 视为模板引用，「检查媒体」能发现缺失文件，导出 `.apkg` 时也会一并打包。
- `markdown-it-custom.js?v=...` 带版本参数，用于绕过 Anki WebView 的脚本缓存；改动该脚本后必须递增版本号，否则可能仍加载旧脚本。
- 换设备或重装 Anki 时，仍需把 `assets/` 下 4 个文件复制到 `collection.media`。

## Markdown 自定义扩展

`markdown-it-custom.js` 提供四个扩展：

- **样式标记**：行尾 `{.red .bold}` / `{#id}` 把 class/id 上提到段落、列表项或表格单元格。
- **行内文本类**：`{文本|.red}` 只给这段文本加类。
- **双空格换行**：连续两个及以上空格渲染为 `<br>`。
- **表格合并**：首列相同文本连续行自动向下合并，其余列相同文本连续格自动向右合并；右侧连续空白格自动并入左侧有文字的格（表头与数据行均适用）。
- **表格列宽**：不做程序分配，由浏览器按内容自动计算（`table-layout: auto`）；仅覆盖 `github-markdown.css` 的 `display: block`，让表格恢复原生布局。

方向合并用独立的 `<` / `>` 单元格占位符，**箭头指向哪一格，箭头格就并入那一格**；箭头格自身的文字与样式被忽略，表头同样支持：

| 写法 | 效果 |
| --- | --- |
| `\| A \| > \| B \|` | `>` 指向右侧的 B，箭头格并入 B，B 向左扩展为 `colspan=2` |
| `\| A \| < \| B \|` | `<` 指向左侧的 A，箭头格并入 A，A 向右扩展为 `colspan=2` |
| `\| A \| > \| > \| B \|` | 两个 `>` 都并入 B，B 向左扩展为 `colspan=3` |
| `\| A \| < \| < \| B \|` | 两个 `<` 都并入 A，A 向右扩展为 `colspan=3` |

## 文档与示例

- [模板使用说明](docs/模板使用说明.md)：字段写法、全部语法、样式类、表格合并、导图、录音与统计规则。
- 示例卡片：[导入包](examples/示例卡片.apkg) · [正面字段](examples/示例卡片.正面.html) · [背面字段](examples/示例卡片.背面.html)，覆盖说明文档列出的所有语法和样式。

## 恢复 / 安装

1. 在 Anki 中新建笔记类型，名称设为 `问答题`，添加两个字段：`正面`、`背面`。
2. 新增卡片模板 `卡片 1`，把 `templates/front.html` 内容粘贴到正面模板，`templates/back.html` 内容粘贴到背面模板。
3. 把 `templates/styling.css` 内容粘贴到笔记类型的「样式」（CSS）框。
4. 将 `assets/` 下 4 个文件复制到 Anki 媒体目录（`collection.media`），**保持文件名不变**。Anki 不会自动同步这些文件，换设备时必须手动复制。背面模板的 `markdown-it-custom.js?v=...` 带版本参数以绕过 Anki WebView 缓存；更新该脚本后需同步递增版本号，否则可能仍加载旧脚本。
5. 桌面 Anki：把 `addon/问答题录音助手` 复制到 Anki 插件目录 `addons21`，重启 Anki。AnkiDroid：开启「允许模板录音」。
6. 首次录音时允许麦克风访问。录音数据保存在浏览器 IndexedDB，**不在 Anki 媒体库中，不随同步迁移**；换设备或清理浏览器数据前请自行备份。
7. 播放器倍速会被记住，默认 1.5 倍；手动调整后写入 IndexedDB 的 `preferences` 键。

## 重新导出

保持 Anki 打开且 AnkiConnect 在 `127.0.0.1:8765` 监听，指定 Anki 媒体目录后运行：

```bash
python tools/export_from_anki.py --media-dir "<你的 collection.media 路径>"
```

也可设置环境变量 `ANKI_MEDIA_DIR` 代替 `--media-dir`；`--model` 可指定其他笔记类型，默认 `问答题`。脚本只读取模板、样式和指定媒体目录中的引用文件，不读取笔记内容、不统计笔记数量、不写入本地路径。

## 自动化测试

`tests/` 里是语法与模板逻辑的回归测试，不需要安装依赖，Node.js 18 及以上即可运行：

```bash
node tests/suite.js       # Markdown 语法与样式标记
node tests/md-source.js   # getMdSource 的列表缩进处理
```

两个脚本失败时都会以非 0 退出码结束，可以直接接在 CI 或提交前检查里。`tests/md-source.js` 不复制模板逻辑：它从 `templates/back.html` 里按括号配平抽出 `getMdSource` 再执行，改模板就会同步被测。

## 文件格式约定

仓库内所有文本文件统一为 **UTF-8 无 BOM + LF 换行 + 文件末尾保留一个换行**，由 `.gitattributes`（`* text=auto eol=lf`）约束；`.apkg` 等二进制文件显式标记为 binary。`tools/export_from_anki.py` 已按 LF 写入，重新导出不会打回 CRLF。

## 引用的开源项目

随项目分发（`assets/`）：

| 项目 | 版本 | 许可 | 上游 |
| --- | --- | --- | --- |
| `github-markdown-css` | 5.9.0 | MIT | https://github.com/sindresorhus/github-markdown-css |
| `markdown-it` | 15.0.3 | MIT | https://github.com/markdown-it/markdown-it |
| `markmap-autoloader.js`（打包产物） | 基于 Markmap 1.1.2 | MIT / ISC | https://github.com/markmap/markmap |

`markmap-autoloader.js` 是把 `@markmap/parse`、`@markmap/view`、`@markmap/render`、`@markmap/core` 及其依赖打包成的单个传统脚本，随项目分发，**运行时不再依赖 jsDelivr**。Anki 的 WebView 不执行 ES module 脚本，因此没有直接使用官方 `@markmap/autoloader` 模块。打包入口见 `tools/markmap-loader-entry.js`。

说明：Markmap 1.x 属于破坏性升级，包改为 `@markmap/*`，且原始 HTML 会被丢弃、段落/表格/代码块改作备注。本模板的 `.markmap` 块本来就是纯 Markdown 文本，因此可直接迁移；代价是节点由官方自动加载器的 Shadow DOM 改为浅层 SVG，以便继续按项目配色控制文字与强调色。白天/夜间通过读取正文颜色自动切换主题令牌，强调色与项目正文配色一致。

完整署名、版权信息与许可证全文见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) 与 `licenses/`。

## 许可

本项目采用**双重许可，二者同时适用**：

- **源码、导出脚本、配套插件**：[Apache License 2.0](LICENSE-APACHE-2.0.txt)。
- **模板内容、CSS、媒体资产**：[CC BY-NC 4.0 署名-非商业性使用 4.0 国际](LICENSE-CC-BY-NC-4.0.txt)。

即：允许署名前提下自由使用、修改、分享，但**不得用于任何商业目的**。商业使用需另行取得作者授权。

随附及运行时加载的第三方开源组件，其署名、版权与许可见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)，许可证全文在 `licenses/`。第三方组件按其各自许可使用，不受上述非商用条款限制。
