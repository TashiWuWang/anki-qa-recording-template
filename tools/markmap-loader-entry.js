// Anki 专用 Markmap 1.x 加载器：传统脚本，直接生成浅层 SVG，便于主题控制。
import { parse } from '@markmap/parse';
import { Markmap } from '@markmap/view';
import { classicTheme, configureTheme } from '@markmap/render';

const LIGHT_COLORS = ['#a3312b', '#866011', '#2f6b4f', '#2b5f8a', '#6b4f8a', '#8a5a2b'];
const DARK_COLORS = ['#d96b61', '#c2a04e', '#5fad84', '#68a4cf', '#9b86c4', '#d3a05f'];

function isNight() {
  let color = '';
  try {
    color = getComputedStyle(document.body || document.documentElement).color || '';
  } catch (e) {}
  const rgb = color.match(/\d+/g);
  if (!rgb || rgb.length < 3) return false;
  const lum = 0.2126 * +rgb[0] + 0.7152 * +rgb[1] + 0.0722 * +rgb[2];
  return lum > 140;
}

function dedent(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const widths = lines.filter((line) => line.trim()).map((line) => /^[ \t]*/.exec(line)[0].length);
  const indent = widths.length ? Math.min(...widths) : 0;
  return lines.map((line) => line.slice(indent)).join('\n');
}

function makeTheme(dark) {
  const base = configureTheme(classicTheme, {
    color: dark ? DARK_COLORS : LIGHT_COLORS,
  }).theme;
  return {
    ...base,
    tokens: {
      ...base.tokens,
      'mm-text': dark ? '#d6d3cc' : '#262520',
      'mm-bg': dark ? '#181c20' : '#fbfaf7',
      'mm-link': dark ? '#78b3dc' : '#2b5f8a',
    },
    darkTokens: {
      ...(base.darkTokens || {}),
      'mm-text': '#d6d3cc',
      'mm-bg': '#181c20',
      'mm-link': '#78b3dc',
    },
  };
}

function render(el) {
  if (el.dataset.mmRendered === '1') return;
  el.dataset.mmRendered = '1';
  const source = dedent(el.textContent || '');
  if (!source.trim()) return;

  const { root } = parse(source);
  const dark = isNight();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.replaceChildren(svg);

  const mm = Markmap.create(svg, root, {
    theme: makeTheme(dark),
    colorScheme: dark ? 'dark' : 'light',
  });
  mm.fit();
  el.__ankiMarkmap = mm;
  el.__ankiMarkmapDark = dark;
}

function renderAll() {
  document.querySelectorAll('.markmap').forEach(render);
}

window.ankiMarkmap = { renderAll, isNight };
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', renderAll);
} else {
  renderAll();
}
