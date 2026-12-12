# 第三方组件署名与许可

本文件列出本项目随附的第三方开源组件。版权归各自作者所有，按其各自许可使用；这些第三方组件不受本项目 CC BY-NC 4.0 非商用条款约束。许可证全文见 `licenses/`。

## 随项目分发的组件（`assets/`）

| 组件 | 版本 | 版权人 | 许可 | 上游项目 | 许可证全文 |
| --- | --- | --- | --- | --- | --- |
| `github-markdown.css` | 5.9.0 | Sindre Sorhus | MIT | https://github.com/sindresorhus/github-markdown-css | [licenses/github-markdown-css-MIT.txt](licenses/github-markdown-css-MIT.txt) |
| `markdown-it.min.js` | 15.0.3 | Vitaly Puzrin, Alex Kocharin | MIT | https://github.com/markdown-it/markdown-it | [licenses/markdown-it-MIT.txt](licenses/markdown-it-MIT.txt) |
| `markmap-autoloader.js`（打包产物） | 基于 1.1.2 | Gerald (gera2ld) 及 Markmap 贡献者 | MIT / ISC | https://github.com/markmap/markmap | [MIT](licenses/markmap-autoloader-MIT.txt) · [ISC](licenses/d3-ISC.txt) |
| `markdown-it-custom.js` | 随附版本 | 扎西·无妄（本项目作者） | Apache-2.0 + CC BY-NC 4.0 | 本项目随附 | 见根目录两份 `LICENSE-*` |

备注：

- `markdown-it.min.js` 为 UMD 压缩版，来自 `markdown-it@15.0.3/dist/browser/markdown-it.umd.min.js`，已按字节与 SHA-256 精确匹配。
- `markmap-autoloader.js` 由 esbuild 打包 `@markmap/parse`、`@markmap/view`、`@markmap/render`、`@markmap/core` 及其传递依赖生成，入口为 `tools/markmap-loader-entry.js`。打包后为单个传统脚本，不依赖 CDN。
- 入口脚本使用项目配色覆盖 Markmap 主题令牌，并按正文颜色自动切换白天/夜间；节点 SVG 直接插入 `.markmap`，未采用官方自动加载器的 Shadow DOM。
- `markdown-it-custom.js` 文件内未标注上游来源与版权人，暂按本项目许可随附；如后续确认第三方来源，应在此补充署名与许可。

## 许可证文本来源

- MIT / ISC 文本取自各项目官方仓库或 npm 发布包，未经改写。
- 本项目自身的 Apache-2.0 与 CC BY-NC 4.0 全文见根目录 `LICENSE-APACHE-2.0.txt` 与 `LICENSE-CC-BY-NC-4.0.txt`。
