#!/usr/bin/env python3
"""PA Team Notes: the PC program.

Run it on the PC that is joined to the LCD, the lights and the mixer:

    python server.py

It opens the control page, lets phones on the same Wi-Fi join with a QR code, keeps the files and
records in the "data" folder, and sends your settings to real equipment:

    moving heads   DMX through an Art-Net box, a USB DMX Pro, or a simple USB-DMX cable
    room lights    web switches (Shelly, Tasmota and similar) or a DMX relay pack
    mixer          Behringer X32 / X Air and Midas M32 / MR over the network

Only Python 3.8 or newer is needed. The USB-DMX choices also need: pip install pyserial
"""
import argparse, ctypes, hmac, ipaddress, json, math, mimetypes, os, queue, re, secrets, shutil
import socket, struct, subprocess, sys, threading, time, urllib.error, urllib.parse, urllib.request, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'data'
FILES = DATA / 'files'
WINDOWS = os.name == 'nt'
MAX_FILE = 1024 ** 3                       # 1 GB for one file
PATH_OK = re.compile(r'^(state|plan|files|log|records|songs|team)/[A-Za-z0-9_.-]{1,80}$')


# ------------------------------------------------------------------ saved data

def merge(a, b):
    """Same rule as the page: objects join, everything else is replaced."""
    out = dict(a) if isinstance(a, dict) else {}
    for k, v in b.items():
        out[k] = merge(out.get(k), v) if isinstance(v, dict) else v
    return out


def read_json(path, fallback):
    try:
        return json.loads(path.read_text('utf-8'))
    except (OSError, ValueError):
        return fallback


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=1), 'utf-8')
    os.replace(tmp, path)                  # never leaves a half-written file


class Store:
    def __init__(self):
        self.lock = threading.RLock()
        self.docs = read_json(DATA / 'state.json', {})
        self.clients = []
        self.dirty = threading.Event()
        threading.Thread(target=self._saver, daemon=True).start()

    def _saver(self):
        while True:
            self.dirty.wait()
            time.sleep(0.4)                # several quick changes become one save
            self.dirty.clear()
            with self.lock:
                copy = json.loads(json.dumps(self.docs))
            write_json(DATA / 'state.json', copy)

    def get(self, path):
        with self.lock:
            return self.docs.get(path) or {}

    def hall(self):
        """Tonight's songs and their lights as one short list. The Unity hall reads this."""
        day = time.strftime('%Y-%m-%d', time.localtime(time.time() - 5 * 3600))      # a night lasts until 5 in the morning, as on the page
        with self.lock:
            docs = json.loads(json.dumps(self.docs))
        team = docs.get('team/' + day) or {}
        found = sorted(((k[6:], v) for k, v in docs.items() if k.startswith('songs/') and v and v.get('day') == day), key=lambda e: (e[1].get('n') or 0, e[1].get('t') or 0))
        bpm = {'slow': 70, 'mid': 100, 'fast': 130}
        songs = []
        for _, s in found:
            light, sound = s.get('light') or {}, s.get('sound') or {}
            songs.append({'title': str(s.get('title', '')), 'singer': str(s.get('by', '')), 'mood': str(s.get('mood', 'calm')), 'color': str(light.get('color', 'White')),
                          'rgb': [round(v / 255, 3) for v in COLORS.get(light.get('color'), COLORS['White'])], 'move': str(light.get('move', 'still')), 'gobo': str(light.get('gobo') or 'Open'),
                          'dim': float(light.get('dim') or 0), 'speed': float(light.get('speed') or 0), 'bpm': bpm.get(s.get('tempo'), 100), 'mics': int(sound.get('mics') or 0)})
        heads = [h for h in (docs.get('state/heads') or {}).values() if h]
        return {'now': next((i for i, (k, _) in enumerate(found) if k == team.get('now')), -1), 'heads': len(heads) if len(heads) > 2 else 4, 'songs': songs,
                'people': [str((team.get(p) or {}).get('who', '')) for p in ('song', 'lcd', 'light', 'sound')]}

    def write(self, op, path, data=None):
        with self.lock:
            if op == 'delete':
                self.docs.pop(path, None)
                new = None
            else:
                new = merge(self.docs.get(path, {}), data) if op == 'merge' else data
                self.docs[path] = new
            self.tell('doc', {'path': path, 'data': new})
        self.dirty.set()

    def tell(self, event, data):
        line = f'event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n'.encode()
        with self.lock:
            for q in list(self.clients):
                try:
                    q.put_nowait(line)
                except queue.Full:
                    self.clients.remove(q)  # that phone went away

    def join(self):
        q = queue.Queue(maxsize=2000)
        with self.lock:
            q.put(f'event: all\ndata: {json.dumps(self.docs, ensure_ascii=False)}\n\n'.encode())
            self.clients.append(q)
        return q

    def leave(self, q):
        with self.lock:
            if q in self.clients:
                self.clients.remove(q)


