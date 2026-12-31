using UnityEngine;

namespace PATeam
{
    /// <summary>One moving head: the arm turns left and right, the lamp tilts. The spot light and the beam in the air hang on the lamp.</summary>
    public class HallHead : MonoBehaviour
    {
        public Transform yoke;
        public Transform lamp;
        public Light spot;
        public Renderer beam;
        public Renderer lens;
        public int lensSlot;             // which material of the lamp is the glass
        public Texture2D[] patterns;      // Open, Dots, Star, Bars, Swirl

        static readonly string[] Names = { "Open", "Dots", "Star", "Bars", "Swirl" };
        static readonly int ColorId = Shader.PropertyToID("_Color");
        static readonly int EmissionId = Shader.PropertyToID("_EmissionColor");

        MaterialPropertyBlock beamBlock, lensBlock;
        float spin;

        /// <summary>Turns the motors so the lamp points at a place in the hall.</summary>
        public void Aim(Vector3 target)
        {
            Vector3 d = (target - lamp.position).normalized;
            float pan = Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg;
            float tilt = Mathf.Acos(Mathf.Clamp(-d.y, -1f, 1f)) * Mathf.Rad2Deg;
            yoke.rotation = Quaternion.Euler(0f, pan, 0f);
            lamp.localRotation = Quaternion.Euler(-tilt, 0f, 0f);
        }

        /// <param name="colour">colour of the light (linear)</param>
        /// <param name="power">0 to 1</param>
        /// <param name="haze">how much of the beam you see in the air, 0 to 1</param>
        public void Shine(Color colour, float power, string gobo, float haze, bool shadows, float dt)
        {
            if (beamBlock == null) { beamBlock = new MaterialPropertyBlock(); lensBlock = new MaterialPropertyBlock(); }
            int k = Mathf.Max(0, System.Array.IndexOf(Names, gobo));
            spin += dt * (gobo == "Swirl" ? 50f : 20f);

            spot.enabled = power > 0.002f;
            spot.color = colour.gamma;
            spot.intensity = power * 260f;
            spot.shadows = shadows ? LightShadows.Soft : LightShadows.None;
            spot.cookie = patterns != null && k > 0 && k < patterns.Length ? patterns[k] : null;
            spot.transform.localRotation = Quaternion.Euler(90f, 0f, spin);

            beam.enabled = haze > 0.01f && power > 0.002f;
            beamBlock.SetColor(ColorId, colour * (power * haze * 1.35f));
            beam.SetPropertyBlock(beamBlock);
            lensBlock.SetColor(EmissionId, colour * (0.15f + power * 14f));
            lens.SetPropertyBlock(lensBlock, lensSlot);
        }
    }
}
