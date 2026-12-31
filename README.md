# PA Team Notes

A note for the PA team of a church or a show: **who does what** for the songs, LCD, lights and sound.

**Website: https://letsgomakanmalam.github.io/Record-for-the-PA-System-in-systematic-way-/**

中文说明在下面。

![The Today page: a 3D picture of the hall, and one card for each person](docs/page.jpg)

## What it does

- **Today page.** A set up step, 4 to 6 songs, the sermon, and a pack up step. For each one, every person sees their own job. Press the date to write the note for another day, like next Sunday.
- **Church service or show.** On the Times page, choose what it is. In a church the LCD job is the song words and Bible verses, the lights move slowly, and there is a sermon step.
- **A Bible verse for every day.** The loading screen shows a different verse on each of the 366 dates, in English or Chinese.
- **Songs.** Type the song name, choose slow, medium or fast, and how it feels. The jobs for LCD, lights and sound are filled in. Everyone can change their own part and press Ready.
- **I am.** Press your position, and your job comes first on your phone. The picture shows the hall from behind your own chair.
- **The hall in 3D.** It shows how each song should look: light colour, movement, haze, LCD and singers. Press Seat, Stage, Side or Singer to look from another place, and drag to turn.
- **Start this song.** Every phone and PC goes to that song.
- **Helpers.** Lumens to lux, how loud to set the speakers, a frequency spectrum that says what is wrong with the sound, and analog electronics sums.
- **Report.** Fill in what happened afterwards, then send it on WhatsApp or save it.
- **English and Chinese.** The button is at the top.

It is a note. It does not switch real lights or the mixer by itself.

![Glass icons made in Blender](docs/icons.jpg)

**The team:** the Monkey King (孙悟空, from the old story *Journey to the West*) looks after the LCD, Kelip the firefly the lights, and the DJ the sound. They sit at the desk in the 3D picture too. All three were drawn for this page.

## The picture has ten levels

![Level 0 beside level 9, and all ten levels](docs/levels.jpg)

Open **Picture level** under the hall, or press the keys 0 to 9. **Compare 0 and 9** puts both in one picture. **Measure the speed** counts the pictures a second at every level on your own phone or PC. If a device is slow, the page makes the picture smaller by itself.

## Use it as a website

Open the website above on any phone or PC. In Chrome on Android, press the three dots and **Add to Home screen** to keep it like an app.

- The website keeps the note on **each phone by itself**. To give it to your team, press **Send on WhatsApp**. The message has a link that opens the whole note on their phone. After a change, send it again.
- Everybody with the link can read the note inside it, so do not put private things in it.
- Files for the LCD stay on the device where you chose them.
- For live sharing between phones, use the PC program below.

To turn the website on or off: repository **Settings**, **Pages**, **Deploy from a branch**, branch `main`, folder `/ (root)`.

## Open it on your PC (Windows)

1. Download this folder: green **Code** button, then **Download ZIP**. Unzip it.
2. Open `START-WINDOWS.bat`. If it says Python is missing, install Python from python.org, tick **Add python.exe to PATH**, and open the file again.
3. If Windows asks about the firewall, allow **Private networks**.
4. The page opens by itself. Press the green dot at the top to see the QR codes for the phones on the same Wi-Fi.

On Mac or Linux run `./start-mac-linux.sh`.

PowerPoint files are turned into pages with PowerPoint or LibreOffice on that PC. Animations in the slides are not kept.

## Your data

With the PC program, everything you type stays in the `data` folder on the PC. Copy that folder to make a backup. On the website it stays in your own browser. Nothing you type is sent to GitHub.

## Folders

| Folder or file | What is in it |
|---|---|
| `index.html`, `css/`, `js/` | The page |
| `js/words-zh.js` | The Chinese words. Change the right side to change a phrase |
| `js/calc.js` | All the formulas |
| `js/verses/` | The Bible verses, one file for each month and one line for each date. English: Berean Standard Bible. Chinese: 和合本. Both are in the public domain |
| `blender/` | The code that builds the hall, the DNA and the icons in Blender. Finished models are in `blender/out/` |
| `models/`, `img/` | The same 3D parts and icons, ready for the page |
| `unity/` | The same hall for Unity 6. See `unity/README.md`. Not opened in Unity yet, so it may need a small fix |
| `server.py` | The small PC program that shares the page with the phones |
| `vendor/`, `fonts/` | three.js and QR code (MIT), PDF.js (Apache 2.0), fonts (OFL) |

## 中文

这是给教会或演出 PA 团队的笔记：**谁做什么**（歌曲、LCD、灯光、音响）。

**网站：**https://letsgomakanmalam.github.io/Record-for-the-PA-System-in-systematic-way-/

- 用手机打开网站就能写笔记。按上面的日期，可以写别的日子，例如下个主日。
- 网站把笔记存在每台手机里。按 **WhatsApp 发送**，队友打开链接就有完整的笔记。改了以后要再发一次。
- 在“时间”页可以选教会崇拜或演出。教会崇拜有讲道这一步，LCD 的任务是歌词和经文。
- 加载画面每天有不同的经文（和合本），366 天都不一样。
- 团队角色：孙悟空负责 LCD，萤火虫 Kelip 负责灯光，DJ 负责音响。3D 会场里也看得到他们。

### 在电脑上用（每台手机实时同步）

1. 按绿色的 **Code**，再按 **Download ZIP**，然后解压。
2. 打开 `START-WINDOWS.bat`。如果没有 Python，请先从 python.org 安装，并勾选 **Add python.exe to PATH**。
3. 页面会自动打开。按上面的绿点，手机连同一个 Wi-Fi 后扫码就能加入。
4. 上面的 **中文** 按钮可以换语言。
5. 选一首歌，3D 会场会显示这首歌的灯光、动作和 LCD。按观众席、舞台、侧面或歌手，可以换位置看。
6. `unity/` 是同一个会场的 Unity 版本，还没有在 Unity 里打开试过，说明在 `unity/README.md`。

这是笔记，不会自己开关真的灯或混音台。你输入的内容只存在电脑的 `data` 文件夹。
