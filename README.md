# 幻影忍者城市三维街景

这是五套幻影忍者城市街景的逐件三维网页项目。网页使用 Three.js，在浏览器中直接加载内嵌模型，不需要本地服务器。

## 当前入口

- [五套街景合并网页](./五套街景-逐件版.html)
- [70620 城市](./70620-逐件版.html)
- [70657 码头](./70657-逐件版.html)
- [71741 花园](./71741-逐件版.html)
- [71799 集市](./71799-逐件版.html)
- [71837 工坊](./71837-逐件版.html)
- [人仔展示区](./figures-逐件版.html)

打开仓库根目录时，`index.html` 会自动进入五套街景合并网页。

## 总体计划与进度

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| 1 | 寻找并导入五套可用数字模型 | 已完成 |
| 2 | 生成五套逐件网页并保留独立零件 | 已完成 |
| 3 | 自定义拖动拼接并按底板边沿对齐 | 已完成基础版本 |
| 4 | 清理贴纸、按编号裁切并依据说明书恢复位置 | 五套已完成 |
| 5 | 房间和建筑模块拆装 | 五套已接入，城市帽子和寿司台归属已修正 |
| 6 | 码头机关交互和动作组编辑 | 当前版本已固化首轮交互，后续以备份 JSON 继续增加 |
| 7 | 城市、花园、集市、工坊机关交互 | 待继续设计 |
| 8 | 第一人称和第三人称自由切换 | 待开发 |
| 9 | 关闭开发编辑器，只保留玩家交互控件 | 最终发布前处理 |

## 当前交互

- 左键点击模块或机关进行交互
- 按住滚轮键旋转观察视角
- 滚轮缩放，缩放中心跟随鼠标位置
- 右键拖动平移视图
- 双击左键回到全景，并恢复所有模块和机关的初始状态
- 城市、花园、集市和工坊支持模块拆装
- 码头页面支持机关动作组、动作顺序、平移过程动画、旋转限制、无级调节和零件高亮

## 码头机关备份

当前机关备份保存在 [doc/70657 码头/70657-动作组配置27.json](./doc/70657%20码头/70657-动作组配置27.json)。后续新增机关时直接更新这个备份文件即可。全部机关设计完成后，再将最新备份固化到网页中。

当前备份包含 27 个动作组，网页中已经固化的版本包含 25 个动作组。备份文件作为后续机关设计的主记录，避免每次开发都重新手工描述零件关系。等全部机关设计完成后，再把最新备份整体固化到网页中。

## 模型来源

| 套装 | 当前采用的数字模型 | 作者或来源 | 发布时间信息 |
| --- | --- | --- | --- |
| 70620 城市 | Stephan 的 LXF | Stephan，BrickSafe 账号 `stephan3321` | 原帖时间为 2017 年 9 月 9 日 |
| 70657 码头 | MOCS.APP 的 LXF | MOCS.APP，原始署名未核实 | 网页标注实体套装年份为 2018 年，数字文件未给出可靠发布日期 |
| 71741 花园 | andromalin 的 Studio 文件 | andromalin | Rebrickable 原帖时间为 2025 年 11 月 20 日 |
| 71799 集市 | andromalin 的 Studio 文件 | andromalin | Rebrickable 原帖时间为 2025 年 12 月 7 日 |
| 71837 工坊 | andromalin 的 Studio 文件 | andromalin | Rebrickable 原帖时间为 2025 年 11 月 23 日 |

模型输入、贴纸映射、模块清单和 Three.js 依赖都保存在 `model-lab`。五套官方说明书保存在 `doc`。

## 重新生成网页

当前 HTML 已经可以直接使用。修改模型或贴纸后，在项目根目录执行以下命令。

```powershell
python model-lab/convert.py
python model-lab/district.py 70620 70657 71741 71799 71837
python model-lab/figures.py
python model-lab/gallery.py
```

只修改模块拆装或动作组时，可以只重新打包对应页面，然后再生成五套合并网页。

```powershell
python -c "import sys; sys.path.insert(0, 'model-lab'); from district import package; package('70657')"
python model-lab/gallery.py
```

## 目录说明

- `doc` 保存五套说明书和码头机关 JSON 备份
- `model-lab` 保存模型输入、贴纸资料、生成脚本、模块配置和 Three.js
- `tests` 保存离线页面和几何交互检查脚本
- 根目录 HTML 是当前可直接打开的成品
- 临时截图、核对页、缓存和压缩包不纳入项目

## 远端开发仓库

`github-pages` 子目录就是当前 GitHub 开发仓库。它同时保存源代码、参考资料、测试脚本和当前生成的 HTML，方便继续开发和回滚版本。

仓库中的主要目录如下：

- `model-lab` 保存模型输入、贴纸资料、生成脚本、模块配置和 Three.js
- `doc` 保存五套说明书和码头机关 JSON 备份
- `tests` 保存离线页面和几何交互检查脚本
- 根目录 HTML 是当前可直接打开的成品

打开仓库根目录时，`index.html` 会进入五套街景合并网页。GitHub Pages 也从这个仓库的 `main` 分支根目录发布，因此提交后的 HTML 可以直接在线访问。

临时截图、核对页、缓存和压缩包不纳入远端项目。说明书 PDF 和完整零件库压缩包体积较大，继续保留在本地根目录，不上传到 GitHub。网页生成所需的模型、贴纸、配置和脚本仍保存在 `model-lab`。

## 重新生成网页

在仓库根目录执行以下命令可以重新生成当前页面：

```powershell
python model-lab/convert.py
python model-lab/district.py 70620 70657 71741 71799 71837
python model-lab/figures.py
python model-lab/gallery.py
```

只修改模块拆装或动作组时，可以只重新打包对应页面，然后再生成五套合并网页：

```powershell
python -c "import sys; sys.path.insert(0, 'model-lab'); from district import package; package('70657')"
python model-lab/gallery.py
```

