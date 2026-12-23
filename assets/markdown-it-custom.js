/**
 * markdown-it-custom-extension
 *  - custom-style / table-merge / text-class / double-space-br
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof exports === 'object') {
    exports.markdownitCustomExtension = factory();
  } else {
    root.markdownitCustomExtension = factory();
  }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var styleLineReg = /^\{\s*((?:#[\w-]+|\.[\w-]+)(?:\s+[#.][\w-]+)*)\s*\}$/;

  var styleParser = {
    parse: function (line) {
      var m = line.match(styleLineReg);
      if (!m) return null;
      var cls = [], id = '';
      m[1].trim().split(/\s+/).forEach(function (p) {
        if (p[0] === '.') cls.push(p.slice(1));
        else if (p[0] === '#') id = p.slice(1);
      });
      return { class: cls.join(' '), id: id };
    }
  };

  function createRegistry(md) {
    var registry = {};
    function register(ext, options) {
      var name = ext.name;
      if (!name) throw new Error('扩展名不能为空');
      if (registry[name]) throw new Error('扩展已存在: ' + name);
      if (ext.coreRule) md.core.ruler.after('block', 'core_' + name, ext.coreRule);
      if (ext.blockRule) md.block.ruler.before('table', 'ext_' + name, ext.blockRule);
      if (ext.inlineRule) md.inline.ruler.before('emphasis', 'inline_' + name, ext.inlineRule);
      if (ext.renderRule) {
        md.renderer.rules[ext.renderRule.name] = function (t, i, o, e, s) {
          return ext.renderRule.fn.call(md, t, i, o, e, s);
        };
      }
      if (typeof ext.init === 'function') ext.init(md, options);
      registry[name] = ext;
    }
    return { register: register, registry: registry };
  }

  /* ---------------- double-space-br ----------------
   * 把「连续 2 个及以上空格」渲染成 <br>，作用于所有 inline 元素：
   * 段落、标题、列表项、加粗/斜体文本、引用等。
   * 实现：在 core 链的 inline 步骤之后遍历所有 inline token，
   * 将其 text 子节点按 / {2,}/ 切分，中间插入 br token。
   * 注意：必须在 'inline' 之后注册，此时 token.children 才已解析完成。 */
  var doubleSpaceBr = {
    name: 'double-space-br',
    init: function (md) {
      md.core.ruler.after('inline', 'core_double_space_br', function (state) {
        var Token = state.Token;
        var tokens = state.tokens;
        for (var i = 0; i < tokens.length; i++) {
          var token = tokens[i];
          if (token.type !== 'inline' || !token.children || !token.children.length) continue;
          var children = token.children;
          var newChildren = [];
          for (var j = 0; j < children.length; j++) {
            var tok = children[j];
            if (tok.type === 'text' && tok.content && / {2,}/.test(tok.content)) {
              var parts = tok.content.split(/ {2,}/);
              for (var k = 0; k < parts.length; k++) {
                if (parts[k] !== '') {
                  var t = new Token('text', '', 0);
                  t.content = parts[k];
                  newChildren.push(t);
                }
                if (k < parts.length - 1) {
                  newChildren.push(new Token('br', 'br', 0));
                }
              }
            } else {
              newChildren.push(tok);
            }
          }
          token.children = newChildren;
        }
      });
    }
  };

  /* ---------------- table-merge ---------------- */
  var tableMerge = {
    name: 'table-merge',
    blockRule: function (state, startLine, endLine, silent) {
      var first = state.src.slice(state.bMarks[startLine], state.eMarks[startLine]);
      if (!/^\s*\|/.test(first)) return false;

      var nextLine = startLine, lines = [];
      for (; nextLine < endLine; nextLine++) {
        var text = state.src.slice(state.bMarks[nextLine], state.eMarks[nextLine]);
        if (text.trim() === '') break; // 空行 = 表格结束
        if (text.indexOf('|') === -1) break;
        lines.push(text);
      }
      if (lines.length < 2) return false;
      if (silent) return true;

      var token = state.push('tm', 'table', 0);
      token.map = [startLine, nextLine];
      token.content = lines.join('\n');
      state.line = nextLine;
      return true;
    },
    renderRule: {
      name: 'tm',
      fn: function (tokens, idx, options, env) {
        var md = this;
        var token = tokens[idx];

        function renderCell(text) {
          var s = String(text == null ? '' : text);
          // 按连续两个及以上空格切成多段，逐段渲染后再用 <br> 拼接。
          // 直接把空格替换成 <br> 会被 renderInline 转义成 &lt;br&gt;，换行失效。
          return s.split(/ {2,}/).map(function (part) {
            return md.renderInline(part.trim(), env);
          }).join('<br>');
        }

        // 【新增】从单元格文本中提取 {} 样式标记（沿用 custom-style 语法：
        //   {.class} / {#id} / {.a .b#c} 等），把 class/id 上提到 <td>/<th>，
        // 并返回去掉标记后的纯文本。无标记时原样返回。
        var cellStyleReg = /\{\s*((?:#[\w-]+|\.[\w-]+)(?:\s*[#.][\w-]+)*)\s*\}/g;
        function extractCellStyle(text) {
          var s = String(text == null ? '' : text);
          var cls = [], id = '';
          s = s.replace(cellStyleReg, function (whole, inner) {
            inner.trim().split(/\s+/).forEach(function (p) {
              if (p[0] === '.') cls.push(p.slice(1));
              else if (p[0] === '#') id = p.slice(1);
            });
            return '';
          });
          return { text: s, class: cls.join(' '), id: id };
        }

        // 只在第二行识别标准分隔行；其余行一律是数据，避免误删含 "-" 的内容行。
        var aligns = [];
        var bodyLines = token.content.split('\n').filter(function (line, idx) {
          var s = line.trim();
          if (idx !== 1) return true;
          if (!/^\|?[\s:|-]+\|?$/.test(s) || !/-+/.test(s)) return true;
          aligns = s.replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) {
            c = c.trim();
            if (/^:.*:$/.test(c)) return 'center';
            if (/:$/.test(c)) return 'right';
            if (/^:/.test(c)) return 'left';
            return '';
          });
          return false;
        });
        function alignStyle(i) {
          return aligns[i] ? ' style="text-align:' + aligns[i] + '"' : '';
        }

        // 行首/行尾的 | 可省略；统一补齐到最大列数，避免后续单元格越界。
        function splitRow(line) {
          var s = line.trim();
          if (s.charAt(0) === '|') s = s.slice(1);
          if (s.charAt(s.length - 1) === '|') s = s.slice(0, -1);
          return s.split('|').map(function (c) { return c.trim(); });
        }
        var rows = bodyLines.map(splitRow);
        if (!rows.length) return '';
        var cols = 0;
        rows.forEach(function (r) { if (r.length > cols) cols = r.length; });
        rows.forEach(function (r) { while (r.length < cols) r.push(''); });

        /* 方向合并语法（箭头格自身文字与样式忽略）：
         *   箭头指向哪一侧，箭头格就并入那一侧最近的普通格：
         *   > 指向右：该格并入右侧格，右侧格向左扩展（colspan 增加）
         *   < 指向左：该格并入左侧格，左侧格向右扩展（colspan 增加）
         * 连续箭头可一次跨多列，例如 A|>|>|B 得到 B 的 colspan=3，A|<|<|B 得到 A 的 colspan=3。
         * left/right 分别记录宿主向左、向右吞并的列数，避免跨方向偏移错误。 */
        function parseCell(raw) {
          var st = extractCellStyle(raw);
          var text = st.text.trim();
          var arrow = '';
          if (text === '>' || text === '<' || text === '&gt;' || text === '&lt;') {
            arrow = text === '&gt;' ? '>' : (text === '&lt;' ? '<' : text);
            text = '';
          }
          return { text: text, arrow: arrow, cls: st.class, id: st.id, left: 0, right: 0, rowspan: 1 };
        }
        var table = rows.map(function (row) { return row.map(parseCell); });

        // 显式方向合并：箭头指向哪一侧，就并入那一侧最近的普通格（跳过中间箭头与空格）。
        for (var ri = 0; ri < table.length; ri++) {
          for (var ci = 0; ci < cols; ci++) {
            var cell = table[ri][ci];
            if (!cell.arrow || cell.consumed) continue;
            var dir = cell.arrow === '>' ? 1 : -1;
            var t = ci + dir;
            while (t >= 0 && t < cols && (table[ri][t].arrow || !table[ri][t].text)) t += dir;
            if (t < 0 || t >= cols || table[ri][t].arrow) continue;
            var host = table[ri][t];
            var count = 0;
            for (var k = ci; k !== t; k += dir) {
              if (!table[ri][k].consumed) { table[ri][k].consumed = true; count++; }
            }
            if (dir > 0) host.left += count;
            else host.right += count;
          }
        }

        // 自动合并：第一列同文本向下，其余列同文本向右；空格与箭头格不参与。
        for (var ar = 1; ar < table.length; ar++) {
          for (var ac = 0; ac < cols; ac++) {
            var a = table[ar][ac];
            if (a.consumed || !a.text) continue;
            if (ac === 0) {
              while (ar + a.rowspan < table.length) {
                var d = table[ar + a.rowspan][ac];
                if (d.consumed || d.text !== a.text) break;
                d.consumed = true;
                a.rowspan++;
              }
            } else {
              while (ac + a.right + 1 < cols) {
                var rt = table[ar][ac + a.right + 1];
                if (rt.consumed || rt.text !== a.text) break;
                rt.consumed = true;
                a.right++;
              }
            }
          }
        }

        /* 右侧空白列自动合并：每行有文字的格吞并其右侧连续空白格，
         * 表头与数据行一致；显式箭头与同文本合并优先，已消费的格不参与。
         * 起点为 rc + 1 + host.right（跳过宿主自身与已向右吞并的列）。
         * 例：| 共同症状 | 心悸… | | | -> <td>共同症状</td><td colspan="4">心悸…</td> */
        for (var rr = 0; rr < table.length; rr++) {
          for (var rc = 0; rc < cols; rc++) {
            var host = table[rr][rc];
            if (host.consumed || host.arrow || !host.text) continue;
            var right = rc + 1 + host.right;
            while (right < cols) {
              var blank = table[rr][right];
              if (blank.consumed || blank.arrow || blank.text) break;
              blank.consumed = true;
              host.right++;
              right++;
            }
          }
        }

        function cellAttrs(cell, i, tag) {
          var a = alignStyle(i);
          var span = 1 + cell.left + cell.right;
          if (span > 1) a += ' colspan="' + span + '"';
          if (cell.rowspan > 1) a += ' rowspan="' + cell.rowspan + '"';
          if (cell.cls) a += ' class="' + cell.cls + '"';
          if (cell.id) a += ' id="' + cell.id + '"';
          return '<' + tag + a + '>';
        }

        var html = [];
        var tableAttr = '';
        if (token.attrs) {
          token.attrs.forEach(function (a) { tableAttr += ' ' + a[0] + '="' + a[1] + '"'; });
        }
        html.push('<table' + tableAttr + '>');
        html.push('<thead><tr>');
        for (var hc = 0; hc < cols; hc++) {
          var h = table[0][hc];
          if (h.consumed) continue;
          html.push(cellAttrs(h, hc, 'th') + renderCell(h.text) + '</th>');
        }
        html.push('</tr></thead>');
        html.push('<tbody>');
        for (var br = 1; br < table.length; br++) {
          html.push('<tr>');
          for (var bc = 0; bc < cols; bc++) {
            var b = table[br][bc];
            if (b.consumed) continue;
            html.push(cellAttrs(b, bc, 'td') + renderCell(b.text) + '</td>');
          }
          html.push('</tr>');
        }
        html.push('</tbody></table>');
        return html.join('');
      }
    }
  };

  /* ---------------- custom-style ---------------- */
  var customStyle = {
    name: 'custom-style',
    init: function (md) { md.styleParser = styleParser; },
    coreRule: function (state) {
      var tokens = state.tokens;
      var inlineStyleReg = /\s*\{\s*((?:#[\w-]+|\.[\w-]+)(?:\s+[#.][\w-]+)*)\s*\}$/;

      for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i];
        if (token.type !== 'inline' || !token.content) continue;

        var m = token.content.match(inlineStyleReg);
        if (m) {
          var cls = [], id = '';
          m[1].trim().split(/\s+/).forEach(function (p) {
            if (p[0] === '.') cls.push(p.slice(1));
            if (p[0] === '#') id = p.slice(1);
          });
          token.content = token.content.replace(inlineStyleReg, '');

          var j = i - 1, target = null;
          while (j >= 0) {
            var t = tokens[j];
            if (t.type === 'list_item_open') { target = t; break; }
            if (t.type === 'paragraph_open') target = t;
            if (/_open$/.test(t.type) && !target) target = t;
            j--;
          }
          if (target) {
            if (cls.length) target.attrSet('class', cls.join(' '));
            if (id) target.attrSet('id', id);
          }
          continue;
        }

        if (token.content.trim().match(styleLineReg)) {
          if (i > 0 && i < tokens.length - 1 &&
              tokens[i - 1].type === 'paragraph_open' &&
              tokens[i + 1].type === 'paragraph_close') {
            var style = styleParser.parse(token.content.trim());
            if (style) {
              var k = i - 2;
              while (k >= 0) {
                var tk = tokens[k];
                if (tk.type === 'paragraph_close' || tk.type === 'inline' || tk.type === 'paragraph_open') {
                  k--; continue;
                }
                if (tk.type === 'code_block' || tk.type === 'hr' || tk.type === 'tm' ||
                    tk.type === 'table_open' || /_open$/.test(tk.type)) {
                  break;
                }
                if (/_close$/.test(tk.type)) { k--; continue; }
                k--;
              }
              if (k >= 0) {
                if (style.class) tokens[k].attrSet('class', style.class);
                if (style.id) tokens[k].attrSet('id', style.id);
                tokens.splice(i - 1, 3);
                i -= 2;
              }
            }
          }
        }
      }
    }
  };

  /* ---------------- text-class ---------------- */
  var textClass = {
    name: 'text-class',
    init: function (md) {
      md.inline.ruler.before('emphasis', 'text_class', function (state, silent) {
        var start = state.pos;
        var src = state.src;
        if (src.charCodeAt(start) !== 0x7B) return false;
        var end = src.indexOf('}', start + 1);
        if (end === -1) return false;
        var inner = src.slice(start + 1, end);
        var pipe = inner.lastIndexOf('|');
        if (pipe <= 0) return false;
        var text = inner.slice(0, pipe);
        if (!text) return false;
        var rawCls = inner.slice(pipe + 1).trim();
        if (!rawCls) return false;

        var classes = [], id = '';
        rawCls.split(/\s+/).forEach(function (p) {
          if (!p) return;
          if (p[0] === '#') id = p.slice(1);
          else if (p[0] === '.') classes.push(p.slice(1));
          else classes.push(p);
        });
        if (!classes.length && !id) return false;
        if (silent) return true;

        var oldMax = state.posMax;
        var openToken = state.push('text_class_open', 'span', 1);
        if (classes.length) openToken.attrSet('class', classes.join(' '));
        if (id) openToken.attrSet('id', id);

        state.pos = start + 1;
        state.posMax = start + 1 + text.length;
        state.md.inline.tokenize(state);
        state.posMax = oldMax;
        state.push('text_class_close', 'span', -1);
        state.pos = end + 1;
        return true;
      });
    }
  };

  /* ---------------- factory ---------------- */
  function markdownitCustomExtension(md, options) {
    options = options || {};
    var reg = createRegistry(md);
    reg.register(customStyle);
    reg.register(tableMerge);
    reg.register(textClass);
    reg.register(doubleSpaceBr);
    (options.extensions || []).forEach(function (ext) {
      reg.register(ext, options[ext.name]);
    });
    md.customExtensionRegistry = reg;
    return md;
  }

  return markdownitCustomExtension;
});
