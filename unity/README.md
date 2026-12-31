# The hall in Unity

The same hall as on the page, made from the same Blender models. In Unity you can walk through the ten picture levels, change the camera and make better films or pictures of the show.

**Please note:** these scripts were checked for spelling and types, but they have not been opened in Unity yet. If Unity shows a red error, copy the text and ask for a fix.

## How to open it

1. In Unity Hub press **New project**, choose the template **Universal 3D** (Unity 6 or newer), and create it.
2. Copy the folder `Assets/PATeam` from here into the `Assets` folder of the new project. Wait until Unity has loaded it.
3. In the menu at the top choose **PA Team, Build the hall**. It makes the scene `Assets/PATeam/Hall.unity`.
4. Press **Play**.

| Key | What it does |
|---|---|
| 0 to 9 | Picture level, from plain blocks to film look |
| Left, right | Song before, next song |
| S | Room lights on, set up |
| V | Look from another place |
| F | Count the pictures a second at every level (the list also goes to the Console) |
| P | Save level 0 and level 9 as two pictures, to lay side by side |

## Your own songs

Start the PC program (`START-WINDOWS.bat`) on the same PC and add the songs on the page. Unity reads them from `http://localhost:8080/api/hall` two times a second and shows the song that is playing. Without the PC program it shows five examples.

If the PC program uses another port, change the address on the object **PA hall**, part **Hall Link**.

## The ten levels

0 plain blocks, 1 real shapes, 2 wood, cloth and metal, 3 light and shadow, 4 haze in the beams, 5 low fog on the stage, 6 shiny floor, 7 dust and confetti, 8 camera with weight and motion blur, 9 film look. The dice are always the same, so every level shows the same people in the same seats.

Too slow? First lower the shadow size in the URP settings, then the number of people in `Editor/BuildHall.cs`, then the fog rate.

---

# Unity 里的会场（中文）

和网页上一样的会场，用同样的 Blender 模型。

**注意：** 这些脚本检查过写法，但还没有在 Unity 里打开过。如果出现红色错误，请把文字复制下来，再请人修改。

1. 在 Unity Hub 按 **New project**，选 **Universal 3D** 模板（Unity 6 或更新）。
2. 把这里的 `Assets/PATeam` 文件夹复制到新项目的 `Assets` 里，等 Unity 载入。
3. 上方菜单选 **PA Team, Build the hall**。
4. 按 **Play**。

按键：0 到 9 是画面等级；左右键换歌；S 开会场灯；V 换位置看；F 测量每个等级的速度；P 存下等级 0 和等级 9 两张图。

想看自己的歌：在同一台电脑打开 PC 程序（`START-WINDOWS.bat`），在网页加歌，Unity 会自动读取。
