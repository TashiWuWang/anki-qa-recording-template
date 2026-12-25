// getMdSource 回归测试（模板层）
// getMdSource 只存在于 templates/back.html 的内联脚本里，这里按括号配平把它抽出来执行，
// 保证测的是模板里的真实代码，而不是复制出来的副本。
//
// 运行：node tests/md-source.js
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const backHtml = fs.readFileSync(path.join(ROOT, 'templates', 'back.html'), 'utf8');
const mdFactory = require(path.join(ROOT, 'assets', 'markdown-it.min.js'));
const ext = require(path.join(ROOT, 'assets', 'markdown-it-custom.js'));

/* 从源码里按名字抽出 function 声明（花括号配平，避免依赖缩进） */
function extractFunction(source, name) {
  const startMatch = new RegExp('function\\s+' + name + '\\s*\\([^)]*\\)\\s*\\{').exec(source);
  if (!startMatch) throw new Error('模板中找不到函数 ' + name);
  let i = startMatch.index + startMatch[0].length;
  let depth = 1;
  while (i < source.length && depth > 0) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    i++;
  }
  if (depth !== 0) throw new Error('函数 ' + name + ' 的花括号不配平');
  return source.slice(startMatch.index, i);
}

const src = extractFunction(backHtml, 'getMdSource');
const getMdSource = new Function('return (' + src + ')')();

const md = mdFactory({ html: true, breaks: true, linkify: true, typographer: false });
md.use(ext);

/** 把 Anki 字段 HTML（一行一个 div）转成渲染结果，压成单行便于断言 */
function renderField(html) {
  return md.render(getMdSource({ innerHTML: html })).trim().replace(/\n/g, ' ');
}

function count(haystack, needle) {
  return haystack.split(needle).length - 1;
}

let pass = 0;
let fail = 0;

function check(name, html, assertions) {
  const out = renderField(html);
  const problems = [];
  for (const [desc, fn] of assertions) {
    if (!fn(out)) problems.push(desc);
  }
  if (problems.length) {
    fail++;
    console.log(`FAIL ${name}  ${problems.join('；')}`);
    console.log('     实际: ' + out.slice(0, 400));
    return;
  }
  pass++;
}

const twoSpaces = '&nbsp;&nbsp;';
const fourSpaces = '&nbsp;&nbsp;&nbsp;&nbsp;';

check('2 空格缩进的无序列表保持嵌套',
  `<div>- 一级</div><div>${twoSpaces}- 二级</div>`,
  [
    ['应有两个 ul（嵌套）', o => count(o, '<ul>') === 2],
    ['二级项应存在', o => o.includes('<li>二级</li>')],
    ['不应变成代码块', o => !o.includes('<pre>')],
  ]);

check('同一字段内三级缩进都保持嵌套',
  `<div>- 一级</div><div>${twoSpaces}- 二级</div><div>${fourSpaces}- 三级</div>`,
  [
    ['应有三个 li', o => count(o, '<li>') === 3],
    ['不应变成代码块', o => !o.includes('<pre>')],
  ]);

check('4 空格缩进的有序子列表压到 3 空格后仍嵌套',
  `<div>1. 一级</div><div>${fourSpaces}1. 二级</div>`,
  [
    ['应有两个 ol（嵌套）', o => count(o, '<ol>') === 2],
    ['不应变成代码块', o => !o.includes('<pre>')],
  ]);

check('2 空格缩进的有序列表按 Markdown 规则成为同级项',
  `<div>1. 一级</div><div>${twoSpaces}1. 二级</div>`,
  [
    ['应为一个 ol', o => count(o, '<ol>') === 1],
    ['应有两个同级 li', o => count(o, '<li>') === 2],
  ]);

check('4 空格缩进的加号列表被识别为嵌套列表',
  `<div>+ 一级</div><div>${fourSpaces}+ 二级</div>`,
  [
    ['应有两个 ul（嵌套）', o => count(o, '<ul>') === 2],
    ['不应出现加号文本', o => !o.includes('+ 一级')],
  ]);

check('4 空格缩进不会把列表压成代码块',
  `<div>- 一级</div><div>${fourSpaces}- 二级</div>`,
  [
    ['不应变成代码块', o => !o.includes('<pre>')],
    ['二级项应存在', o => o.includes('二级')],
  ]);

console.log(`通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail ? 1 : 0);
