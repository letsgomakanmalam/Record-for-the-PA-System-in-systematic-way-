# PA Team Notes

A note for tonight's PA team: **who does what** for the songs, LCD, lights and sound.

中文说明在下面。

## What it does

- **Tonight page.** A set up step, 4 to 6 songs, and a pack up step. For each one, every person sees their own job.
- **Songs.** Type the song name, choose slow, medium or fast, and how it feels. The jobs for LCD, lights and sound are filled in. Everyone can change their own part and press Ready.
- **I am.** Press your position, and your job comes first on your phone.
- **Start this song.** Every phone and PC goes to that song.
- **Helpers.** Lumens to lux, how loud to set the speakers, a frequency spectrum that says what is wrong with the sound, and analog electronics sums.
- **Report.** Fill in what happened after the show, then send it on WhatsApp or save it.
- **English and Chinese.** The button is at the top.

It is a note. It does not switch real lights or the mixer by itself.

## Open it on your PC (Windows)

1. Download this folder: green **Code** button, then **Download ZIP**. Unzip it.
2. Open `START-WINDOWS.bat`. If it says Python is missing, install Python from python.org, tick **Add python.exe to PATH**, and open the file again.
3. If Windows asks about the firewall, allow **Private networks**.
4. The page opens by itself. Press the green dot at the top to see the QR codes for the phones on the same Wi-Fi.

On Mac or Linux run `./start-mac-linux.sh`.

PowerPoint files are turned into pages with PowerPoint or LibreOffice on that PC. Animations in the slides are not kept.

## Your data

Everything you type stays in the `data` folder on the PC. It is never sent to GitHub. Copy that folder to make a backup.

## Folders

| Folder or file | What is in it |
|---|---|
| `index.html`, `css/`, `js/` | The page |
| `js/words-zh.js` | The Chinese words. Change the right side to change a phrase |
| `js/calc.js` | All the formulas |
| `blender/` | The code that builds the 3D parts in Blender, and the finished models |
| `models/` | The same 3D parts, ready for the page |
| `server.py` | The small PC program that shares the page with the phones |
| `vendor/`, `fonts/` | three.js and QR code (MIT), PDF.js (Apache 2.0), fonts (OFL) |

## 中文

这是给今晚 PA 团队的笔记：**谁做什么**（歌曲、LCD、灯光、音响）。

1. 按绿色的 **Code**，再按 **Download ZIP**，然后解压。
2. 打开 `START-WINDOWS.bat`。如果没有 Python，请先从 python.org 安装，并勾选 **Add python.exe to PATH**。
3. 页面会自动打开。按上面的绿点，手机连同一个 Wi-Fi 后扫码就能加入。
4. 上面的 **中文** 按钮可以换语言。

这是笔记，不会自己开关真的灯或混音台。你输入的内容只存在电脑的 `data` 文件夹。