# ------------------------------------------------------------------ equipment

HEAD_MAP = {'pan': 1, 'panfine': 2, 'tilt': 3, 'tiltfine': 4, 'dim': 6, 'shutter': 7, 'color': 8, 'gobo': 9, 'red': 0, 'green': 0, 'blue': 0, 'white': 0}
CONFIG = {
    'dmx': {
        'out': 'off', 'ip': '255.255.255.255', 'universe': 0, 'port': 'COM3',
        'heads': {
            'h1': {'start': 1, 'map': HEAD_MAP, 'flipPan': False, 'flipTilt': False},
            **{f'h{n}': {'start': 1 + 16 * (n - 1), 'map': HEAD_MAP, 'flipPan': False, 'flipTilt': False} for n in range(2, 7)},
        },
        'open': 255, 'strobeFrom': 16, 'strobeTo': 240,
        'wheel': {'White': 0, 'Red': 10, 'Yellow': 20, 'Green': 30, 'Cyan': 40, 'Blue': 50, 'Purple': 60, 'Pink': 70},
        'gobos': {'Open': 0, 'Dots': 10, 'Star': 20, 'Bars': 30, 'Swirl': 40},
    },
    'room': {z: {'kind': 'off', 'on': '', 'off': '', 'ch': 0} for z in 'abcdefgh'},
    'mixer': {'kind': 'off', 'ip': '', 'map': {'m1': 1, 'm2': 2, 'm3': 3, 'pc': 5}},
    'ai': {'use': 'auto', 'model': ''},
}
COLORS = {'White': (255, 255, 255), 'Red': (255, 48, 48), 'Amber': (255, 150, 40), 'Yellow': (255, 214, 50), 'Green': (52, 230, 104),
          'Cyan': (50, 226, 255), 'Blue': (70, 110, 255), 'Purple': (172, 80, 255), 'Pink': (255, 90, 190)}


def clamp(v, a, b):
    return max(a, min(b, v))


def pose(h, t, shift=0.0):
    """Where a head points now, with its movement. Same sums as pose() in js/calc.js."""
    a, r = math.radians(h.get('pan') or 0), (h.get('tilt') or 0) / 90
    x, y = r * math.sin(a), r * math.cos(a)
    move = h.get('move') or 'still'
    if move != 'still':
        w = t * (0.25 + h.get('speed', 40) / 100 * 2.4) + shift
        s = h.get('size', 50) / 100 * 0.6
        if move == 'sweep':
            x += s * math.sin(w)
        elif move == 'nod':
            y += s * math.sin(w)
        elif move == 'circle':
            x, y = x + s * math.cos(w), y + s * math.sin(w)
        elif move == 'eight':
            x, y = x + s * math.sin(w), y + s * math.sin(2 * w) / 2
    d = math.hypot(x, y)
    return math.degrees(math.atan2(x, y)), min(1.0, d) * 90


def artnet(universe, seq, data):
    return (b'Art-Net\0' + struct.pack('<H', 0x5000) + struct.pack('>H', 14) + bytes([seq, 0])
            + struct.pack('<H', universe & 0x7fff) + struct.pack('>H', len(data)) + bytes(data))


def usbpro(data):
    body = b'\0' + bytes(data)
    return b'\x7e\x06' + struct.pack('<H', len(body)) + body + b'\xe7'


def osc(address, *args):
    pad = lambda b: b + b'\0' * (4 - len(b) % 4)
    tags, body = ',', b''
    for a in args:
        if isinstance(a, float):
            tags, body = tags + 'f', body + struct.pack('>f', a)
        elif isinstance(a, int):
            tags, body = tags + 'i', body + struct.pack('>i', a)
        else:
            tags, body = tags + 's', body + pad(str(a).encode())
    return pad(address.encode()) + (pad(tags.encode()) + body if args else b'')


def fader(d):
    """dB to the 0..1 fader position used by X32 and X Air."""
    f = 0 if d <= -90 else (d + 90) / 480 if d < -60 else (d + 70) / 160 if d < -30 else (d + 50) / 80 if d < -10 else (d + 30) / 40
    return float(clamp(f, 0, 1))


def near_home(url):
    """Room switches must be on this network, never on the internet."""
    u = urllib.parse.urlsplit(url)
    if u.scheme != 'http' or not u.hostname:
        return False
    try:
        ip = ipaddress.ip_address(u.hostname)
        return ip.is_private or ip.is_loopback or ip.is_link_local
    except ValueError:
        return u.hostname == 'localhost' or u.hostname.endswith('.local') or '.' not in u.hostname


