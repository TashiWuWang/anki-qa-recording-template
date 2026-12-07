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

        // 先从分隔行解析列对齐（:--- 左 / ---: 右 / :---: 居中）
        var aligns = [];
        token.content.split('\n').some(function (line) {
          var s = line.trim();
          if (!/^\|?[\s:|-]+\|?\s*$/.test(s) || !/-+/.test(s)) return false;
          aligns = s.split('|').slice(1, -1).map(function (c) {
            c = c.trim();
            if (/^:.*:$/.test(c)) return 'center';
            if (/:$/.test(c)) return 'right';
            if (/^:/.test(c)) return 'left';
            return '';
          });
          return true;
        });
        function alignStyle(i) {
          return aligns[i] ? ' style="text-align:' + aligns[i] + '"' : '';
        }

        var rows = token.content.split('\n').filter(function (line) {
          return !/^\|?\s*:?-+:?\s*\|/.test(line);
        }).map(function (line) {
          return line.split('|').slice(1, -1).map(function (c) { return c.trim(); });
        });

        if (!rows.length) return '';
        var cols = rows[0].length;
        rows.forEach(function (r) { while (r.length < cols) r.push(''); });

        var merged = [];
        for (var i = 0; i < rows.length; i++) {
          merged.push(new Array(cols).fill(false));
        }

        var html = [];
        var tableAttr = '';
        if (token.attrs) {
          token.attrs.forEach(function (a) { tableAttr += ' ' + a[0] + '="' + a[1] + '"'; });
        }
        html.push('<table' + tableAttr + '>');
        html.push('<thead><tr>');
        for (var c = 0; c < cols; c++) {
          var thStyle = extractCellStyle(rows[0][c]);
          var thAttr = alignStyle(c);
          if (thStyle.class) thAttr += ' class="' + thStyle.class + '"';
          if (thStyle.id) thAttr += ' id="' + thStyle.id + '"';
          html.push('<th' + thAttr + '>' + renderCell(thStyle.text) + '</th>');
        }
        html.push('</tr></thead>');
        html.push('<tbody>');
        for (var r = 1; r < rows.length; r++) {
          html.push('<tr>');
          for (var c2 = 0; c2 < cols; c2++) {
            if (merged[r][c2]) continue;
            var cellStyle = extractCellStyle(rows[r][c2]);
            var cellText = cellStyle.text;
            var rowspan = 1, colspan = 1;
            if (cellText !== '') {
              if (c2 === 0) {
                while (r + rowspan < rows.length && !merged[r + rowspan][c2]) {
                  var d = extractCellStyle(rows[r + rowspan][c2]).text;
                  if (d !== cellText && d !== '') break;
                  merged[r + rowspan][c2] = true;
                  rowspan++;
                }
              } else {
                while (c2 + colspan < cols && !merged[r][c2 + colspan]) {
                  var rt = extractCellStyle(rows[r][c2 + colspan]).text;
                  if (rt !== cellText && rt !== '') break;
                  merged[r][c2 + colspan] = true;
                  colspan++;
                }
              }
              var attrs = alignStyle(c2);
              if (colspan > 1) attrs += ' colspan="' + colspan + '"';
              if (rowspan > 1) attrs += ' rowspan="' + rowspan + '"';
              if (cellStyle.class) attrs += ' class="' + cellStyle.class + '"';
              if (cellStyle.id) attrs += ' id="' + cellStyle.id + '"';
              html.push('<td' + attrs + '>' + renderCell(cellText) + '</td>');
            } else {
              html.push('<td' + alignStyle(c2) + '></td>');
            }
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
