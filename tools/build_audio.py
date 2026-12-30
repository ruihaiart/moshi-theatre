#!/usr/bin/env python3
"""把每节已制作课的英文文本预生成为音频（规格 v2 已定 ⑦：发音改预生成音频，替换 speechSynthesis）。

用法（仓库根目录，macOS）：
    python3 tools/build_audio.py              # 生成缺的 / 文本变了的，跳过没变的
    python3 tools/build_audio.py --force      # 全部重生成
    python3 tools/build_audio.py --voice Samantha --rate 165

输入：content/courses.json + content/courses/<lid>/live.analysis.json + live.srt（与 build_data.py 相同）
输出：site/media/audio/<lid>/
    kw-<n>.m4a     第 n 个词汇（keywords[n].word），n 从 0 起
    li-<n>.m4a     第 n 个连读的原短语（liaisons[n].original）
    lis-<n>.m4a    第 n 个连读所在的整句（liaisons[n].context_sentence）
    sub-<i>.m4a    第 i 条字幕的英文（subs[i].en，Key words 段之前的对白）
    manifest.json  {"voice","rate","items":{"kw-0":{"text","file","sha1"},...}}
页面约定：播放器先按这个路径找文件（存在就播），找不到再退回 speechSynthesis。
引擎：macOS `say`（默认 Samantha，en_US）→ afconvert AAC 48 kbps m4a。只依赖系统自带工具。
"""
import argparse, hashlib, json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
OUT = os.path.join(ROOT, 'site', 'media', 'audio')
KEY = re.compile(r'^key\s*words\.?$', re.I)


def parse_srt(p):
    out = []
    for blk in re.split(r'\n\s*\n', open(p, encoding='utf-8').read().strip()):
        lines = blk.strip().split('\n')
        if len(lines) >= 3:
            out.append(lines[2].strip())
    return out


def collect(lid):
    d = os.path.join(CONTENT, 'courses', lid)
    an = json.load(open(os.path.join(d, 'live.analysis.json'), encoding='utf-8'))
    subs = parse_srt(os.path.join(d, 'live.srt'))
    key = next((i for i, s in enumerate(subs) if KEY.match(s)), len(subs))
    items = {}
    for n, k in enumerate(an.get('keywords', [])):
        items[f'kw-{n}'] = k['word']
    for n, li in enumerate(an.get('liaisons', [])):
        items[f'li-{n}'] = li['original']
        if li.get('context_sentence'):
            items[f'lis-{n}'] = li['context_sentence']
    for i, s in enumerate(subs[:key]):
        items[f'sub-{i}'] = s
    return items


def synth(text, path, voice, rate):
    with tempfile.NamedTemporaryFile(suffix='.aiff', delete=False) as t:
        aiff = t.name
    # 文本经文件传入：字幕可能以 "-" 开头（如第 7 课 "- is an adjective."），直接当参数会被 say 当成选项
    with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8') as t:
        t.write(text); txt = t.name
    try:
        subprocess.run(['say', '-v', voice, '-r', str(rate), '-o', aiff, '-f', txt], check=True)
        subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '48000', aiff, path], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        for f in (aiff, txt):
            try: os.remove(f)
            except OSError: pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voice', default='Samantha')
    ap.add_argument('--rate', type=int, default=165, help='词/分钟，默认 165（比系统默认 175 略慢）')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    if sys.platform != 'darwin':
        sys.exit('只能在 macOS 上运行（依赖 say / afconvert）')
    data = json.load(open(os.path.join(CONTENT, 'courses.json'), encoding='utf-8'))
    lids = []
    for s in data['series']:
        for l in s.get('lessons', []):
            if l.get('versions'):
                # 与 build_data.py 同一规则：courses/<lid>/live.mp4 → <lid>
                lids.append(l['versions'][0]['video'].replace('\\', '/').split('/')[-2])
    total_new = total_skip = 0
    for lid in lids:
        items = collect(lid)
        od = os.path.join(OUT, lid)
        os.makedirs(od, exist_ok=True)
        mp = os.path.join(od, 'manifest.json')
        old = json.load(open(mp, encoding='utf-8')) if os.path.exists(mp) else {}
        same_cfg = old.get('voice') == a.voice and old.get('rate') == a.rate
        man = {'voice': a.voice, 'rate': a.rate, 'items': {}}
        for key, text in items.items():
            sha = hashlib.sha1(text.encode('utf-8')).hexdigest()[:12]
            fn = key + '.m4a'
            path = os.path.join(od, fn)
            prev = (old.get('items') or {}).get(key)
            if not a.force and same_cfg and prev and prev.get('sha1') == sha and os.path.exists(path):
                total_skip += 1
            else:
                synth(text, path, a.voice, a.rate)
                total_new += 1
            man['items'][key] = {'text': text, 'file': fn, 'sha1': sha}
        # 清掉不再需要的旧文件
        keep = {v['file'] for v in man['items'].values()} | {'manifest.json'}
        for fn in os.listdir(od):
            if fn not in keep:
                os.remove(os.path.join(od, fn))
        json.dump(man, open(mp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        size = sum(os.path.getsize(os.path.join(od, f)) for f in os.listdir(od))
        print(f'{lid}: {len(items)} 段（词汇 {sum(k.startswith("kw-") for k in items)} / 连读 {sum(k.startswith("li-") for k in items)} / 整句 {sum(k.startswith("lis-") for k in items)} / 字幕 {sum(k.startswith("sub-") for k in items)}），{size/1024:.0f} KB')
    print(f'生成 {total_new} 个，跳过 {total_skip} 个；输出 site/media/audio/')


if __name__ == '__main__':
    main()