class Equipment:
    """Follows the settings and keeps the real equipment the same."""

    def __init__(self, store):
        self.store = store
        self.config = merge(CONFIG, read_json(DATA / 'config.json', {}))
        self.lock = threading.Lock()
        self.net = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.net.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        self.serial, self.seq, self.pans, self.flash = None, 0, {}, {}
        self.status = {'dmx': 'off', 'room': {}, 'mixer': 'off'}
        self.sent_room, self.sent_mix, self.master = {}, {}, -60.0
        self.last_frame, self.last_send, self.last_tell = b'', 0.0, 0.0
        threading.Thread(target=self._lights, daemon=True).start()
        threading.Thread(target=self._sound, daemon=True).start()

    def save(self, config):
        with self.lock:
            self.config = merge(CONFIG, config)
            write_json(DATA / 'config.json', self.config)
            if self.serial:
                try:
                    self.serial.close()
                except Exception:
                    pass
            self.serial, self.sent_room, self.sent_mix, self.last_frame = None, {}, {}, b''
            self.status = {'dmx': 'off', 'room': {}, 'mixer': 'off'}

    # ---- lights: 512 DMX channels, worked out about 40 times a second
    def frame(self, now):
        u, c = bytearray(512), self.config['dmx']
        heads = self.store.get('state/heads')
        for n, (hid, hc) in enumerate(c['heads'].items()):
            h, m = heads.get(hid), hc['map']
            if not isinstance(h, dict):
                continue
            first = int(hc.get('start') or 1)

            def put(name, value):
                ch = int(m.get(name) or 0)
                if ch and 1 <= first + ch - 1 <= 512:
                    u[first + ch - 2] = int(clamp(value, 0, 255))

            pan, tilt = pose(h, now, n * math.pi)
            old = self.pans.get(hid, 0)    # take the short way round, not a full spin
            pan = min((p for p in (pan - 360, pan, pan + 360) if -270 <= p <= 270), key=lambda p: abs(p - old))
            self.pans[hid] = pan
            p16 = int(((-pan if hc.get('flipPan') else pan) + 270) / 540 * 65535)
            t16 = int(((-tilt if hc.get('flipTilt') else tilt) + 135) / 270 * 65535)
            put('pan', p16 >> 8); put('panfine', p16 & 255); put('tilt', t16 >> 8); put('tiltfine', t16 & 255)
            test = self.flash.get(hid, 0) > time.time()
            on = bool(h.get('on')) or test
            dim = 100 if test else h.get('dim', 0)
            put('dim', dim * 2.55 if on else 0)
            strobe = h.get('strobe', 0)
            put('shutter', 0 if not on else c['open'] if not strobe else c['strobeFrom'] + (c['strobeTo'] - c['strobeFrom']) * strobe / 100)
            name = h.get('color', 'White')
            rgb, level = COLORS.get(name, COLORS['White']), (1 if m.get('dim') else dim / 100) if on else 0
            for part, v in zip(('red', 'green', 'blue'), rgb):
                put(part, v * level)
            put('white', 255 * level if name == 'White' else 0)
            put('color', c['wheel'].get(name, 0))
            put('gobo', c['gobos'].get(h.get('gobo', 'Open'), 0))
        zones = self.store.get('state/room').get('zones') or {}
        for z, r in self.config['room'].items():
            if r['kind'] == 'dmx' and 1 <= int(r['ch'] or 0) <= 512:
                u[int(r['ch']) - 1] = 255 if self.zone_on(zones, z) else 0
        return bytes(u)

    def zone_on(self, zones, z):
        return self.flash.get('zone-' + z, 0) > time.time() or bool((zones.get(z) or {}).get('on'))

    def _send_dmx(self, data):
        c = self.config['dmx']
        if c['out'] == 'artnet':
            self.seq = self.seq % 255 + 1
            self.net.sendto(artnet(int(c['universe'] or 0), self.seq, data), (c['ip'] or '255.255.255.255', 6454))
        elif c['out'] in ('usbpro', 'usbopen'):
            if not self.serial:
                import serial              # pip install pyserial
                self.serial = serial.Serial(c['port'], 250000 if c['out'] == 'usbopen' else 57600, stopbits=2, timeout=1, write_timeout=1)
            if c['out'] == 'usbpro':
                self.serial.write(usbpro(data))
            else:
                self.serial.break_condition = True
                time.sleep(0.0002)
                self.serial.break_condition = False
                self.serial.write(b'\0' + data)

    def _lights(self):
        while True:
            time.sleep(0.025)
            now = time.time()
            try:
                with self.lock:
                    data, kind = self.frame(now), self.config['dmx']['out']
                    if kind != 'off' and (data != self.last_frame or now - self.last_send > 0.8 or kind == 'usbopen'):
                        self._send_dmx(data)
                        self.last_send = now
                    self.status['dmx'] = 'off' if kind == 'off' else 'ok'
                    moved, self.last_frame = data != self.last_frame, data
            except ImportError:
                self.status['dmx'] = 'Type this once on the PC: pip install pyserial'
                time.sleep(2)
                continue
            except Exception as e:         # cable out, wrong port, network down
                self.status['dmx'], self.serial = str(e)[:160], None
                time.sleep(1)
                continue
            self._switches()
            if now - self.last_tell > (0.2 if moved else 2):
                self.last_tell = now
                self.store.tell('out', {'dmx': list(data[:48]), 'status': self.status})

    def _switches(self):
        zones = self.store.get('state/room').get('zones') or {}
        for z, r in self.config['room'].items():
            if r['kind'] != 'url':
                continue
            on = self.zone_on(zones, z)
            if self.sent_room.get(z) == on:
                continue
            self.sent_room[z] = on
            url = r['on'] if on else r['off']
            threading.Thread(target=self._switch, args=(z, url), daemon=True).start()

    def _switch(self, z, url):
        try:
            if not near_home(url):
                raise ValueError('The switch address must start with http:// and be on this network.')
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url, timeout=4) as r:
                self.status['room'][z] = 'ok' if r.status < 400 else f'answered {r.status}'
        except Exception as e:
            self.status['room'][z] = str(e)[:120]

    # ---- sound: going up is slow (20 dB a second) so nothing jumps, going down is at once
    def _sound(self):
        last = time.time()
        while True:
            time.sleep(0.05)
            now, dt, last = time.time(), time.time() - last, time.time()
            m = self.config['mixer']
            if m['kind'] == 'off' or not m['ip']:
                self.status['mixer'] = 'off'
                continue
            a = self.store.get('state/audio')
            if not a:
                continue
            wide = m['kind'] == 'x32'
            main, port = ('/main/st/mix' if wide else '/lr/mix'), (10023 if wide else 10024)
            top = a.get('master') or {}
            want = float(top.get('db', -60))
            self.master = want if want < self.master else min(want, self.master + 20 * dt)
            out = {main + '/fader': round(fader(self.master), 4), main + '/on': 0 if top.get('mute') else 1}
            for key, ch in (a.get('ch') or {}).items():
                n = int((m.get('map') or {}).get(key) or 0)
                if n and isinstance(ch, dict):
                    out[f'/ch/{n:02d}/mix/fader'] = round(fader(float(ch.get('db', -60))), 4)
                    out[f'/ch/{n:02d}/mix/on'] = 0 if ch.get('mute') else 1
            try:
                for address, value in out.items():
                    if self.sent_mix.get(address) != value:
                        self.net.sendto(osc(address, value), (m['ip'], port))
                        self.sent_mix[address] = value
                self.status['mixer'] = 'ok'
            except OSError as e:
                self.status['mixer'] = str(e)[:120]
                time.sleep(1)

    def test(self, what, which):
        if what == 'head':
            self.flash[which] = time.time() + 2.5
            return 'Head on for 2 seconds.'
        if what == 'zone':
            self.flash['zone-' + which] = time.time() + 2.5
            return 'Light on for 2 seconds.'
        m = self.config['mixer']
        if m['kind'] == 'off' or not m['ip']:
            return 'Choose the mixer type and type its IP address first.'
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.settimeout(1.5)
            try:
                s.sendto(osc('/info'), (m['ip'], 10023 if m['kind'] == 'x32' else 10024))
                parts = [p.decode('ascii', 'ignore') for p in s.recv(512).split(b'\0') if len(p) > 1]
                return 'The mixer answered: ' + ' '.join(parts[2:]) if len(parts) > 2 else 'The mixer answered.'
            except OSError:
                return 'No answer. Check the IP address and that the PC and mixer are on the same network.'


