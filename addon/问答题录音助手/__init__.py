# -*- coding: utf-8 -*-
"""问答题录音助手 —— 问答题模板的配套插件。

用途：让桌面 Anki 的卡片模板能够使用麦克风。
桌面 Anki 的 QtWebEngine 默认不回答卡片的 getUserMedia 请求，
导致模板录音按钮点击后永久挂起。本插件目前提供两项能力：
1. 给卡片页面注入 window.ankiMicrophone = true，供模板检测；
2. 对 Anki 本地媒体服务器发起的音频请求直接授权（摄像头一律拒绝）。

本插件不录音、不存储、不联网。后续新增功能请写在文件末尾的
「扩展区」中，并统一使用中文注释与中文提示文案。
"""
from __future__ import annotations

from aqt import gui_hooks, mw

try:
    from aqt.qt import QWebEnginePermission
except ImportError:  # 旧版 Qt
    QWebEnginePermission = None

FLAGS_JS = "window.ankiMicrophone = true; window.__qaRecAddon = true;"


def _find_web(context):
    """从 webview_will_set_content 的 context 中找出卡片 WebView。

    不同 Anki 版本/界面传入的对象不同：Reviewer、Previewer、Browser、
    CardLayout 都覆盖到，避免只认 Previewer 时权限请求仍被挂起。
    """
    level = [context]
    for _ in range(4):
        nxt = []
        for obj in level:
            if obj is None:
                continue
            for attr in ("web", "_web", "preview_web", "_previewer", "previewer"):
                value = getattr(obj, attr, None)
                if value is None:
                    continue
                page = getattr(value, "page", None)
                if callable(page):
                    return value
                nxt.append(value)
        level = nxt
    return None


def _local_card(origin):
    """只授权 Anki 自身媒体服务器的页面，其他来源不插手。"""
    try:
        port = mw.mediaServer.getPort()
    except Exception:
        return False
    return (
        origin.scheme() == "http"
        and origin.host() in ("127.0.0.1", "localhost")
        and origin.port() == port
    )


def _permission_kind(permission):
    """把 Qt 的权限类型归成 audio / camera；其他类型返回 None（不插手）。"""
    types = QWebEnginePermission.PermissionType
    mapping = {}
    for name, kind in (
        ("MediaAudioCapture", "audio"),
        ("MediaVideoCapture", "camera"),
        ("MediaAudioVideoCapture", "camera"),
    ):
        value = getattr(types, name, None)
        if value is not None:
            mapping[value] = kind
    return mapping.get(permission.permissionType())


def _on_permission(web, permission):
    try:
        kind = _permission_kind(permission)
        if kind is None or not _local_card(permission.origin()):
            return
        if kind == "audio":
            permission.grant()
        else:
            permission.deny()
    except Exception as error:
        print("问答题录音助手：", error)


def _on_feature(web, origin, feature):
    from aqt.qt import QWebEnginePage

    features = getattr(QWebEnginePage, "Feature", QWebEnginePage)
    policy = getattr(QWebEnginePage, "PermissionPolicy", QWebEnginePage)
    kind = {
        getattr(features, "MediaAudioCapture", None): "audio",
        getattr(features, "MediaVideoCapture", None): "camera",
        getattr(features, "MediaAudioVideoCapture", None): "camera",
    }.get(feature)
    if kind is None or not _local_card(origin):
        return
    try:
        web.page().setFeaturePermission(
            origin,
            feature,
            policy.PermissionGrantedByUser if kind == "audio" else policy.PermissionDeniedByUser,
        )
    except Exception as error:
        print("问答题录音助手：", error)


def _wire(web):
    page = web.page()
    if page is None or getattr(page, "_qa_rec_wired", False):
        return
    page._qa_rec_wired = True
    if QWebEnginePermission is not None and hasattr(page, "permissionRequested"):
        page.permissionRequested.connect(lambda permission, w=web: _on_permission(w, permission))
    else:
        page.featurePermissionRequested.connect(lambda origin, feature, w=web: _on_feature(w, origin, feature))


def _on_set_content(web_content, context):
    web_content.head += "<script>" + FLAGS_JS + "</script>"
    web = _find_web(context)
    if web is not None:
        _wire(web)


gui_hooks.webview_will_set_content.append(_on_set_content)


# ==================== 扩展区 ====================
# 后续需要插件实现的功能，统一写在这里：
# 1. 注册新的 gui_hooks 回调（函数名、注释、提示文案一律用中文）；
# 2. 若需要给模板注入新的检测标志，追加到上面的 FLAGS_JS；
# 3. 若需要新的权限类型，扩展 _on_permission 与 _on_feature；
# 4. 所有面向用户的输出使用中文，禁止出现英文提示文案。
