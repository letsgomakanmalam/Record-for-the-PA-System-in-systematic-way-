using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Rendering;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace PATeam
{
    /// <summary>
    /// Runs the hall: one look for each song, and ten picture levels.
    /// 0 plain blocks, 1 real shapes, 2 surfaces, 3 light and shadows, 4 haze, 5 low fog,
    /// 6 shiny floor, 7 dust and confetti, 8 camera weight and motion blur, 9 film look.
    /// Keys: 0 to 9 level, left and right song, S set up lights, V next place, F measure the speed, P save two pictures.
    /// </summary>
    public class HallShow : MonoBehaviour
    {
        [Header("Filled in by the menu: PA Team, Build the hall")]
        public HallHead[] heads;
        public Light[] roomLights;
        public Light lcdLight, stageWash, flat;
        public Renderer hall;
        public GameObject shapes, blocks, lowFog;
        public ParticleSystem dust, confetti;
        public Transform[] crowd, singers, mics;
        public TextMesh[] names;
        public TextMesh title, singer, label;
        public Transform[] rings;
        public Renderer lcdBack;
        public ReflectionProbe mirror;
        public Volume film, blur;
        public HallCamera eye;
        public Material grey;

        [Header("What you see")]
        public SongLook[] songs;
        public int song = 2;
        public bool setUp;
        [Range(0, 9)] public int level = 9;

        static readonly string[] LevelNames = { "Plain blocks", "Real shapes", "Wood, cloth and metal", "Light and shadow", "Haze in the beams", "Low fog on the stage", "Shiny floor", "Dust and confetti", "Camera with weight", "Film look" };
        static readonly string[] Jobs = { "Songs", "LCD", "Lights", "Sound" };
        static readonly int EmissionId = Shader.PropertyToID("_EmissionColor"), SmoothId = Shader.PropertyToID("_Smoothness"), ColorId = Shader.PropertyToID("_Color");

        Renderer[] skins;
        Material[][] real;
        MaterialPropertyBlock block;
        int[] lineSlots, lampSlots;
        int floorSlot = -1, shown = -1;
        Quaternion[] seat;
        Color colour = Color.black;
        float power, room = 1f, fps = 60f, mirrorAt, labelAt;
        bool busy;

        SongLook Now { get { return songs != null && songs.Length > 0 ? songs[Mathf.Clamp(song, 0, songs.Length - 1)] : new SongLook(); } }

        void Awake()
        {
            block = new MaterialPropertyBlock();
            if (songs == null || songs.Length == 0) songs = Songs.Examples();
            var list = new System.Collections.Generic.List<Renderer>();
            foreach (Renderer r in shapes.GetComponentsInChildren<Renderer>(true))
                if (r is MeshRenderer && r.sharedMaterial != null && r.gameObject.name != "LCD" && r.GetComponent<TextMesh>() == null && !r.sharedMaterial.shader.name.StartsWith("PATeam/")) list.Add(r);
            skins = list.ToArray();
            real = new Material[skins.Length][];
            for (int i = 0; i < skins.Length; i++) real[i] = skins[i].sharedMaterials;

            Material[] m = hall.sharedMaterials;
            var lines = new System.Collections.Generic.List<int>();
            var lamps = new System.Collections.Generic.List<int>();
            for (int i = 0; i < m.Length; i++)
            {
                if (m[i].name == "line" || m[i].name == "edge") lines.Add(i);
                if (m[i].name.StartsWith("lamp")) lamps.Add(i);
                if (m[i].name == "floor") floorSlot = i;
            }
            lineSlots = lines.ToArray();
            lampSlots = lamps.ToArray();
            seat = new Quaternion[crowd.Length];
            for (int i = 0; i < crowd.Length; i++) seat[i] = crowd[i].rotation;
            QualitySettings.realtimeReflectionProbes = true;
        }

        void Start() { SetLevel(level); Names(null); }

        /// <summary>New note from the PC program.</summary>
        public void Use(HallNote note)
        {
            if (note.songs != null && note.songs.Length > 0) songs = note.songs;
            if (note.now >= 0) { song = note.now; setUp = false; }
            Names(note.people);
        }

        void Names(string[] who)
        {
            for (int i = 0; i < names.Length; i++)
                names[i].text = Jobs[i] + (who != null && i < who.Length && !string.IsNullOrEmpty(who[i]) ? "\n" + who[i] : "");
        }

        public void SetLevel(int n)
        {
            level = shown = Mathf.Clamp(n, 0, 9);
            bool lit = level >= 3;
            shapes.SetActive(level > 0);
            blocks.SetActive(level == 0);
            for (int i = 0; i < skins.Length; i++)
            {
                if (level != 1) { skins[i].sharedMaterials = real[i]; continue; }
                var plain = new Material[real[i].Length];
                for (int k = 0; k < plain.Length; k++) plain[k] = grey;
                skins[i].sharedMaterials = plain;
            }
            flat.enabled = !lit;
            RenderSettings.ambientLight = lit ? new Color(0.020f, 0.040f, 0.052f) : new Color(0.55f, 0.58f, 0.60f);
            RenderSettings.fog = level >= 4;
            lowFog.SetActive(level >= 5);
            mirror.enabled = level >= 6;
            eye.weight = level >= 8;
            blur.weight = level >= 8 ? 1f : 0f;
            film.weight = level >= 9 ? 1f : 0f;
            Emit(dust, level >= 7);
        }

        static void Emit(ParticleSystem p, bool on)
        {
            ParticleSystem.EmissionModule e = p.emission;
            e.enabled = on;
            if (on && !p.isPlaying) p.Play();
            if (!on) p.Clear();
        }

        void Update()
        {
            fps = Mathf.Lerp(fps, 1f / Mathf.Max(1e-4f, Time.unscaledDeltaTime), 0.05f);
            if (!busy) Keys();
            if (level != shown) SetLevel(level);

            SongLook s = Now;
            float t = Time.time, dt = Time.deltaTime, k = 1f - Mathf.Exp(-dt * 4f);
            colour = Color.Lerp(colour, s.Light, k);
            power = Mathf.Lerp(power, setUp ? 0f : Mathf.Pow(s.dim / 100f, 1.3f), k);
            room = Mathf.Lerp(room, setUp ? 1f : 0f, k);
            bool lit = level >= 3;

            MoveHeads(s, t, dt, lit);
            foreach (Light l in roomLights) { l.enabled = lit && room > 0.01f; l.intensity = room * 15f; }
            lcdLight.enabled = stageWash.enabled = lit;
            lcdLight.color = Color.Lerp(colour, Color.white, 0.25f).gamma;
            stageWash.color = colour.gamma;
            stageWash.intensity = 1.5f + power * 5f + room * 6f;
            RenderSettings.fogColor = (colour * (0.030f + 0.055f * power) + new Color(0.010f, 0.020f, 0.026f)).gamma;

            // light lines on the walls, lamps on the ceiling, the floor
            block.Clear(); block.SetColor(EmissionId, colour * 5.5f + Color.white * 0.35f);
            foreach (int i in lineSlots) hall.SetPropertyBlock(block, i);
            block.Clear(); block.SetColor(EmissionId, new Color(1f, 0.86f, 0.68f) * (0.02f + 4.5f * room));
            foreach (int i in lampSlots) hall.SetPropertyBlock(block, i);
            if (floorSlot >= 0) { block.Clear(); block.SetFloat(SmoothId, level >= 6 ? 0.86f : 0.25f); hall.SetPropertyBlock(block, floorSlot); }

            // the picture on the LCD
            title.text = setUp ? "Test picture" : s.title;
            singer.text = setUp ? "" : s.singer;
            singer.color = Color.Lerp(colour, Color.white, 0.35f).gamma;
            block.Clear(); block.SetColor(ColorId, colour * 0.30f + new Color(0.004f, 0.012f, 0.016f)); lcdBack.SetPropertyBlock(block);
            for (int i = 0; i < rings.Length; i++) rings[i].localRotation = Quaternion.Euler(0f, 0f, t * (i % 2 == 0 ? 14f : -20f));

            // people move with the song
            float beat = t * s.bpm / 60f * Mathf.PI, sway = setUp ? 0f : s.bpm > 115f ? 5f : s.bpm > 85f ? 3.6f : 2.2f;
            for (int i = 0; i < crowd.Length; i++) crowd[i].rotation = Quaternion.Euler(0f, 0f, sway * Mathf.Sin(beat + (i % 5) * 0.12f)) * seat[i];
            for (int i = 0; i < crowd.Length; i++) crowd[i].gameObject.SetActive(!setUp);
            int open = setUp ? 0 : Mathf.Clamp(s.mics, 0, singers.Length);
            for (int i = 0; i < singers.Length; i++)
            {
                float x = (i - (open - 1) * 0.5f) * 1.15f;
                singers[i].gameObject.SetActive(i < open);
                singers[i].position = new Vector3(x, 0.62f, -1.38f);
                mics[i].gameObject.SetActive(setUp ? i < 3 : i < open);
                mics[i].position = new Vector3(setUp ? (i - 1) * 1.15f : x, 0.62f, -1.05f);
            }
            bool party = level >= 7 && !setUp && s.mood == "finale";
            ParticleSystem.EmissionModule c = confetti.emission;
            c.enabled = party;
            if (party && !confetti.isPlaying) confetti.Play();

            if (mirror.enabled && t > mirrorAt) { mirrorAt = t + 0.2f; mirror.RenderProbe(); }
            for (int i = 0; i < names.Length; i++) names[i].transform.rotation = eye.transform.rotation;
            if (!busy && t > labelAt) { labelAt = t + 0.25f; label.text = "LEVEL " + level + "  " + LevelNames[level] + "\n" + (setUp ? "Set up" : (song + 1) + ". " + s.title) + "   " + eye.ViewName + "   " + Mathf.RoundToInt(fps) + " pictures a second"; }
        }

        void MoveHeads(SongLook s, float t, float dt, bool lit)
        {
            float turn = 150f, tilt = 32f;                                  // where the heads rest: the same numbers as in the note
            switch (s.mood)
            {
                case "warm": turn = 140f; tilt = 36f; break;
                case "happy": turn = 60f; tilt = 42f; break;
                case "power": turn = 40f; tilt = 46f; break;
                case "finale": turn = 30f; tilt = 48f; break;
            }
            int n = heads.Length;
            for (int i = 0; i < n; i++)
            {
                float x0 = n == 1 ? 0f : Mathf.Lerp(-3.1f, 3.1f, i / (n - 1f));
                float a = (i % 2 == 0 ? 1f : -1f) * turn * Mathf.Deg2Rad, r = tilt / 90f, x = r * Mathf.Sin(a), y = r * Mathf.Cos(a);
                float w = t * (0.25f + s.speed / 100f * 2.4f) + i * Mathf.PI, q = 0.3f;
                switch (s.move)
                {
                    case "sweep": x += q * Mathf.Sin(w); break;
                    case "nod": y += q * Mathf.Sin(w); break;
                    case "circle": x += q * Mathf.Cos(w); y += q * Mathf.Sin(w); break;
                    case "eight": x += q * Mathf.Sin(w); y += q * Mathf.Sin(2f * w) * 0.5f; break;
                }
                var target = new Vector3(Mathf.Clamp(x0 * 0.34f + x * 4.6f, -4.7f, 4.7f), y > 0f ? 0.1f : 0.62f, y > 0f ? y * 9.5f : y * 4.3f - 0.05f);
                heads[i].Aim(target);
                heads[i].Shine(colour, lit ? power : 0f, s.gobo, level >= 4 ? 1f : 0f, true, dt);
            }
        }

        // ---------------------------------------------------------------- keys
        void Keys()
        {
            int n = Digit();
            if (n >= 0) SetLevel(n);
            if (Down(1)) { setUp = false; song = (song + 1) % songs.Length; }
            if (Down(2)) { setUp = false; song = (song + songs.Length - 1) % songs.Length; }
            if (Down(3)) setUp = !setUp;
            if (Down(4)) eye.Next();
            if (Down(5)) StartCoroutine(Measure());
            if (Down(6)) StartCoroutine(TwoPictures());
        }

#if ENABLE_INPUT_SYSTEM
        static int Digit()
        {
            Keyboard b = Keyboard.current;
            if (b == null) return -1;
            var keys = new[] { b.digit0Key, b.digit1Key, b.digit2Key, b.digit3Key, b.digit4Key, b.digit5Key, b.digit6Key, b.digit7Key, b.digit8Key, b.digit9Key };
            for (int i = 0; i < keys.Length; i++) if (keys[i].wasPressedThisFrame) return i;
            return -1;
        }

        static bool Down(int what)
        {
            Keyboard b = Keyboard.current;
            if (b == null) return false;
            switch (what)
            {
                case 1: return b.rightArrowKey.wasPressedThisFrame;
                case 2: return b.leftArrowKey.wasPressedThisFrame;
                case 3: return b.sKey.wasPressedThisFrame;
                case 4: return b.vKey.wasPressedThisFrame;
                case 5: return b.fKey.wasPressedThisFrame;
                default: return b.pKey.wasPressedThisFrame;
            }
        }
#else
        static int Digit()
        {
            for (int i = 0; i < 10; i++) if (Input.GetKeyDown(KeyCode.Alpha0 + i)) return i;
            return -1;
        }

        static bool Down(int what)
        {
            var keys = new[] { KeyCode.None, KeyCode.RightArrow, KeyCode.LeftArrow, KeyCode.S, KeyCode.V, KeyCode.F, KeyCode.P };
            return Input.GetKeyDown(keys[what]);
        }
#endif

        /// <summary>Counts the pictures a second at every level on this PC.</summary>
        IEnumerator Measure()
        {
            busy = true;
            int keep = level, sync = QualitySettings.vSyncCount;
            QualitySettings.vSyncCount = 0;
            var say = new StringBuilder("Pictures a second at each level\n");
            for (int n = 0; n <= 9; n++)
            {
                SetLevel(n);
                yield return new WaitForSecondsRealtime(0.6f);
                int count = 0;
                float t0 = Time.realtimeSinceStartup;
                while (Time.realtimeSinceStartup - t0 < 1.5f) { count++; yield return null; }
                say.Append(n).Append("  ").Append(LevelNames[n]).Append(": ").Append(Mathf.RoundToInt(count / (Time.realtimeSinceStartup - t0))).Append('\n');
                label.text = say.ToString();
            }
            QualitySettings.vSyncCount = sync;
            SetLevel(keep);
            Debug.Log(say.ToString());
            yield return new WaitForSecondsRealtime(6f);
            busy = false;
        }

        /// <summary>Saves level 0 and level 9 from the same place, to lay side by side.</summary>
        IEnumerator TwoPictures()
        {
            busy = true;
            int keep = level;
            label.gameObject.SetActive(false);
            foreach (int n in new[] { 0, 9 })
            {
                SetLevel(n);
                yield return new WaitForSecondsRealtime(1.2f);
                ScreenCapture.CaptureScreenshot("PA-hall-level-" + n + ".png");
                yield return new WaitForSecondsRealtime(0.5f);
            }
            label.gameObject.SetActive(true);
            SetLevel(keep);
            Debug.Log("Saved PA-hall-level-0.png and PA-hall-level-9.png in the project folder.");
            busy = false;
        }
    }
}
