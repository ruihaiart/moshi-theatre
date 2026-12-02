#!/usr/bin/env python3
"""把 content/ 编成页面读的 site/data/courses.js、site/data/lessons.js，并把媒体拷到 site/media/。

用法（仓库根目录）：
    python3 tools/build_data.py            # 生成 + 拷贝媒体
    python3 tools/build_data.py --check    # 只检查内容，不写文件

输入：
    content/courses.json                       目录：系列 → 单元 → 课
    content/courses/<lid>/live.mp4             视频（1280×720 起）
    content/courses/<lid>/live.srt             双语字幕：英一行、中一行，片尾 Key words 段保留
    content/courses/<lid>/live.jpg             海报剧照（≥ 1600 宽为佳）
    content/courses/<lid>/live.analysis.json   6 词汇 / 5 知识点 / 6 连读（subtitle_index 是 subs 的 0 基下标）
一课"已制作"= courses.json 里该课有 versions[0]（id 固定 live）。

输出：
    site/data/courses.js   window.COURSES = {series:[...]}，已制作课折成 lid / duration / poster
    site/data/lessons.js   window.LESSONS = {<lid>: {id, video, poster, subs, keywords, knowledge_points, liaisons}}
    site/media/<lid>.mp4 / <lid>.jpg
"""
import argparse, json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
SITE = os.path.join(ROOT, 'site')
TS = re.compile(r'(\d+):(\d\d):(\d\d)[,.](\d{1,3})')


def jpeg_width(p):
    """读 JPEG 的 SOF 宽度（不依赖 PIL）；不是 JPEG 或读不到返回 None。"""
    import struct
    try:
        with open(p, 'rb') as f:
            if f.read(2) != b'\xff\xd8':
                return None
            while True:
                b = f.read(1)
                while b and b != b'\xff':
                    b = f.read(1)
                while b == b'\xff':
                    b = f.read(1)
                if not b:
                    return None
                marker = b[0]
                if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                    f.read(3)
                    _h, w = struct.unpack('>HH', f.read(4))
                    return w
                ln = struct.unpack('>H', f.read(2))[0]
                f.seek(ln - 2, 1)
    except Exception:
        return None


def die(msg):
    print('错误：' + msg, file=sys.stderr)
    sys.exit(1)


def ts(s):
    m = TS.fullmatch(s.strip())
    if not m:
        raise ValueError('时间码格式不对：' + s)
    h, mi, se, ms = m.groups()
    return round(int(h) * 3600 + int(mi) * 60 + int(se) + int(ms.ljust(3, '0')) / 1000, 3)


def parse_srt(path):
    txt = open(path, encoding='utf-8-sig').read().replace('\r\n', '\n').strip()
    subs = []
    for block in re.split(r'\n\s*\n', txt):
        lines = [l for l in block.split('\n') if l.strip() != '']
        if len(lines) < 3:
            raise ValueError(f'{os.path.basename(path)} 有一段字幕不足三行：{lines!r}')
        if '-->' not in lines[1]:
            raise ValueError(f'{os.path.basename(path)} 第 {lines[0]} 段缺时间轴行')
        a, b = [x.strip() for x in lines[1].split('-->')]
        en = lines[2].strip()
        cn = ' '.join(l.strip() for l in lines[3:]).strip()
        subs.append({'i': len(subs) + 1, 's': ts(a), 'e': ts(b), 'en': en, 'cn': cn})
    return subs


def lid_of(version):
    # courses/<lid>/live.mp4 → <lid>
    parts = version['video'].replace('\\', '/').split('/')
    if len(parts) < 2:
        raise ValueError('versions[0].video 应写成 courses/<lid>/live.mp4，现在是 ' + version['video'])
    return parts[-2]