# ------------------------------------------------------------------ files and slides

KINDS = {'slides': 'ppt pptx pps ppsx odp', 'pdf': 'pdf', 'image': 'png jpg jpeg gif webp svg bmp', 'video': 'mp4 webm mov m4v', 'audio': 'mp3 wav m4a ogg'}
SHOWN = {'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/svg+xml', 'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/ogg', 'application/pdf'}


def kind_of(name):
    ext = name.rsplit('.', 1)[-1].lower() if '.' in name else ''
    return next((k for k, v in KINDS.items() if ext in v.split()), 'other')


POWERPOINT = r'''
$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject PowerPoint.Application
$deck = $app.Presentations.Open($env:PA_IN, -1, 0, 0)
$deck.SaveAs($env:PA_OUT, 32)
$deck.Close()
if ($app.Presentations.Count -eq 0) { $app.Quit() }
'''


def office():
    found = shutil.which('soffice') or shutil.which('libreoffice')
    for p in (r'C:\Program Files\LibreOffice\program\soffice.exe', '/Applications/LibreOffice.app/Contents/MacOS/soffice'):
        found = found or (p if os.path.exists(p) else None)
    return found


def to_pdf(src, dst):
    """PowerPoint first, LibreOffice second. True when dst was made."""
    if WINDOWS:
        try:
            subprocess.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', POWERPOINT], timeout=240, check=True,
                           env=dict(os.environ, PA_IN=str(src), PA_OUT=str(dst)), creationflags=0x08000000)
            if dst.exists():
                return True
        except (subprocess.SubprocessError, OSError):
            pass
    tool = office()
    if tool:
        out = dst.parent / (dst.stem + '-out')
        try:
            subprocess.run([tool, '--headless', '--convert-to', 'pdf', '--outdir', str(out), str(src)], timeout=240, check=True,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            made = next(out.glob('*.pdf'), None)
            if made:
                os.replace(made, dst)
                return True
        except (subprocess.SubprocessError, OSError):
            pass
        finally:
            shutil.rmtree(out, ignore_errors=True)
    return False


def convert(store, fid, src, name):
    copy = DATA / 'open' / f'{fid}.{name.rsplit(".", 1)[-1].lower()}'     # PowerPoint wants the right file ending
    copy.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, copy)
    ok = to_pdf(copy, FILES / f'{fid}.view.pdf')
    copy.unlink(missing_ok=True)
    if store.get('files/' + fid):
        store.write('merge', 'files/' + fid, {'pdf': ok, 'state': 'ready' if ok else 'failed'})


