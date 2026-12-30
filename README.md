# 默识 · 剧场（新英语学习平台）

默识内容重起的一条新设计线，方向 A「剧场」。静态站，学习进度存在浏览器本地（`localStorage` 键 `moshi.theatre.v1`），与现有的默识盈虚项目完全分开。

- 线上：https://ruihaiart.github.io/moshi-theatre/
- 设计规格 v1：https://cdn1.genspark.ai/user-upload-image/admin/design/specs/english-platform-20261201/spec-r1/index.html
- 原型定稿 v3.1（本仓库 r0 的来源）：https://cdn1.genspark.ai/user-upload-image/admin/design/specs/english-platform-20261201/r4/A/index.html

## 目录

```
content/                 内容源（只改这里）
  courses.json           目录：系列 → 单元 → 课；已制作的课带 versions[0]
  courses/<lid>/         每节已制作的课四个文件：live.mp4 / live.srt / live.jpg / live.analysis.json
site/                    网站本体（GitHub Pages 发布的就是这个目录）
  index.html             首页        course.html  课程页
  lesson.html            学习页      me.html      我的
  assets/                tokens.css / app.css / mobile.css / 标识
  js/                    shared.js（状态、浮层、弹窗）/ lesson.js（六步学习页）
  data/                  courses.js / lessons.js —— 由脚本生成，不要手改
  media/                 <lid>.mp4 / <lid>.jpg —— 由脚本从 content/ 拷来，不要手改
tools/build_data.py      content/ → site/data + site/media
.github/workflows/       推到 main 自动重建数据并发布到 GitHub Pages
```

## 新加一集（Harry 的日常流程）

1. 在 `content/courses/` 下建目录 `<系列id>-<两位课号>/`，例如 `lle1-03/`，放四个文件：
   - `live.mp4` —— 1280×720 起的真人短剧
   - `live.srt` —— 双语字幕：每段英文一行、中文一行；片尾的「Key words.」段保留
   - `live.jpg` —— 海报剧照（≥ 1600 宽为佳，最低 1280）
   - `live.analysis.json` —— `keywords`（6）/ `knowledge_points`（5）/ `liaisons`（6）；连读的 `subtitle_index` 是字幕数组的 0 基下标
2. 在 `content/courses.json` 里找到这一课，加上：
   ```json
   "versions": [{"id": "live", "label": "", "video": "courses/lle1-03/live.mp4", "srt": "courses/lle1-03/live.srt",
                 "poster": "courses/lle1-03/live.jpg", "analysis": "courses/lle1-03/live.analysis.json", "duration": "1:02"}]
   ```
3. 检查并重建：
   ```bash
   python3 tools/build_data.py --check   # 只报问题
   python3 tools/build_data.py           # 生成 data/*.js，拷贝媒体
   ```
4. 提交并推送到 `main`，两三分钟后线上更新（Actions 里能看到进度）。

新加一个系列：在 `courses.json` 的 `series` 里加一条（`id` / `short` / `level` / `title` / `tagline` / `source` / `units` / `lessons`），字段含义见设计规格第 9 节。

## 本地预览

```bash
cd site && python3 -m http.server 8000
# 打开 http://localhost:8000/
```
（直接双击 index.html 用 file:// 打开，视频预取会被浏览器拦住，要用上面这种方式。）

## 版本

- r0（2026-12-02）：原型 v3.1 原样上线 + 内容构建脚本 + 自动发布。
- 2026-12-30：Level 1 第 3–5 集上线（第 1 单元「初来乍到」五集齐）；人物表 `content/cast/` 加入 Marsha 和 Anna 的两套换装。

## 发音音频（预生成，规格 v2 已定 ⑦）
词汇、连读短语、连读所在整句和每条对白字幕的英文，都用 macOS 自带语音预先生成为 m4a，页面不再依赖浏览器的 speechSynthesis（找不到文件时才退回）。

```
python3 tools/build_audio.py            # 生成缺的 / 文本变了的，没变的跳过（约 1 秒一段）
python3 tools/build_audio.py --force    # 全部重生成；--voice Samantha --rate 165 可改
```

输出在 `site/media/audio/<lid>/`：`kw-<n>.m4a`（第 n 个词汇）、`li-<n>.m4a`（第 n 个连读的原短语）、`lis-<n>.m4a`（该连读所在整句）、`sub-<i>.m4a`（第 i 条对白字幕），下标与 `data/lessons.js` 里的数组一致；`manifest.json` 记录每段文本与文件名。新加一集后跑一次即可，和 `build_data.py` 一样是生成物，不要手改。
