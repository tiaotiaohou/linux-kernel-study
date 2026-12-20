# -*- coding: utf-8 -*-
"""抓取真实的 VS Code 窗口截图与终端窗口截图（开发过程证据）。

用法：
  python tests/make-process-screenshots.py vscode <窗口标题关键字> <输出文件>
  python tests/make-process-screenshots.py capture <窗口标题关键字> <输出文件>
"""
import ctypes
import os
import sys
import time

from ctypes import wintypes
from PIL import ImageGrab

ctypes.windll.shcore.SetProcessDpiAwareness(2)
user32 = ctypes.windll.user32


def visible_windows():
    result = []

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def callback(hwnd, lparam):
        if user32.IsWindowVisible(hwnd):
            buf = ctypes.create_unicode_buffer(512)
            user32.GetWindowTextW(hwnd, buf, 512)
            title = buf.value.strip()
            if title:
                result.append((hwnd, title))
        return True

    user32.EnumWindows(callback, 0)
    return result


def find_window(keyword):
    windows = visible_windows()
    for hwnd, title in windows:
        if keyword in title:
            return hwnd, title
    raise SystemExit("找不到窗口: %s\n当前窗口: %s" % (keyword, [t for _, t in windows]))


def trim_bottom(img):
    """裁掉控制台窗口下方大段空黑，保留标题栏与内容。"""
    gray = img.convert("L")
    width, height = gray.size
    pixels = gray.load()
    last = 0
    for y in range(height - 1, -1, -1):
        for x in range(0, width, 2):
            if pixels[x, y] > 70:
                last = y
                break
        if last:
            break
    return img.crop((0, 0, width, min(height, last + 26)))


def capture(keyword, outfile, maximize=False, trim=False):
    hwnd, title = find_window(keyword)
    user32.ShowWindow(hwnd, 3 if maximize else 9)  # SW_MAXIMIZE / SW_RESTORE
    user32.SetForegroundWindow(hwnd)
    time.sleep(0.8)
    rect = wintypes.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(rect))
    left, top = max(rect.left, 0), max(rect.top, 0)
    right, bottom = rect.right, rect.bottom
    img = ImageGrab.grab(bbox=(left, top, right, bottom))
    # 去掉窗口底部的系统任务栏，避免带入与项目无关的个人内容。
    if img.height > 80:
        img = img.crop((0, 0, img.width, img.height - 55))
    if trim:
        img = trim_bottom(img)
    os.makedirs(os.path.dirname(outfile) or ".", exist_ok=True)
    img.save(outfile)
    print("saved", outfile, img.size, "title:", title)


def close_all(keyword):
    closed = 0
    for hwnd, title in visible_windows():
        if keyword in title:
            user32.PostMessageW(hwnd, 0x0010, 0, 0)  # WM_CLOSE
            closed += 1
    print("closed", closed, "windows:", keyword)


if __name__ == "__main__":
    if sys.argv[1] == "close":
        close_all(sys.argv[2])
        raise SystemExit(0)
    mode, keyword, outfile = sys.argv[1], sys.argv[2], sys.argv[3]
    maximize = "max" in sys.argv[4:]
    trim = "trim" in sys.argv[4:]
    if mode not in ("vscode", "capture"):
        raise SystemExit("mode 只能是 vscode 或 capture")
    # 等窗口完成绘制后再抓
    time.sleep(1.5)
    capture(keyword, outfile, maximize, trim)
