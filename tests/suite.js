// Markdown 渲染回归测试（语法层）
// 直接加载仓库里的 assets/markdown-it.min.js 与 assets/markdown-it-custom.js，
// 参数与 templates/back.html 中创建实例的写法保持一致。
//
// 运行：node tests/suite.js
'use strict';

const path = require('path');
const mdFactory = require(path.join(__dirname, '..', 'assets', 'markdown-it.min.js'));
const ext = require(path.join(__dirname, '..', 'assets', 'markdown-it-custom.js'));

function render(src) {
  const md = mdFactory({ html: true, breaks: true, linkify: true, typographer: false });
  md.use(ext);
  return md.render(src).trim();
}

let pass = 0;
let fail = 0;

/**
 * @param {string} name    用例名
 * @param {string} src     Markdown 源码
 * @param {string[]} expects  必须出现的片段
 * @param {string[]} [rejects] 必须不出现的片段（用于"不留空段落""不越界"这类反向断言）
 */
function check(name, src, expects, rejects) {
  const out = render(src);
  const missing = expects.filter(s => !out.includes(s));
  const unexpected = (rejects || []).filter(s => out.includes(s));
  if (missing.length || unexpected.length) {
    fail++;
    if (missing.length) console.log(`FAIL ${name}  缺少: ${JSON.stringify(missing)}`);
    if (unexpected.length) console.log(`FAIL ${name}  不应出现: ${JSON.stringify(unexpected)}`);
    console.log('     实际: ' + out.replace(/\n/g, ' ').slice(0, 400));
    return;
  }
  pass++;
}

/* ---------------- 基础语法护栏：扩展不能破坏原生 Markdown ---------------- */
check('标题', '# 标题', ['<h1>标题</h1>']);
check('粗斜体与行内代码', '**粗** *斜* `c`', ['<strong>粗</strong>', '<em>斜</em>', '<code>c</code>']);
check('引用', '> 引用', ['<blockquote>', '引用</p>']);
check('双空格换行', 'a  b', ['a<br>b']);

/* ---------------- 表格：解析与单元格样式 ---------------- */
check('基础表格', '| A | B |\n| --- | --- |\n| 1 | 2 |',
  ['<thead><tr><th>A</th><th>B</th></tr></thead>', '<tbody><tr><td>1</td><td>2</td></tr></tbody>']);
check('列对齐', '| A | B | C |\n| :--- | :---: | ---: |\n| 1 | 2 | 3 |',
  ['text-align:left', 'text-align:center', 'text-align:right']);
check('首行必须带竖线', 'A | B\n1 | 2', ['<p>A | B']);
check('后续行首尾竖线可省略', '| A | B |\n| --- | --- |\n1 | 2',
  ['<tbody><tr><td>1</td><td>2</td></tr></tbody>']);
check('单格行并入整行', '| A | B | C |\n| --- | --- | --- |\n| 1 |', ['<td colspan="3">1</td>']);
check('无分隔行按数据行', '| A | B |\n| 1 | 2 |', ['<tbody><tr><td>1</td><td>2</td></tr></tbody>']);
check('单行不是表格', '| A |', ['<p>| A |</p>']);
check('表格单元格双空格换行', '| A |\n| --- |\n| a  b |', ['<td>a<br>b</td>']);

/* ---------------- 表格：自动合并与方向合并 ---------------- */
check('首列向下合并', '| A | B |\n| --- | --- |\n| 同 | 1 |\n| 同 | 2 |', ['<td rowspan="2">同</td>']);
check('同文本向右合并', '| A | B | C |\n| --- | --- | --- |\n| x | y | y |', ['<td colspan="2">y</td>']);
check('右侧空白并入', '| 症 | 心悸 |  |  |\n| --- | --- | --- | --- |\n| a | b |  |  |',
  ['<th colspan="3">心悸</th>', '<td colspan="3">b</td>']);
check('右箭头并入右格', '| A | > | B |\n| --- | --- | --- |\n| 1 | 2 | 3 |',
  ['<td>1</td><td>2</td><td>3</td>', '<th colspan="2">B</th>']);
check('左箭头并入左格', '| A | < | B |\n| --- | --- | --- |\n| 1 | 2 | 3 |', ['<th colspan="2">A</th>']);
check('连续右箭头跨两列', '| A | > | > | B |\n| --- | --- | --- | --- |\n| 1 | 2 | 3 | 4 |',
  ['<th colspan="3">B</th>']);
check('连续左箭头跨两列', '| A | < | < | B |\n| --- | --- | --- | --- |\n| 1 | 2 | 3 | 4 |',
  ['<th colspan="3">A</th>']);
check('箭头跨过空白格', '| A | > |  | B |\n| --- | --- | --- | --- |\n| 1 | 2 | 3 | 4 |',
  ['colspan="3">B</th>']);
check('首列左箭头保留占位', '| < | A | B |\n| --- | --- | --- |\n| 1 | 2 | 3 |',
  ['<th></th><th>A</th><th>B</th>']);

/* ---------------- 样式：行尾写法 ---------------- */
check('单元格行尾 class', '| A | B |\n| --- | --- |\n| c{.zd} | d{.fz} |',
  ['<td class="zd">c</td>', '<td class="fz">d</td>']);
check('单元格连写 class/id', '| A | B |\n| --- | --- |\n| c{.a.b#x} | d |',
  ['<td class="a b" id="x">c</td>']);
check('段落行尾 class', '正文{.red}', ['<p class="red">正文</p>']);
check('段落行尾连写', '正文{.a.b#x}', ['<p class="a b" id="x">正文</p>']);
check('列表项行尾 class', '- 重点 {.zd}\n- 普通', ['<li class="zd">重点</li>']);
check('标题行尾 class', '## 标题{.cw}', ['<h2 class="cw">标题</h2>']);

/* ---------------- 样式：独立样式行 ---------------- */
check('独立样式行作用于上一段', '段落\n\n{.red}\n\n二', ['<p class="red">段落</p>', '<p>二</p>']);
check('独立样式行不留空段落', '段落\n\n{.red #x}', ['<p class="red" id="x">段落</p>'], ['<p></p>']);
check('样式行不越界到列表', '- 一\n- 二\n\n说明\n{.red}\n\n后面',
  ['<li>二</li>', '<p class="red">说明</p>'], ['<li class="red">']);
check('样式行叠加而非覆盖', '段落\n\n{.red}\n\n{.bold}', ['<p class="red bold">段落</p>']);
check('引用后样式行', '> 引用\n\n{.cw}', ['<blockquote class="cw">']);
check('代码块后样式行', '```\ncode\n```\n\n{.red}', ['class="red"'], ['<pre class="red"']);
check('表格后样式行', '| a | b |\n| --- | --- |\n| 1 | 2 |\n\n{.red}', ['<table class="red">']);
check('标题后样式行', '## 标题\n\n{.red #h2}', ['<h2 class="red" id="h2">']);
check('嵌套列表后样式行', '- 一\n  - 二\n\n{.red}', ['<ul class="red">']);
check('列表项内缩进样式行', '- 一\n  {.red}\n- 二', ['<li class="red">一</li>']);
check('孤立的样式行原样保留', '{.red}', ['<p>{.red}</p>']);

/* ---------------- 行内文本类 ---------------- */
check('行内文本类', '{红色|.red}', ['<span class="red">红色</span>']);
check('行内文本类 class+id', '{文字|.blue #s1}', ['<span class="blue" id="s1">文字</span>']);
check('行内文本类省略点号', '{文字|blue}', ['<span class="blue">文字</span>']);

console.log(`通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail ? 1 : 0);