KEYS = {'next': 0x27, 'prev': 0x25, 'black': 0x42, 'start': 0x74, 'end': 0x1B}


def press(name):
    """Press a key on this PC, like a slide clicker (Windows)."""
    user = ctypes.windll.user32
    user.keybd_event(KEYS[name], 0, 0, 0)
    user.keybd_event(KEYS[name], 0, 2, 0)


# ------------------------------------------------------------------ AI helper

def post_json(url, body, headers=None, timeout=180, local=False):
    req = urllib.request.Request(url, json.dumps(body).encode(), dict({'Content-Type': 'application/json'}, **(headers or {})))
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({})) if local else urllib.request.build_opener()
    with opener.open(req, timeout=timeout) as r:
        return json.loads(r.read())


OLLAMA = 'http://127.0.0.1:11434'


def ai_kind(cfg):
    """Which AI is ready: Claude (your own API key) or a free model running on this PC with Ollama."""
    if cfg['use'] == 'off':
        return 'none', ''
    if cfg['use'] in ('auto', 'claude') and os.environ.get('ANTHROPIC_API_KEY'):
        return 'claude', cfg['model'] if cfg['model'].startswith('claude') else 'claude-haiku-5-5'
    if cfg['use'] in ('auto', 'ollama'):
        try:
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(OLLAMA + '/api/tags', timeout=2) as r:
                names = [m['name'] for m in json.loads(r.read()).get('models', [])]
            if names:
                return 'ollama', cfg['model'] if cfg['model'] in names else names[0]
        except (OSError, ValueError, KeyError):
            pass
    return 'none', ''


def ai_answer(cfg, turns):
    kind, model = ai_kind(cfg)
    if kind == 'claude':
        r = post_json('https://api.anthropic.com/v1/messages', {'model': model, 'max_tokens': 1200, 'messages': turns},
                      {'x-api-key': os.environ['ANTHROPIC_API_KEY'], 'anthropic-version': '2023-06-01'})
        return {'text': ''.join(b.get('text', '') for b in r.get('content', [])), 'model': model}
    if kind == 'ollama':
        r = post_json(OLLAMA + '/api/chat', {'model': model, 'messages': turns, 'stream': False}, local=True)
        return {'text': r['message']['content'], 'model': model}
    return None


# ------------------------------------------------------------------ web server

def addresses():
    found = []
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('10.255.255.255', 1))   # sends nothing, only asks which network card is used
            found.append(s.getsockname()[0])
    except OSError:
        pass
    try:
        found += [a[4][0] for a in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)]
    except OSError:
        pass
    return [a for i, a in enumerate(found) if not a.startswith('127.') and a not in found[:i]]


