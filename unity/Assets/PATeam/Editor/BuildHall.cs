using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace PATeam.EditorTools
{
    /// <summary>
    /// Menu: PA Team, Build the hall. Makes a finished scene from the Blender models:
    /// materials, lights, moving heads, people, camera and picture effects.
    /// Everything it makes goes into Assets/PATeam/Made and Assets/PATeam/Hall.unity, so you can run it again at any time.
    /// </summary>
    public static class BuildHall
    {
        const string Root = "Assets/PATeam", Made = Root + "/Made", ModelFile = Root + "/Models/pa-hall.fbx", SceneFile = Root + "/Hall.unity";
        const float Deck = 0.62f, CrewZ = 9.55f, TrussY = 3.53f, TrussZ = 0.42f;

        sealed class Piece { public Mesh mesh; public Material[] mats; }

        struct Paint
        {
            public Color c; public float rough, metal, glow;
            public Paint(float r, float g, float b, float rough, float metal, float glow) { c = new Color(r, g, b); this.rough = rough; this.metal = metal; this.glow = glow; }
        }

        // the same colours as in Blender (linear): red, green, blue, roughness, metal, own light
        static readonly Dictionary<string, Paint> Paints = new Dictionary<string, Paint>
        {
            { "aisle", new Paint(1.0f, 0.62f, 0.28f, 0.3f, 0.0f, 1.0f) },
            { "alu", new Paint(0.62f, 0.64f, 0.67f, 0.32f, 1.0f, 0.0f) },
            { "beam", new Paint(0.1f, 0.11f, 0.12f, 0.7f, 0.0f, 0.0f) },
            { "black", new Paint(0.035f, 0.037f, 0.042f, 0.48f, 0.0f, 0.0f) },
            { "ceiling", new Paint(0.4f, 0.42f, 0.42f, 0.9f, 0.0f, 0.0f) },
            { "chrome", new Paint(0.75f, 0.77f, 0.8f, 0.14f, 1.0f, 0.0f) },
            { "cloth", new Paint(0.06f, 0.07f, 0.09f, 0.9f, 0.0f, 0.0f) },
            { "cone", new Paint(0.045f, 0.045f, 0.05f, 0.7f, 0.0f, 0.0f) },
            { "curtain", new Paint(0.02f, 0.075f, 0.095f, 0.92f, 0.0f, 0.0f) },
            { "dark", new Paint(0.09f, 0.095f, 0.105f, 0.42f, 0.0f, 0.0f) },
            { "edge", new Paint(0.21f, 0.86f, 0.83f, 0.3f, 0.0f, 3.0f) },
            { "exit", new Paint(0.1f, 0.85f, 0.36f, 0.4f, 0.0f, 2.0f) },
            { "exitw", new Paint(0.9f, 1.0f, 0.94f, 0.4f, 0.0f, 2.0f) },
            { "floor", new Paint(0.2f, 0.125f, 0.072f, 0.3f, 0.0f, 0.0f) },
            { "grille", new Paint(0.05f, 0.052f, 0.058f, 0.6f, 0.5f, 0.0f) },
            { "hair", new Paint(0.012f, 0.01f, 0.01f, 0.55f, 0.0f, 0.0f) },
            { "lamp1", new Paint(1.0f, 0.94f, 0.84f, 0.4f, 0.0f, 1.0f) },
            { "lamp2", new Paint(1.0f, 0.94f, 0.84f, 0.4f, 0.0f, 1.0f) },
            { "lamp3", new Paint(1.0f, 0.94f, 0.84f, 0.4f, 0.0f, 1.0f) },
            { "lamp4", new Paint(1.0f, 0.94f, 0.84f, 0.4f, 0.0f, 1.0f) },
            { "lens", new Paint(0.9f, 0.95f, 1.0f, 0.05f, 0.0f, 2.0f) },
            { "line", new Paint(0.21f, 0.86f, 0.83f, 0.3f, 0.0f, 2.0f) },
            { "panel", new Paint(0.055f, 0.135f, 0.16f, 0.95f, 0.0f, 0.0f) },
            { "planks", new Paint(0.055f, 0.05f, 0.05f, 0.42f, 0.0f, 0.0f) },
            { "rubber", new Paint(0.02f, 0.02f, 0.022f, 0.85f, 0.0f, 0.0f) },
            { "scarf", new Paint(0.1f, 0.16f, 0.2f, 0.85f, 0.0f, 0.0f) },
            { "seat", new Paint(0.05f, 0.1f, 0.13f, 0.85f, 0.0f, 0.0f) },
            { "show", new Paint(0.12f, 0.9f, 0.86f, 0.3f, 0.0f, 3.0f) },
            { "skin", new Paint(0.32f, 0.19f, 0.12f, 0.6f, 0.0f, 0.0f) },
            { "skirt", new Paint(0.02f, 0.024f, 0.03f, 0.8f, 0.0f, 0.0f) },
            { "slat", new Paint(0.21f, 0.12f, 0.062f, 0.5f, 0.0f, 0.0f) },
            { "stationA", new Paint(0.76f, 0.6f, 1.0f, 0.3f, 0.0f, 3.0f) },
            { "stationB", new Paint(0.36f, 0.67f, 0.96f, 0.3f, 0.0f, 3.0f) },
            { "stationC", new Paint(1.0f, 0.7f, 0.21f, 0.3f, 0.0f, 3.0f) },
            { "stationD", new Paint(0.21f, 0.86f, 0.83f, 0.3f, 0.0f, 3.0f) },
            { "steel", new Paint(0.45f, 0.46f, 0.48f, 0.36f, 1.0f, 0.0f) },
            { "wall", new Paint(0.42f, 0.44f, 0.44f, 0.85f, 0.0f, 0.0f) },
            { "white", new Paint(0.72f, 0.72f, 0.7f, 0.6f, 0.0f, 0.0f) },
            { "wood", new Paint(0.23f, 0.13f, 0.07f, 0.5f, 0.0f, 0.0f) },
        };

        static Dictionary<string, Material> mats;
        static Texture2D wood, rough;

        [MenuItem("PA Team/Build the hall")]
        public static void Build()
        {
            if (!(GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset))
            {
                EditorUtility.DisplayDialog("PA Team", "This hall needs the Universal Render Pipeline. In Unity Hub make a new project from the template \"Universal 3D\", then copy the PATeam folder into its Assets folder.", "OK");
                return;
            }
            var importer = AssetImporter.GetAtPath(ModelFile) as ModelImporter;
            if (importer == null)
            {
                EditorUtility.DisplayDialog("PA Team", "The model is missing: " + ModelFile, "OK");
                return;
            }
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            if (!importer.isReadable) { importer.isReadable = true; importer.SaveAndReimport(); }

            if (AssetDatabase.IsValidFolder(Made)) AssetDatabase.DeleteAsset(Made);
            AssetDatabase.CreateFolder(Root, "Made");
            mats = new Dictionary<string, Material>();
            wood = Save(Wood(), "wood");
            rough = Save(Grain(), "grain");

            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            Dictionary<string, Piece> p = ReadModel();
            string[] need = { "hall", "head_base", "head_yoke", "head_lamp", "top_box", "top_cone", "sub", "wedge", "mic", "chair", "desk", "fan", "p_short", "p_long", "p_scarf", "p_bun", "c_short", "c_long", "c_scarf", "s_short", "s_long", "s_scarf" };
            string[] lost = need.Where(n => !p.ContainsKey(n)).ToArray();
            if (lost.Length > 0) { EditorUtility.DisplayDialog("PA Team", "These parts are not in the model: " + string.Join(", ", lost), "OK"); return; }

            var root = new GameObject("PA hall");
            var show = root.AddComponent<HallShow>();
            root.AddComponent<HallLink>().show = show;
            Transform shapes = Child(root.transform, "Shapes"), blocks = Child(root.transform, "Blocks (level 0)");
            show.shapes = shapes.gameObject;
            show.blocks = blocks.gameObject;
            show.hall = Put(p["hall"], "Hall", shapes, Vector3.zero).GetComponent<Renderer>();
            show.hall.shadowCastingMode = ShadowCastingMode.Off;

            Furniture(p, shapes);
            show.heads = Heads(p, shapes);
            People(p, shapes, show);
            Lights(root.transform, show);
            Lcd(root.transform, shapes, show);
            Air(root.transform, show);
            Eye(root.transform, show);
            Effects(root.transform, show);
            Blocks(shapes, blocks);

            show.grey = Lit("plain grey", new Color(0.55f, 0.57f, 0.58f), 0.75f, 0f, 0f);
            show.songs = Songs.Examples();
            AssetDatabase.SaveAssets();
            EditorSceneManager.MarkSceneDirty(scene);
            EditorSceneManager.SaveScene(scene, SceneFile);
            Selection.activeGameObject = root;
            Debug.Log("PA Team: the hall is ready. Press Play. Keys: 0 to 9 picture level, left and right song, S set up lights, V next place, F measure the speed, P save two pictures.");
        }

        // ---------------------------------------------------------------- the model
        /// <summary>Takes every mesh out of the FBX, stands it up straight in metres and gives it a flat map for the textures.</summary>
        static Dictionary<string, Piece> ReadModel()
        {
            var found = new Dictionary<string, Piece>();
            var model = AssetDatabase.LoadAssetAtPath<GameObject>(ModelFile);
            GameObject copy = Object.Instantiate(model);
            foreach (MeshFilter f in copy.GetComponentsInChildren<MeshFilter>(true))
            {
                string name = f.gameObject.name;
                if (found.ContainsKey(name) || f.sharedMesh == null) continue;
                var r = f.GetComponent<MeshRenderer>();
                Material[] m = r.sharedMaterials.Select(k => Coat(k == null ? "white" : k.name)).ToArray();
                found[name] = new Piece { mesh = Save(Straight(f.sharedMesh, f.transform.localToWorldMatrix, name), "mesh " + name), mats = m };
            }
            Object.DestroyImmediate(copy);
            return found;
        }

        static Mesh Straight(Mesh from, Matrix4x4 at, string name)
        {
            at.SetColumn(3, new Vector4(0f, 0f, 0f, 1f));                   // keep the turning point where it is
            bool mirrored = at.determinant < 0f;
            Vector3[] v = from.vertices, n = from.normals;
            var uv = new Vector2[v.Length];
            for (int i = 0; i < v.Length; i++)
            {
                v[i] = at.MultiplyPoint3x4(v[i]);
                n[i] = at.MultiplyVector(n[i]).normalized;
                float x = Mathf.Abs(n[i].x), y = Mathf.Abs(n[i].y), z = Mathf.Abs(n[i].z);
                uv[i] = y >= x && y >= z ? new Vector2(v[i].x, v[i].z) : x >= z ? new Vector2(v[i].z, v[i].y) : new Vector2(v[i].x, v[i].y);
            }
            var m = new Mesh { name = name, indexFormat = v.Length > 65535 ? IndexFormat.UInt32 : IndexFormat.UInt16 };
            m.vertices = v;
            m.normals = n;
            m.uv = uv;
            m.subMeshCount = from.subMeshCount;
            for (int s = 0; s < from.subMeshCount; s++)
            {
                int[] t = from.GetTriangles(s);
                if (mirrored) for (int i = 0; i < t.Length; i += 3) { int k = t[i]; t[i] = t[i + 1]; t[i + 1] = k; }
                m.SetTriangles(t, s);
            }
            m.RecalculateBounds();
            return m;
        }

        static GameObject Put(Piece piece, string name, Transform parent, Vector3 at, float turn = 0f, float scale = 1f)
        {
            var g = new GameObject(name);
            g.transform.SetParent(parent, false);
            g.transform.localPosition = at;
            g.transform.localRotation = Quaternion.Euler(0f, turn, 0f);
            g.transform.localScale = Vector3.one * scale;
            g.AddComponent<MeshFilter>().sharedMesh = piece.mesh;
            g.AddComponent<MeshRenderer>().sharedMaterials = piece.mats;
            return g;
        }

        static Transform Child(Transform parent, string name)
        {
            var g = new GameObject(name);
            g.transform.SetParent(parent, false);
            return g.transform;
        }

        // ---------------------------------------------------------------- what stands in the hall. Unity counts x the other way than the web page
        static void Furniture(Dictionary<string, Piece> p, Transform shapes)
        {
            foreach (int s in new[] { -1, 1 })
            {
                Put(p["sub"], "Low speaker", shapes, new Vector3(s * 4.55f, 0f, 0.72f), s * -14f);
                GameObject top = Put(p["top_box"], "Speaker", shapes, new Vector3(s * 4.55f, 1.515f, 0.72f), s * -14f);
                Put(p["top_cone"], "Cone", top.transform, new Vector3(0f, 0.235f, 0.189f));
                Put(p["wedge"], "Stage monitor", shapes, new Vector3(s * 1.5f, Deck, -0.35f), 180f);
                foreach (float z in new[] { 3.4f, 6.4f, 9.4f }) Put(p["fan"], "Fan", shapes, new Vector3(s * 2.5f, 4.22f, z), z * 30f).AddComponent<Spin>();
            }
            Put(p["desk"], "Team desk", shapes, new Vector3(0f, 0f, CrewZ - 0.75f));
        }

        static HallHead[] Heads(Dictionary<string, Piece> p, Transform shapes)
        {
            var out1 = new List<HallHead>();
            Texture2D[] patterns = Enumerable.Range(0, 5).Select(k => k == 0 ? null : Save(Pattern(k), "pattern " + k)).ToArray();
            Mesh cone = Save(Cone(0.085f, 0.085f + 9f * Mathf.Tan(8.6f * Mathf.Deg2Rad), 9f, 48), "mesh beam");
            var beam = Save(new Material(Shader.Find("PATeam/Beam")), "beam");
            for (int i = 0; i < 4; i++)
            {
                GameObject b = Put(p["head_base"], "Moving head " + (i + 1), shapes, new Vector3(Mathf.Lerp(-3.1f, 3.1f, i / 3f), TrussY, TrussZ));
                GameObject y = Put(p["head_yoke"], "Arm", b.transform, Vector3.zero);
                GameObject l = Put(p["head_lamp"], "Lamp", y.transform, new Vector3(0f, -0.29f, 0f));
                foreach (GameObject g in new[] { b, y, l }) g.GetComponent<Renderer>().shadowCastingMode = ShadowCastingMode.Off;

                var h = b.AddComponent<HallHead>();
                h.yoke = y.transform;
                h.lamp = l.transform;
                h.lens = l.GetComponent<Renderer>();
                h.lensSlot = Mathf.Max(0, System.Array.FindIndex(p["head_lamp"].mats, m => m.name == "lens"));
                h.patterns = patterns;

                Transform s = Child(l.transform, "Light");
                s.localPosition = new Vector3(0f, -0.17f, 0f);
                s.localRotation = Quaternion.Euler(90f, 0f, 0f);
                h.spot = s.gameObject.AddComponent<Light>();
                h.spot.type = LightType.Spot;
                h.spot.spotAngle = 17.2f;
                h.spot.innerSpotAngle = 13.4f;
                h.spot.range = 18f;
                h.spot.shadows = LightShadows.Soft;
                h.spot.shadowNearPlane = 0.3f;

                var c = new GameObject("Beam");
                c.transform.SetParent(l.transform, false);
                c.transform.localPosition = new Vector3(0f, -0.17f, 0f);
                c.AddComponent<MeshFilter>().sharedMesh = cone;
                var r = c.AddComponent<MeshRenderer>();
                r.sharedMaterial = beam;
                r.shadowCastingMode = ShadowCastingMode.Off;
                r.receiveShadows = false;
                h.beam = r;
                out1.Add(h);
            }
            return out1.ToArray();
        }

        static void People(Dictionary<string, Piece> p, Transform shapes, HallShow show)
        {
            var dice = new System.Random(7);                                // the same people every time
            Color[] wear = { new Color(0.30f, 0.31f, 0.33f), new Color(0.05f, 0.09f, 0.17f), new Color(0.20f, 0.04f, 0.05f), new Color(0.04f, 0.13f, 0.13f), new Color(0.24f, 0.18f, 0.09f), new Color(0.14f, 0.07f, 0.19f), new Color(0.33f, 0.28f, 0.24f) };
            Material[] cloth = wear.Select((c, i) => Lit("cloth " + i, c, 0.9f, 0f, 0f)).ToArray(), scarf = wear.Select((c, i) => Lit("scarf " + i, new Color(c.g, c.b, c.r) * 0.8f, 0.85f, 0f, 0f)).ToArray();
            string[] kinds = { "p_short", "p_long", "p_scarf", "p_short", "p_long", "p_bun" };
            Transform seats = Child(shapes, "Chairs"), folk = Child(shapes, "People"), team = Child(shapes, "Team"), stage = Child(shapes, "Stage");
            var crowd = new List<Transform>();
            for (int r = 0; r < 6; r++)
                for (int c = 0; c < 8; c++)
                {
                    var at = new Vector3((c - 3.5f) * 0.6f + (c > 3 ? 0.52f : -0.52f), 0f, 2.6f + r * 0.92f);
                    Put(p["chair"], "Chair", seats, at, (float)(dice.NextDouble() - 0.5) * 5f);
                    if (dice.NextDouble() > 0.84) continue;
                    int k = dice.Next(wear.Length);
                    GameObject g = Put(Dress(p[kinds[dice.Next(kinds.Length)]], cloth[k], scarf[k]), "Person", folk, at, (float)(dice.NextDouble() - 0.5) * 14f, 0.94f + 0.1f * (float)dice.NextDouble());
                    crowd.Add(g.transform);
                }
            show.crowd = crowd.ToArray();

            // the team at the desk: songs, LCD, lights, sound, from left to right
            string[] who = { "c_short", "c_scarf", "c_long", "c_short" };
            Color[] job = { new Color(0.16f, 0.08f, 0.32f), new Color(0.04f, 0.12f, 0.30f), new Color(0.34f, 0.15f, 0.02f), new Color(0.02f, 0.22f, 0.19f) };
            Color[] ink = { new Color(0.76f, 0.61f, 1f), new Color(0.36f, 0.67f, 0.96f), new Color(1f, 0.70f, 0.21f), new Color(0.21f, 0.86f, 0.83f) };
            show.names = new TextMesh[4];
            for (int i = 0; i < 4; i++)
            {
                var at = new Vector3(-(i - 1.5f) * 0.96f, 0f, CrewZ);
                Material m = Lit("job " + i, job[i], 0.9f, 0f, 0f), m2 = Lit("job scarf " + i, job[i] * 1.5f, 0.85f, 0f, 0f);
                Put(p["chair"], "Chair", team, at);
                Put(Dress(p[who[i]], m, m2), "Team member " + (i + 1), team, at);
                show.names[i] = Words(team, "Name " + (i + 1), at + new Vector3(0f, 1.62f, 0f), 0.011f, ink[i], TextAnchor.LowerCenter);
            }

            string[] stars = { "s_scarf", "s_long", "s_short", "s_scarf", "s_long", "s_short" };
            Color[] shine = { new Color(0.62f, 0.60f, 0.56f), new Color(0.50f, 0.34f, 0.10f), new Color(0.42f, 0.10f, 0.14f) };
            show.singers = new Transform[6];
            show.mics = new Transform[6];
            for (int i = 0; i < 6; i++)
            {
                Material m = Lit("singer " + i, shine[i % 3], 0.7f, 0f, 0f);
                show.singers[i] = Put(Dress(p[stars[i]], m, m), "Singer " + (i + 1), stage, new Vector3(0f, Deck, -1.38f), 180f).transform;
                show.mics[i] = Put(p["mic"], "Microphone " + (i + 1), stage, new Vector3(0f, Deck, -1.05f)).transform;
            }
        }

        static Piece Dress(Piece p, Material cloth, Material scarf)
        {
            return new Piece { mesh = p.mesh, mats = p.mats.Select(m => m.name == "cloth" ? cloth : m.name == "scarf" ? scarf : m).ToArray() };
        }

        static void Lights(Transform root, HallShow show)
        {
            Transform t = Child(root, "Lights");
            var room = new List<Light>();
            foreach (float z in new[] { 1.9f, 4.9f, 7.9f, 10.9f })
                foreach (float x in new[] { -2.5f, 2.5f })
                {
                    Light l = Lamp(t, "Room light", LightType.Spot, new Vector3(x, 4.55f, z), Quaternion.Euler(90f, 0f, 0f), new Color(1f, 0.93f, 0.84f), 15f, 11f);
                    l.spotAngle = 160f;
                    l.innerSpotAngle = 60f;
                    room.Add(l);
                }
            show.roomLights = room.ToArray();
            show.lcdLight = Lamp(t, "Light from the LCD", LightType.Spot, new Vector3(0f, 2.42f, -2.9f), Quaternion.identity, Color.white, 9f, 16f);
            show.lcdLight.spotAngle = 150f;
            show.lcdLight.innerSpotAngle = 40f;
            show.stageWash = Lamp(t, "Stage wash", LightType.Spot, new Vector3(0f, 4.3f, 2.2f), Quaternion.Euler(42f, 180f, 0f), Color.white, 4f, 12f);
            show.stageWash.spotAngle = 110f;
            show.stageWash.innerSpotAngle = 50f;
            show.flat = Lamp(t, "Flat light, levels 0 to 2", LightType.Directional, new Vector3(3f, 8f, 6f), Quaternion.Euler(50f, 210f, 0f), Color.white, 1.1f, 10f);

            var m = Child(root, "Mirror").gameObject.AddComponent<ReflectionProbe>();
            m.transform.position = new Vector3(0f, 1.7f, 4f);
            m.mode = ReflectionProbeMode.Realtime;
            m.refreshMode = ReflectionProbeRefreshMode.ViaScripting;
            m.timeSlicingMode = ReflectionProbeTimeSlicingMode.IndividualFaces;
            m.size = new Vector3(10.4f, 4.7f, 17.3f);
            m.center = new Vector3(0f, 0.65f, 0.95f);
            m.boxProjection = true;
            m.resolution = 256;
            m.hdr = true;
            m.clearFlags = ReflectionProbeClearFlags.SolidColor;
            m.backgroundColor = Color.black;
            show.mirror = m;

            RenderSettings.skybox = null;
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.fogMode = FogMode.Exponential;
            RenderSettings.fogDensity = 0.055f;
        }

        static Light Lamp(Transform parent, string name, LightType type, Vector3 at, Quaternion turn, Color c, float power, float range)
        {
            Transform t = Child(parent, name);
            t.SetPositionAndRotation(at, turn);
            var l = t.gameObject.AddComponent<Light>();
            l.type = type;
            l.color = c;
            l.intensity = power;
            l.range = range;
            l.shadows = LightShadows.None;
            return l;
        }

        /// <summary>The LCD shows a small scene of its own: a second camera far below looks at the song name.</summary>
        static void Lcd(Transform root, Transform shapes, HallShow show)
        {
            var rt = Save(new RenderTexture(1024, 576, 24, RenderTextureFormat.DefaultHDR) { name = "lcd" }, "lcd");
            Transform t = Child(root, "LCD picture");
            t.position = new Vector3(0f, -60f, 0f);
            var cam = Child(t, "LCD camera").gameObject.AddComponent<Camera>();
            cam.transform.localPosition = new Vector3(0f, 0f, -5f);
            cam.orthographic = true;
            cam.orthographicSize = 0.5f;
            cam.nearClipPlane = 0.1f;
            cam.farClipPlane = 10f;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = Color.black;
            cam.targetTexture = rt;
            cam.depth = -5f;

            show.lcdBack = Card(t, "Colour", new Vector3(0f, 0f, 1f), new Vector2(1.8f, 1.02f), Glow("lcd colour", null, BlendMode.One, BlendMode.Zero));
            var ring = Save(Ring(), "ring");
            show.rings = new Transform[3];
            for (int i = 0; i < 3; i++)
            {
                Material m = Glow("lcd ring " + i, ring, BlendMode.One, BlendMode.One);
                m.SetColor("_Color", Color.white * (0.20f - 0.05f * i));
                show.rings[i] = Card(t, "Ring " + (i + 1), new Vector3(0f, 0f, 0.8f - i * 0.1f), Vector2.one * (0.55f + 0.34f * i), m).transform;
            }
            show.title = Words(t, "Song name", new Vector3(0f, 0.05f, 0f), 0.0150f, Color.white, TextAnchor.MiddleCenter);
            show.singer = Words(t, "Singer", new Vector3(0f, -0.15f, 0f), 0.0065f, Color.white, TextAnchor.MiddleCenter);

            Material screen = Lit("screen", Color.black, 0.35f, 0f, 1f);
            screen.SetTexture("_EmissionMap", rt);
            screen.SetColor("_EmissionColor", Color.white * 2.4f);
            GameObject q = Card(shapes, "LCD", new Vector3(0f, 2.42f, -3.02f), new Vector2(3.72f, 2.0925f), screen).gameObject;
            q.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
        }

        static Renderer Card(Transform parent, string name, Vector3 at, Vector2 size, Material m)
        {
            GameObject g = GameObject.CreatePrimitive(PrimitiveType.Quad);
            Object.DestroyImmediate(g.GetComponent<Collider>());
            g.name = name;
            g.transform.SetParent(parent, false);
            g.transform.localPosition = at;
            g.transform.localScale = new Vector3(size.x, size.y, 1f);
            var r = g.GetComponent<Renderer>();
            r.sharedMaterial = m;
            r.shadowCastingMode = ShadowCastingMode.Off;
            return r;
        }

        static TextMesh Words(Transform parent, string name, Vector3 at, float size, Color c, TextAnchor anchor)
        {
            Transform t = Child(parent, name);
            t.localPosition = at;
            var w = t.gameObject.AddComponent<TextMesh>();
            var font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            w.font = font;
            t.GetComponent<MeshRenderer>().sharedMaterial = font.material;
            w.fontSize = 90;
            w.characterSize = size;
            w.anchor = anchor;
            w.alignment = TextAlignment.Center;
            w.color = c;
            w.text = name;
            return w;
        }

        // ---------------------------------------------------------------- dust, fog, confetti. Fixed seeds: the same every time
        static void Air(Transform root, HallShow show)
        {
            var dot = Save(Dot(), "dot");
            ParticleSystem d = Bits(root, "Dust", 7, new Vector3(0f, 2.2f, 3f), new Vector3(9.4f, 4f, 12f), Glow("dust", dot, BlendMode.One, BlendMode.One));
            ParticleSystem.MainModule m = d.main;
            m.startLifetime = 14f;
            m.startSpeed = 0.03f;
            m.startSize = new ParticleSystem.MinMaxCurve(0.008f, 0.022f);
            m.startColor = new Color(0.8f, 0.95f, 1f, 0.20f);
            m.maxParticles = 1200;
            m.prewarm = true;
            Rate(d, 80f);
            Drift(d, 0.10f);
            show.dust = d;

            Transform low = Child(root, "Low fog");
            ParticleSystem f = Bits(low, "Fog", 11, new Vector3(0f, Deck + 0.18f, -1.5f), new Vector3(8f, 0.15f, 2.8f), Glow("low fog", dot, BlendMode.One, BlendMode.OneMinusSrcAlpha));
            m = f.main;
            m.startLifetime = 16f;
            m.startSpeed = 0.05f;
            m.startSize = new ParticleSystem.MinMaxCurve(1.1f, 2.4f);
            m.startColor = new Color(0.30f, 0.42f, 0.48f, 0.055f);
            m.maxParticles = 120;
            m.prewarm = true;
            Rate(f, 7f);
            Drift(f, 0.12f);
            show.lowFog = low.gameObject;

            ParticleSystem c = Bits(root, "Confetti", 23, new Vector3(0f, 4.4f, -0.4f), new Vector3(8.4f, 0.1f, 2.4f), Glow("confetti", null, BlendMode.One, BlendMode.Zero));
            m = c.main;
            m.startLifetime = 6.5f;
            m.startSpeed = 0f;
            m.startSize = new ParticleSystem.MinMaxCurve(0.03f, 0.06f);
            m.startRotation3D = true;
            m.startRotationX = m.startRotationY = m.startRotationZ = new ParticleSystem.MinMaxCurve(0f, Mathf.PI * 2f);
            m.startColor = new ParticleSystem.MinMaxGradient(Rainbow()) { mode = ParticleSystemGradientMode.RandomColor };
            m.gravityModifier = 0.055f;
            m.maxParticles = 1500;
            Rate(c, 170f);
            Drift(c, 0.45f);
            ParticleSystem.RotationOverLifetimeModule spin = c.rotationOverLifetime;
            spin.enabled = true;
            spin.separateAxes = true;
            spin.x = spin.y = new ParticleSystem.MinMaxCurve(2f, 7f);
            c.GetComponent<ParticleSystemRenderer>().alignment = ParticleSystemRenderSpace.Local;
            show.confetti = c;
        }

        static ParticleSystem Bits(Transform parent, string name, uint seed, Vector3 at, Vector3 box, Material m)
        {
            Transform t = Child(parent, name);
            t.localPosition = at;
            var p = t.gameObject.AddComponent<ParticleSystem>();
            p.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            p.useAutoRandomSeed = false;
            p.randomSeed = seed;
            ParticleSystem.MainModule main = p.main;
            main.loop = true;
            main.playOnAwake = true;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            ParticleSystem.ShapeModule s = p.shape;
            s.enabled = true;
            s.shapeType = ParticleSystemShapeType.Box;
            s.scale = box;
            var r = t.GetComponent<ParticleSystemRenderer>();
            r.sharedMaterial = m;
            r.shadowCastingMode = ShadowCastingMode.Off;
            return p;
        }

        static void Rate(ParticleSystem p, float a) { ParticleSystem.EmissionModule e = p.emission; e.enabled = true; e.rateOverTime = a; }

        static void Drift(ParticleSystem p, float a) { ParticleSystem.NoiseModule n = p.noise; n.enabled = true; n.strength = a; n.frequency = 0.35f; n.scrollSpeed = 0.15f; }

        static Gradient Rainbow()
        {
            var g = new Gradient();
            g.SetKeys(new[] { new GradientColorKey(new Color(1f, 0.35f, 0.75f), 0f), new GradientColorKey(new Color(1f, 0.7f, 0.21f), 0.25f), new GradientColorKey(new Color(0.21f, 0.86f, 0.83f), 0.5f), new GradientColorKey(new Color(0.36f, 0.67f, 0.96f), 0.75f), new GradientColorKey(new Color(0.76f, 0.61f, 1f), 1f) },
                      new[] { new GradientAlphaKey(1f, 0f), new GradientAlphaKey(1f, 1f) });
            return g;
        }

        // ---------------------------------------------------------------- camera and picture effects
        static void Eye(Transform root, HallShow show)
        {
            Transform t = Child(root, "Camera");
            t.gameObject.tag = "MainCamera";
            var cam = t.gameObject.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.01f, 0.03f, 0.04f);
            cam.nearClipPlane = 0.08f;
            cam.farClipPlane = 40f;
            cam.allowHDR = true;
            t.gameObject.AddComponent<AudioListener>();
            UniversalAdditionalCameraData more = cam.GetUniversalAdditionalCameraData();
            more.renderPostProcessing = true;
            more.antialiasing = AntialiasingMode.SubpixelMorphologicalAntiAliasing;
            show.eye = t.gameObject.AddComponent<HallCamera>();
            t.position = show.eye.views[0].from;
            t.rotation = Quaternion.LookRotation(show.eye.views[0].to - show.eye.views[0].from);
            show.label = Words(t, "Label", new Vector3(-0.60f, 0.335f, 0.9f), 0.0019f, new Color(0.7f, 0.95f, 0.95f), TextAnchor.UpperLeft);
            show.label.alignment = TextAlignment.Left;
        }

        static void Effects(Transform root, HallShow show)
        {
            VolumeProfile film = Profile("film look");
            var bloom = Add<Bloom>(film);
            bloom.threshold.Override(1.0f);
            bloom.intensity.Override(0.75f);
            bloom.scatter.Override(0.68f);
            Add<Tonemapping>(film).mode.Override(TonemappingMode.ACES);
            var tone = Add<ColorAdjustments>(film);
            tone.postExposure.Override(0.35f);
            tone.contrast.Override(8f);
            tone.saturation.Override(4f);
            var split = Add<SplitToning>(film);
            split.shadows.Override(new Color(0.42f, 0.52f, 0.56f));
            split.highlights.Override(new Color(0.56f, 0.51f, 0.46f));
            var edge = Add<Vignette>(film);
            edge.intensity.Override(0.32f);
            edge.smoothness.Override(0.45f);
            var grain = Add<FilmGrain>(film);
            grain.type.Override(FilmGrainLookup.Thin1);
            grain.intensity.Override(0.18f);
            Add<ChromaticAberration>(film).intensity.Override(0.07f);
            show.film = Over(root, "Film look (level 9)", film, 1f);

            VolumeProfile move = Profile("motion blur");
            var blur = Add<MotionBlur>(move);
            blur.quality.Override(MotionBlurQuality.Medium);
            blur.intensity.Override(0.35f);
            show.blur = Over(root, "Motion blur (level 8)", move, 2f);
        }

        static VolumeProfile Profile(string name)
        {
            var p = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(p, Made + "/" + name + ".asset");
            return p;
        }

        static T Add<T>(VolumeProfile p) where T : VolumeComponent
        {
            T c = p.Add<T>();
            c.name = typeof(T).Name;
            if (!AssetDatabase.Contains(c)) AssetDatabase.AddObjectToAsset(c, p);      // otherwise the setting is lost when Unity closes
            EditorUtility.SetDirty(p);
            return c;
        }

        static Volume Over(Transform root, string name, VolumeProfile p, float priority)
        {
            var v = Child(root, name).gameObject.AddComponent<Volume>();
            v.isGlobal = true;
            v.priority = priority;
            v.sharedProfile = p;
            return v;
        }

        /// <summary>Level 0: one plain block for everything.</summary>
        static void Blocks(Transform shapes, Transform blocks)
        {
            Material floor = Lit("block floor", new Color(0.42f, 0.29f, 0.19f), 0.9f, 0f, 0f), wall = Lit("block wall", new Color(0.54f, 0.57f, 0.56f), 0.9f, 0f, 0f), dark = Lit("block dark", new Color(0.20f, 0.22f, 0.24f), 0.9f, 0f, 0f), seat = Lit("block seat", new Color(0.14f, 0.26f, 0.30f), 0.9f, 0f, 0f), man = Lit("block person", new Color(0.22f, 0.26f, 0.30f), 0.9f, 0f, 0f), back = Lit("block back", new Color(0.11f, 0.27f, 0.32f), 0.9f, 0f, 0f);
            Block(blocks, new Vector3(0f, -0.05f, 5f), new Vector3(10.4f, 0.1f, 17.4f), floor);
            Block(blocks, new Vector3(0f, 0.31f, -1.8f), new Vector3(8.6f, 0.62f, 3.6f), dark);
            Block(blocks, new Vector3(-5.25f, 2.35f, 5f), new Vector3(0.1f, 4.7f, 17.4f), wall);
            Block(blocks, new Vector3(5.25f, 2.35f, 5f), new Vector3(0.1f, 4.7f, 17.4f), wall);
            Block(blocks, new Vector3(0f, 2.35f, -3.65f), new Vector3(10.4f, 4.7f, 0.1f), back);
            Block(blocks, new Vector3(0f, 3.86f, TrussZ), new Vector3(9f, 0.29f, 0.29f), wall);
            foreach (MeshRenderer r in shapes.GetComponentsInChildren<MeshRenderer>())
            {
                string n = r.gameObject.name;
                if (n == "Hall" || n == "LCD" || n == "Beam" || n == "Arm" || n == "Cone" || n.StartsWith("Name") || n.StartsWith("Singer") || n.StartsWith("Microphone")) continue;
                Bounds b = r.bounds;
                Block(blocks, b.center, b.size, n == "Chair" ? seat : n == "Person" || n.StartsWith("Team member") ? man : dark);
            }
            GameObject lcd = shapes.Find("LCD").gameObject;
            GameObject copy = Object.Instantiate(lcd, blocks);
            copy.transform.SetPositionAndRotation(lcd.transform.position, lcd.transform.rotation);
        }

        static void Block(Transform parent, Vector3 at, Vector3 size, Material m)
        {
            GameObject g = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Object.DestroyImmediate(g.GetComponent<Collider>());
            g.transform.SetParent(parent, false);
            g.transform.position = at;
            g.transform.localScale = size;
            g.GetComponent<Renderer>().sharedMaterial = m;
        }

        // ---------------------------------------------------------------- materials and pictures made by code
        static Material Coat(string name)
        {
            name = name.Replace(" (Instance)", "");
            Paint q;
            if (!Paints.TryGetValue(name, out q)) q = new Paint(0.4f, 0.4f, 0.4f, 0.7f, 0f, 0f);
            return Lit(name, q.c, q.rough, q.metal, q.glow);
        }

        static Material Lit(string name, Color linear, float roughness, float metal, float glow)
        {
            Material m;
            if (mats.TryGetValue(name, out m)) return m;
            m = new Material(Shader.Find("Universal Render Pipeline/Lit"));
            m.SetColor("_BaseColor", glow > 0f ? Color.black : linear.gamma);
            m.SetFloat("_Smoothness", 1f - roughness);
            m.SetFloat("_Metallic", metal);
            if (glow > 0f || name.StartsWith("lamp"))
            {
                m.EnableKeyword("_EMISSION");
                m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive;
                m.SetColor("_EmissionColor", linear * glow);
            }
            if (name == "floor" || name == "planks" || name == "slat" || name == "wood")
            {
                m.SetTexture("_BaseMap", wood);
                m.SetTextureScale("_BaseMap", Vector2.one * (name == "slat" ? 1.6f : 1f / 2.48f));
            }
            else if (name == "wall" || name == "ceiling" || name == "panel" || name == "curtain" || name == "skirt" || name.StartsWith("cloth") || name.StartsWith("scarf"))
            {
                m.SetTexture("_BaseMap", rough);
                m.SetTextureScale("_BaseMap", Vector2.one * (name.StartsWith("cloth") || name.StartsWith("scarf") ? 6f : 1.4f));
            }
            if (name == "curtain") { m.SetFloat("_Cull", (float)CullMode.Off); m.doubleSidedGI = true; }
            mats[name] = m;
            return Save(m, name);
        }

        static Material Glow(string name, Texture2D picture, BlendMode a, BlendMode b)
        {
            var m = new Material(Shader.Find("PATeam/Glow"));
            if (picture != null) m.SetTexture("_MainTex", picture);
            m.SetFloat("_Src", (float)a);
            m.SetFloat("_Dst", (float)b);
            m.SetFloat("_Write", b == BlendMode.Zero ? 1f : 0f);
            if (b == BlendMode.Zero) m.renderQueue = 2450;
            return Save(m, name);
        }

        static T Save<T>(T thing, string name) where T : Object
        {
            thing.name = name;
            string end = thing is Material ? ".mat" : thing is RenderTexture ? ".renderTexture" : ".asset";
            AssetDatabase.CreateAsset(thing, AssetDatabase.GenerateUniqueAssetPath(Made + "/" + name + end));
            return thing;
        }

        delegate Color Draw(float u, float v);

        static Texture2D Picture(int n, bool repeat, Draw f)
        {
            var t = new Texture2D(n, n, TextureFormat.RGBA32, true) { wrapMode = repeat ? TextureWrapMode.Repeat : TextureWrapMode.Clamp, anisoLevel = 6 };
            var c = new Color[n * n];
            for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) c[y * n + x] = f((x + 0.5f) / n, (y + 0.5f) / n);
            t.SetPixels(c);
            t.Apply(true);
            return t;
        }

        static float Hash(float a, float b) { float s = Mathf.Sin(a * 127.1f + b * 311.7f) * 43758.547f; return s - Mathf.Floor(s); }

        /// <summary>16 boards across, each with its own shade, grain and a dark seam.</summary>
        static Texture2D Wood()
        {
            return Picture(1024, true, (u, v) =>
            {
                float b = Mathf.Floor(u * 16f), e = u * 16f - b, o = Hash(b, 1f), row = Mathf.Floor((v + o) * 2f), f = (v + o) * 2f - row, id = Hash(b, row % 2f + 5f);
                float grain = Mathf.PerlinNoise(u * 230f + id * 40f, v * 9f + id * 7f), seam = Mathf.Min(Mathf.Min(e, 1f - e) * 0.155f, Mathf.Min(f, 1f - f) * 1.24f);
                float k = (0.62f + 0.38f * id) * (0.70f + 0.30f * grain) * Mathf.Lerp(0.35f, 1f, Mathf.InverseLerp(0.0004f, 0.003f, seam));
                return new Color(k, k, k, 1f);
            });
        }

        static Texture2D Grain()
        {
            return Picture(256, true, (u, v) => { float k = 0.80f + 0.12f * Mathf.PerlinNoise(u * 60f, v * 60f) + 0.08f * Hash(Mathf.Floor(u * 256f), Mathf.Floor(v * 256f)); return new Color(k, k, k, 1f); });
        }

        static Texture2D Dot()
        {
            return Picture(64, false, (u, v) => { float r = Mathf.Clamp01(1f - 2f * new Vector2(u - 0.5f, v - 0.5f).magnitude); return new Color(1f, 1f, 1f, r * r * (3f - 2f * r)); });
        }

        static Texture2D Ring()
        {
            return Picture(256, false, (u, v) =>
            {
                float x = u - 0.5f, y = v - 0.5f, r = Mathf.Sqrt(x * x + y * y) * 2f, a = Mathf.Repeat(Mathf.Atan2(y, x) / (Mathf.PI * 2f), 1f);
                float line = Mathf.Clamp01(1f - Mathf.Abs(r - 0.94f) / 0.022f) * (a < 0.78f ? 1f : 0.1f);
                return new Color(line, line, line, 1f);
            });
        }

        /// <summary>What a moving head can throw: 1 dots, 2 star, 3 bars, 4 swirl.</summary>
        static Texture2D Pattern(int kind)
        {
            return Picture(256, false, (u, v) =>
            {
                float x = (u - 0.5f) * 2.1f, y = (v - 0.5f) * 2.1f, r = Mathf.Sqrt(x * x + y * y), a = Mathf.Atan2(y, x), k = 0f;
                if (kind == 1)
                {
                    k = Edge(0.23f - r);
                    for (int i = 0; i < 6; i++) { float b = i * Mathf.PI / 3f; k = Mathf.Max(k, Edge(0.21f - new Vector2(x - 0.62f * Mathf.Cos(b), y - 0.62f * Mathf.Sin(b)).magnitude)); }
                }
                else if (kind == 2) k = Edge(Mathf.Lerp(0.95f, 0.36f, Mathf.Abs(Mathf.Repeat(a / 1.25664f + 0.5f, 1f) - 0.5f) * 2f) - r);
                else if (kind == 3) k = Edge(0.5f - Mathf.Abs(Mathf.Repeat(x * 2.4f + 0.5f, 1f) - 0.5f) * 2f);
                else k = Edge(0.45f - Mathf.Abs(Mathf.Repeat(a / 1.5708f + r * 1.35f, 1f) - 0.5f) * 2f);
                k *= Edge(0.98f - r);
                return new Color(k, k, k, k);
            });
        }

        static float Edge(float d) { return Mathf.Clamp01(0.5f + d / 0.08f); }

        /// <summary>The body of a beam, open at both ends, pointing down.</summary>
        static Mesh Cone(float top, float bottom, float length, int sides)
        {
            var v = new List<Vector3>();
            var n = new List<Vector3>();
            var uv = new List<Vector2>();
            var t = new List<int>();
            const int Rows = 14;
            float lean = (bottom - top) / length;
            for (int r = 0; r <= Rows; r++)
                for (int s = 0; s <= sides; s++)
                {
                    float k = r / (float)Rows, a = s / (float)sides * Mathf.PI * 2f, q = Mathf.Lerp(top, bottom, k);
                    v.Add(new Vector3(Mathf.Cos(a) * q, -k * length, Mathf.Sin(a) * q));
                    n.Add(new Vector3(Mathf.Cos(a), lean, Mathf.Sin(a)).normalized);
                    uv.Add(new Vector2(s / (float)sides, k));
                }
            for (int r = 0; r < Rows; r++)
                for (int s = 0; s < sides; s++)
                {
                    int a = r * (sides + 1) + s, b = a + sides + 1;
                    t.AddRange(new[] { a, a + 1, b, a + 1, b + 1, b });
                }
            var m = new Mesh { name = "beam" };
            m.SetVertices(v);
            m.SetNormals(n);
            m.SetUVs(0, uv);
            m.SetTriangles(t, 0);
            m.RecalculateBounds();
            return m;
        }
    }
}