def build(check_only=False):
    cj = os.path.join(CONTENT, 'courses.json')
    if not os.path.exists(cj):
        die('找不到 content/courses.json')
    data = json.load(open(cj, encoding='utf-8'))
    problems = []
    lessons_out = {}
    media_jobs = []
    seen = set()

    for s in data['series']:
        for key in ('id', 'short', 'level', 'title', 'tagline', 'source', 'units', 'lessons'):
            if key not in s:
                problems.append(f'系列 {s.get("id","?")} 缺字段 {key}')
        nums = [l['n'] for l in s['lessons']]
        if nums != sorted(nums) or len(set(nums)) != len(nums):
            problems.append(f'系列 {s["id"]} 的课号不连续或重复')
        covered = set()
        for u in s['units']:
            a, b = u['range']
            covered.update(range(a, b + 1))
        missing = [n for n in nums if n not in covered]
        if missing:
            problems.append(f'系列 {s["id"]} 这些课号不在任何单元 range 里：{missing}')

        new_lessons = []
        for l in s['lessons']:
            l = dict(l)
            versions = l.pop('versions', None)
            if versions:
                v = versions[0]
                try:
                    lid = lid_of(v)
                except ValueError as e:
                    problems.append(str(e)); new_lessons.append(l); continue
                expect = f'{s["id"]}-{int(l["n"]):02d}'
                if lid != expect:
                    problems.append(f'{lid}：目录名应为 {expect}（<系列 id>-<两位课号>）')
                if lid in seen:
                    problems.append(f'{lid} 出现了两次')
                seen.add(lid)
                d = os.path.join(CONTENT, 'courses', lid)
                files = {k: os.path.join(d, 'live.' + ext) for k, ext in
                         (('video', 'mp4'), ('srt', 'srt'), ('poster', 'jpg'), ('analysis', 'analysis.json'))}
                for k, p in files.items():
                    if not os.path.exists(p):
                        problems.append(f'{lid} 缺 {os.path.relpath(p, ROOT)}')
                if any(not os.path.exists(p) for p in files.values()):
                    new_lessons.append(l); continue
                try:
                    subs = parse_srt(files['srt'])
                except ValueError as e:
                    problems.append(str(e)); new_lessons.append(l); continue
                an = json.load(open(files['analysis'], encoding='utf-8'))
                for k, want in (('keywords', 6), ('knowledge_points', 5), ('liaisons', 6)):
                    got = len(an.get(k, []))
                    if got != want:
                        problems.append(f'{lid} 的 {k} 有 {got} 条，约定是 {want} 条')
                for li in an.get('liaisons', []):
                    si = li.get('subtitle_index')
                    if not isinstance(si, int) or not (0 <= si < len(subs)):
                        problems.append(f'{lid} 连读「{li.get("original")}」的 subtitle_index={si} 超出 0..{len(subs)-1}')
                    elif li.get('context_sentence') and li['context_sentence'].strip() != subs[si]['en'].strip():
                        problems.append(f'提醒：{lid} 连读「{li.get("original")}」的 context_sentence 与 subs[{si}] 不完全一致（页面会按包含匹配兜底）')
                key_idx = [i for i, x in enumerate(subs) if re.fullmatch(r'key\s*words\.?', x['en'].strip(), re.I)]
                if not key_idx:
                    problems.append(f'提醒：{lid} 字幕里没有「Key words.」分隔段，全部字幕会被当作对白')
                elif len(key_idx) > 1:
                    problems.append(f'{lid} 字幕里有 {len(key_idx)} 个「Key words.」分隔段，只能有一个')
                else:
                    # 规格 v2 断言 A2：句卡按对白下标找连读，前提是每条连读都落在 Key words 段之前
                    for li in an.get('liaisons', []):
                        si = li.get('subtitle_index')
                        if isinstance(si, int) and si >= key_idx[0]:
                            problems.append(f'{lid} 连读「{li.get("original")}」的 subtitle_index={si} 落在「Key words.」段（下标 {key_idx[0]}）之后，句卡找不到它')
                # 规格 v2 断言 A4：海报宽 ≥ 1600（第 10 节：大图最多放大 1.4×），不足只提醒
                pw = jpeg_width(files['poster'])
                if pw is not None and pw < 1600:
                    problems.append(f'提醒：{lid} 海报宽 {pw} < 1600（规格第 10 节要求 ≥1600，大图最多放大 1.4×）')
                l['lid'] = lid
                l['duration'] = v.get('duration', '')
                l['poster'] = f'media/{lid}.jpg'
                lessons_out[lid] = {
                    'id': lid, 'video': f'media/{lid}.mp4', 'poster': f'media/{lid}.jpg',
                    'subs': subs,
                    'keywords': an.get('keywords', []),
                    'knowledge_points': an.get('knowledge_points', []),
                    'liaisons': an.get('liaisons', []),
                }
                media_jobs.append((files['video'], os.path.join(SITE, 'media', lid + '.mp4')))
                media_jobs.append((files['poster'], os.path.join(SITE, 'media', lid + '.jpg')))
            new_lessons.append(l)
        s['lessons'] = new_lessons

    hard = [p for p in problems if not p.startswith('提醒：')]
    for p in problems:
        print(('  ! ' if not p.startswith('提醒：') else '  · ') + p)
    made = len(lessons_out)
    total = sum(len(s['lessons']) for s in data['series'])
    print(f'目录：{len(data["series"])} 个系列 / {sum(len(s["units"]) for s in data["series"])} 个单元 / {total} 课；已制作 {made} 课：{", ".join(sorted(lessons_out))}')
    if hard:
        die(f'{len(hard)} 个问题，先改内容再重建')
    if check_only:
        print('检查通过（未写文件）')
        return

    os.makedirs(os.path.join(SITE, 'data'), exist_ok=True)
    os.makedirs(os.path.join(SITE, 'media'), exist_ok=True)
    with open(os.path.join(SITE, 'data', 'courses.js'), 'w', encoding='utf-8') as f:
        f.write('window.COURSES=' + json.dumps(data, ensure_ascii=False) + ';\n')
    with open(os.path.join(SITE, 'data', 'lessons.js'), 'w', encoding='utf-8') as f:
        f.write('window.LESSONS=' + json.dumps(lessons_out, ensure_ascii=False) + ';\n')
    copied = 0
    for src, dst in media_jobs:
        if not os.path.exists(dst) or os.path.getsize(dst) != os.path.getsize(src) or os.path.getmtime(dst) < os.path.getmtime(src):
            shutil.copy2(src, dst); copied += 1
    stale = sorted(set(os.listdir(os.path.join(SITE, 'media'))) - {os.path.basename(d) for _, d in media_jobs})
    print(f'已写 site/data/courses.js、site/data/lessons.js；媒体拷贝 {copied} 个，已有 {len(media_jobs)-copied} 个未变' + (f'；site/media 里多出的旧文件：{stale}' if stale else ''))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='只检查内容，不写文件')
    a = ap.parse_args()
    build(check_only=a.check)