class Codes:
    """One code for people who control, one for friends who only look, and a PIN for typing."""

    def __init__(self):
        saved = read_json(DATA / 'codes.json', {})
        if set(saved) >= {'control', 'view', 'pin'}:
            self.__dict__.update({k: saved[k] for k in ('control', 'view', 'pin')})
        else:
            self.renew()
        self.tries = {}

    def renew(self):
        self.control, self.view, self.pin = secrets.token_urlsafe(12), secrets.token_urlsafe(12), f'{secrets.randbelow(10 ** 6):06d}'
        write_json(DATA / 'codes.json', {'control': self.control, 'view': self.view, 'pin': self.pin})

    def role(self, token):
        if token and hmac.compare_digest(token, self.control):
            return 'control'
        return 'view' if token and hmac.compare_digest(token, self.view) else None

    def check_pin(self, who, pin):
        n, until = self.tries.get(who, (0, 0))
        if time.time() < until:
            return None
        if hmac.compare_digest(str(pin), self.pin):
            self.tries.pop(who, None)
            return True
        self.tries[who] = (n + 1, time.time() + 60 if n >= 4 else 0)   # five wrong tries, then wait a minute
        return False


PIN_PAGE = '''<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Join PA Team Notes</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;background:#04141b;color:#dcf6f6;font:17px/1.5 system-ui,sans-serif;text-align:center;padding:16px}
input{font-size:30px;letter-spacing:.3em;text-align:center;width:9em;background:#0a2a35;color:#fff;border:1px solid #2fd3cf;padding:10px}button{font-size:17px;padding:12px;background:#2fd3cf;color:#04141b;border:0;font-weight:600}</style>
<h1>PA Team Notes</h1><p>Scan the QR code on the PC, or type the 6-digit PIN shown there.</p><form><input id="p" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="PIN" autofocus> <p id="m"></p><button>Join</button></form>
<script>document.forms[0].onsubmit=async e=>{e.preventDefault();const r=await fetch('/api/pin',{method:'POST',headers:{'X-PA':'1','Content-Type':'application/json'},body:JSON.stringify({pin:p.value})});if(r.ok)location='/';else m.textContent=await r.text()}</script></html>'''


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'PASystem'

    def log_message(self, *a):
        pass

    # ---- who is asking
    def is_local(self):
        return ipaddress.ip_address(self.client_address[0].split('%')[0]).is_loopback

    def role(self):
        if self.is_local():
            return 'control'
        m = re.search(r'(?:^|;\s*)pa=([\w-]+)', self.headers.get('Cookie', ''))
        return self.server.codes.role(m.group(1)) if m else None

    def safe_request(self):
        """Stops another web site from talking to this program through your browser."""
        host = urllib.parse.urlsplit('//' + self.headers.get('Host', '')).hostname or ''
        try:
            ipaddress.ip_address(host)
        except ValueError:
            me = socket.gethostname().lower()
            if host.lower() not in ('localhost', me, me + '.local'):
                return False
        origin = self.headers.get('Origin')
        if origin and origin != 'http://' + self.headers.get('Host', ''):
            return False
        return self.headers.get('Sec-Fetch-Site', 'same-origin') in ('same-origin', 'none')

    # ---- answers
    def send(self, code, body=b'', kind='text/plain; charset=utf-8', extra=()):
        body = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cache-Control', 'no-store')
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def json(self, value):
        self.send(200, json.dumps(value, ensure_ascii=False), 'application/json; charset=utf-8')

    def body(self, limit=1 << 20):
        n = int(self.headers.get('Content-Length') or 0)
        if n > limit:
            raise ValueError('too big')
        return json.loads(self.rfile.read(n) or b'{}')

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        path, query = urllib.parse.unquote(url.path), urllib.parse.parse_qs(url.query)
        if path.startswith('/join/'):
            token = path[6:]
            if not self.server.codes.role(token):
                return self.send(403, 'This code is old. Scan the QR code on the PC again.')
            return self.send(303, '', extra=[('Location', '/'), ('Set-Cookie', f'pa={token}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax')])
        role = self.role()
        if not role:
            return self.send(200, PIN_PAGE, 'text/html; charset=utf-8') if path in ('/', '/index.html') else self.send(401, 'Join with the PIN first.')
        if path.startswith('/api/') and not self.safe_request():
            return self.send(403, 'Refused.')
        if path == '/api/hello':
            return self.json(self.hello(role))
        if path == '/api/events':
            return self.events()
        if path == '/api/hall':
            return self.json(self.server.store.hall())
        if path == '/api/config':
            return self.json(self.server.gear.config) if self.is_local() else self.send(403, 'Only on the PC itself.')
        if path == '/api/ai':
            kind, model = ai_kind(self.server.gear.config['ai'])
            return self.json({'kind': kind, 'model': model})
        if path.startswith('/files/'):
            return self.file(path[7:], query)
        return self.page('/index.html' if path == '/' else path)

    def hello(self, role):
        codes, port = self.server.codes, self.server.server_port
        ips = addresses()
        out = {'app': 'pa-system', 'role': role, 'local': self.is_local(), 'windows': WINDOWS, 'addresses': [f'http://{a}:{port}' for a in ips]}
        if role == 'control' and ips:
            out['friend'] = f'http://{ips[0]}:{port}/join/{codes.view}'
        if self.is_local():
            out['pin'] = codes.pin
            if ips:
                out['phone'] = f'http://{ips[0]}:{port}/join/{codes.control}'
        return out

    def page(self, path):
        target = (ROOT / path.lstrip('/')).resolve()
        allowed = target == ROOT / 'index.html' or any(ROOT / d in target.parents for d in ('css', 'js', 'vendor', 'fonts', 'models', 'img'))
        if not allowed or not target.is_file():
            return self.send(404, 'Not found.')
        kind = {'.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml'}.get(target.suffix, 'text/plain')
        self.send(200, target.read_bytes(), kind + ('' if kind.startswith('font') else '; charset=utf-8'))

    def events(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Connection', 'close')
        self.end_headers()
        self.close_connection = True
        q = self.server.store.join()
        try:
            while True:
                try:
                    self.wfile.write(q.get(timeout=10))
                except queue.Empty:
                    self.wfile.write(b': still here\n\n')
                self.wfile.flush()
        except OSError:
            pass
        finally:
            self.server.store.leave(q)

    def file(self, fid, query):
        rec = self.server.store.get('files/' + fid) if re.fullmatch(r'[\w-]+', fid) else {}
        as_pdf = 'as' in query and rec.get('pdf')
        path = FILES / (f'{fid}.view.pdf' if as_pdf else fid)
        if not rec or not path.is_file():
            return self.send(404, 'This file is not here any more.')
        name = rec.get('name', fid)
        kind = 'application/pdf' if as_pdf else (mimetypes.guess_type(name)[0] or 'application/octet-stream')
        size, start, end, code = path.stat().st_size, 0, path.stat().st_size - 1, 200
        m = re.fullmatch(r'bytes=(\d*)-(\d*)', self.headers.get('Range', ''))
        if m and (m[1] or m[2]):           # phones ask for video in pieces
            start = int(m[1]) if m[1] else max(0, size - int(m[2]))
            end = min(size - 1, int(m[2])) if m[1] and m[2] else size - 1
            if start > end:
                return self.send(416, '', extra=[('Content-Range', f'bytes */{size}')])
            code = 206
        self.send_response(code)
        self.send_header('Content-Type', kind if kind in SHOWN else 'application/octet-stream')
        self.send_header('Content-Length', str(end - start + 1))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'; sandbox")
        self.send_header('Cache-Control', 'private, max-age=3600')
        if code == 206:
            self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        if 'save' in query or kind not in SHOWN:
            self.send_header('Content-Disposition', "attachment; filename*=UTF-8''" + urllib.parse.quote(name))
        self.end_headers()
        if self.command == 'HEAD':
            return
        with path.open('rb') as f:
            f.seek(start)
            left = end - start + 1
            try:
                while left > 0:
                    part = f.read(min(1 << 18, left))
                    if not part:
                        break
                    self.wfile.write(part)
                    left -= len(part)
            except OSError:
                self.close_connection = True

    def do_DELETE(self):
        self.do_POST()

    def do_POST(self):
        url = urllib.parse.urlsplit(self.path)
        path, query = url.path, urllib.parse.parse_qs(url.query)
        store, gear, codes = self.server.store, self.server.gear, self.server.codes
        self.close_connection = True       # simplest safe choice when a body may be left unread
        if self.headers.get('X-PA') != '1' or not self.safe_request():
            return self.send(403, 'Refused.')
        try:
            if path == '/api/pin':
                ok = codes.check_pin(self.client_address[0], self.body().get('pin', ''))
                if ok:
                    return self.send(200, 'ok', extra=[('Set-Cookie', f'pa={codes.control}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax')])
                return self.send(429 if ok is None else 403, 'Too many tries. Wait one minute.' if ok is None else 'That PIN is not right.')
            role = self.role()
            if role != 'control':
                return self.send(403 if role else 401, 'You can look, but not change things.' if role else 'Join with the PIN first.')
            if path == '/api/doc':
                b = self.body()
                if not PATH_OK.match(str(b.get('path'))) or b.get('op') not in ('set', 'merge', 'delete') or (b['op'] != 'delete' and not isinstance(b.get('data'), dict)):
                    return self.send(400, 'Bad request.')
                store.write(b['op'], b['path'], b.get('data'))
                return self.json({'ok': True})
            if path == '/api/files' and self.command == 'POST':
                return self.receive(query.get('name', ['file'])[0])
            if path == '/api/files':
                fid = query.get('id', [''])[0]
                if re.fullmatch(r'[\w-]+', fid):
                    for p in (FILES / fid, FILES / f'{fid}.view.pdf'):
                        p.unlink(missing_ok=True)
                return self.json({'ok': True})
            if path == '/api/ai':
                turns = [{'role': t['role'], 'content': str(t['content'])[:60000]} for t in self.body()['turns'] if t.get('role') in ('user', 'assistant')]
                answer = ai_answer(gear.config['ai'], turns)
                return self.json(answer) if answer else self.send(503, 'none')
            if path == '/api/key':
                key = self.body().get('key')
                if not WINDOWS or key not in KEYS:
                    return self.send(400, 'The clicker works on a Windows PC.')
                press(key)
                return self.json({'ok': True})
            if path == '/api/open':
                fid = str(self.body().get('id', ''))
                rec = store.get('files/' + fid) if re.fullmatch(r'[\w-]+', fid) else {}
                if not WINDOWS or rec.get('kind') not in ('slides', 'pdf', 'video', 'image'):
                    return self.send(400, 'Opening a file on the PC works on Windows, for slides, PDF, pictures and video.')
                copy = DATA / 'open' / re.sub(r'[^\w. -]', '_', rec['name'])
                copy.parent.mkdir(exist_ok=True)
                shutil.copyfile(FILES / fid, copy)
                os.startfile(copy)
                return self.json({'ok': True})
            if not self.is_local():
                return self.send(403, 'Equipment can only be set up on the PC itself.')
            if path == '/api/config':
                gear.save(self.body())
                return self.json(gear.config)
            if path == '/api/test':
                b = self.body()
                return self.json({'text': gear.test(b.get('what'), str(b.get('id', '')))})
            if path == '/api/codes':
                codes.renew()
                return self.json(self.hello('control'))
            return self.send(404, 'Not found.')
        except (ValueError, KeyError, TypeError) as e:
            return self.send(400, f'Bad request: {e}')
        except urllib.error.HTTPError as e:
            return self.send(502, f'The AI service answered {e.code}.')
        except (OSError, TimeoutError) as e:
            return self.send(502, f'It did not work: {e}')

    def receive(self, name):
        name = re.sub(r'[\x00-\x1f/\\]', '_', name)[:160] or 'file'
        size = int(self.headers.get('Content-Length') or 0)
        if not 0 < size <= MAX_FILE:
            return self.send(413, 'The file must be under 1 GB and not empty.')
        FILES.mkdir(parents=True, exist_ok=True)
        fid, left = secrets.token_hex(8), size
        with (FILES / fid).open('wb') as f:
            while left > 0:
                part = self.rfile.read(min(1 << 18, left))
                if not part:
                    break
                f.write(part)
                left -= len(part)
        if left:
            (FILES / fid).unlink(missing_ok=True)
            return self.send(400, 'The file stopped half way. Send it again.')
        kind = kind_of(name)
        rec = {'name': name, 'size': size, 'type': mimetypes.guess_type(name)[0] or '', 'kind': kind, 'asset': fid, 't': int(time.time() * 1000)}
        if kind == 'slides':
            rec['state'] = 'converting'
        self.server.store.write('set', 'files/' + fid, rec)
        if kind == 'slides':
            threading.Thread(target=convert, args=(self.server.store, fid, FILES / fid, name), daemon=True).start()
        self.json({'id': fid, 'asset': fid, 'size': size, 'type': rec['type'], 'saved': True})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = not WINDOWS

    def handle_error(self, request, client_address):
        pass                               # a phone that walks out of Wi-Fi is not an error


def main():
    ap = argparse.ArgumentParser(description='PA Team Notes: the PC program')
    ap.add_argument('--port', type=int, default=8080)
    ap.add_argument('--no-browser', action='store_true')
    a = ap.parse_args()
    FILES.mkdir(parents=True, exist_ok=True)
    server = None
    for port in range(a.port, a.port + 10):
        try:
            server = Server(('0.0.0.0', port), Handler)
            break
        except OSError:
            continue
    if not server:
        sys.exit('No free port. Close other programs and try again.')
    server.store, server.codes = Store(), Codes()
    server.gear = Equipment(server.store)
    print('\n  PA Team Notes is running.\n')
    print(f'  This PC:        http://localhost:{server.server_port}')
    for ip in addresses():
        print(f'  Phone (Wi-Fi):  http://{ip}:{server.server_port}   PIN {server.codes.pin}')
    print('\n  Easier: scan the QR code on the Connect page. Keep this window open. Press Ctrl+C to stop.\n', flush=True)
    if not a.no_browser:
        threading.Timer(0.8, webbrowser.open, [f'http://127.0.0.1:{server.server_port}']).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        write_json(DATA / 'state.json', server.store.docs)
        print('  Stopped. Your records are saved.')


if __name__ == '__main__':
    main()
