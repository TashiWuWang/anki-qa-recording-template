"""从 Anki 导出指定笔记类型的模板、CSS 与媒体引用。

运行前提：Anki 已启动且 AnkiConnect 监听 127.0.0.1:8765。
仅使用 Python 标准库。导出目录为本脚本的上级目录。
媒体目录必须通过 --media-dir 或环境变量 ANKI_MEDIA_DIR 指定。
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def anki(action, url, params=None):
    """调用 AnkiConnect，返回 result 字段。"""
    payload = json.dumps(
        {"action": action, "version": 6, "params": params or {}},
        ensure_ascii=False,
    ).encode("utf-8")
    req = urllib.request.Request(
        url, data=payload, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=15) as response:
        data = json.load(response)
    if data.get("error"):
        raise RuntimeError(f"AnkiConnect {action} 失败：{data['error']}")
    return data.get("result")


def sha256(path):
    """计算文件 SHA-256，用于校验导出一致性。"""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(65536), b""):
            digest.update(block)
    return digest.hexdigest()


def write_text_lf(path, text):
    """按 LF 换行、UTF-8 无 BOM 写入文本，避免 Windows 下写出 CRLF。"""
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)


def main():
    """导出模板、样式和被引用的媒体文件，并生成清单。"""
    parser = argparse.ArgumentParser(description="从 Anki 导出卡片模板与媒体引用")
    parser.add_argument(
        "--media-dir",
        default=os.environ.get("ANKI_MEDIA_DIR"),
        help="Anki 媒体目录（collection.media），也可用 ANKI_MEDIA_DIR 指定",
    )
    parser.add_argument("--model", default="问答题", help="笔记类型名称")
    parser.add_argument(
        "--anki-url", default="http://127.0.0.1:8765", help="AnkiConnect 地址"
    )
    args = parser.parse_args()
    if not args.media_dir:
        parser.error("必须用 --media-dir 或 ANKI_MEDIA_DIR 指定 Anki 媒体目录")
    media_dir = Path(args.media_dir).expanduser()
    if not media_dir.is_dir():
        parser.error(f"媒体目录不存在：{media_dir}")

    templates = anki("modelTemplates", args.anki_url, {"modelName": args.model})
    styling = anki("modelStyling", args.anki_url, {"modelName": args.model})
    fields = anki("modelFieldNames", args.anki_url, {"modelName": args.model})

    if len(templates) != 1:
        raise RuntimeError(f"预期 1 张卡片，实际 {len(templates)} 张：{list(templates)}")
    card_name = next(iter(templates))
    front = templates[card_name]["Front"]
    back = templates[card_name]["Back"]
    css = styling["css"]

    template_dir = ROOT / "templates"
    template_dir.mkdir(parents=True, exist_ok=True)
    write_text_lf(template_dir / "front.html", front)
    write_text_lf(template_dir / "back.html", back)
    write_text_lf(template_dir / "styling.css", css)

    sources = {"front.html": front, "back.html": back, "styling.css": css}
    # 同时识别静态 src/href 与模板里的动态 loadScript/loadCss 调用。
    media_ext = r"(?:css|js|png|jpe?g|gif|svg|webp|mp3|wav|ogg|webm|mp4)"
    pattern = re.compile(
        r"""(?:src|href)\s*=\s*["']([^"']+?\."""
        + media_ext
        + r"""(?:\?[^"']*)?)["']"""
        + r"""|(?<![A-Za-z0-9_-])url\(\s*["']?([^)'"]+)["']?\s*\)"""
        + r"""|\bload(?:Script|Css)\s*\(\s*["']([^"']+?\."""
        + media_ext
        + r"""(?:\?[^"']*)?)["']""",
        re.IGNORECASE,
    )
    refs = {}
    for source, text in sources.items():
        for match in pattern.finditer(text):
            raw = match.group(1) or match.group(2) or match.group(3)
            name = Path(raw.split("?")[0]).name
            refs.setdefault(name, []).append(source)

    assets_dir = ROOT / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)
    manifest = []
    for name in sorted(refs):
        source_file = media_dir / name
        if not source_file.is_file():
            print(f"警告：媒体目录中找不到 {name}，已跳过")
            continue
        shutil.copy2(source_file, assets_dir / name)
        copied = assets_dir / name
        manifest.append(
            {
                "filename": name,
                "referenced_in": sorted(set(refs[name])),
                "size_bytes": copied.stat().st_size,
                "sha256": sha256(copied),
            }
        )

    write_text_lf(
        ROOT / "media-references.json",
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
    )
    write_text_lf(
        ROOT / "model-info.json",
        json.dumps(
            {
                "model_name": args.model,
                "card_name": card_name,
                "fields": fields,
                "templates": {
                    "front": "templates/front.html",
                    "back": "templates/back.html",
                    "css": "templates/styling.css",
                },
                "media_manifest": "media-references.json",
                "source": "AnkiConnect / modelTemplates + modelStyling",
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
    )
    print(f"笔记类型：{args.model}，字段：{fields}")
    print(f"媒体引用：{len(manifest)} 个文件已复制")
    for item in manifest:
        print(f"  {item['filename']} <- {', '.join(item['referenced_in'])}")


if __name__ == "__main__":
    main()
