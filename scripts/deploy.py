#!/usr/bin/env python3
"""Triển khai bản build (dist) vào thư mục đích trong repo quan-ly-tien-do (beta/ hoặc gốc).
Giữ tệp mã (assets/) của 2 bản trước để tab đang mở bản cũ vẫn tải được phần lazy; xóa tệp cũ hơn.
Dùng: deploy.py <dist> <đích: beta|main>"""
import sys, os, re, shutil, subprocess, json
dist, target = sys.argv[1], sys.argv[2]
repo = '/home/claude/quan-ly-tien-do'
dst = os.path.join(repo, 'beta') if target == 'beta' else repo
rel = 'beta/' if target == 'beta' else ''
def assets_of(sw):
    m = re.search(r'const ASSETS = (\[.*?\]);', sw, re.S); return set(x.split('/')[-1] for x in json.loads(m.group(1))) if m else set()
# danh sách tệp mã của 2 bản trước (theo sw.js trong lịch sử git)
keep = set()
log = subprocess.run(['git', '-C', repo, 'log', '--format=%h', '-n', '2', '--', rel + 'sw.js'], capture_output=True, text=True).stdout.split()
for h in log:
    sw = subprocess.run(['git', '-C', repo, 'show', f'{h}:{rel}sw.js'], capture_output=True, text=True).stdout
    keep |= assets_of(sw)
    # tệp mã chính của bản đó tham chiếu tới những tệp nào (kể cả tệp 3D không nằm trong danh sách tải sẵn)
    html = subprocess.run(['git', '-C', repo, 'show', f'{h}:{rel}index.html'], capture_output=True, text=True).stdout
    for ix in re.findall(r'assets/(index-[\w-]+\.js)', html):
        js = subprocess.run(['git', '-C', repo, 'show', f'{h}:{rel}assets/{ix}'], capture_output=True, text=True).stdout
        keep |= {ix} | set(re.findall(r'\./([\w-]+\.(?:js|css))', js))
new = set(os.listdir(os.path.join(dist, 'assets')))
os.makedirs(os.path.join(dst, 'assets'), exist_ok=True)
removed = 0
for f in os.listdir(os.path.join(dst, 'assets')):
    if f not in new and f not in keep: os.remove(os.path.join(dst, 'assets', f)); removed += 1
for f in os.listdir(dist):
    s = os.path.join(dist, f)
    if f == 'assets':
        for a in os.listdir(s): shutil.copy2(os.path.join(s, a), os.path.join(dst, 'assets', a))
    elif os.path.isdir(s): shutil.copytree(s, os.path.join(dst, f), dirs_exist_ok=True)
    else: shutil.copy2(s, os.path.join(dst, f))
print(f'{target}: {len(new)} tệp mới, giữ {len(keep - new)} tệp bản trước, xóa {removed} tệp cũ')
