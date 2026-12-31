using System;
using UnityEngine;

namespace PATeam
{
    /// <summary>How the hall looks in one song. The same words and numbers as in the team note.</summary>
    [Serializable]
    public class SongLook
    {
        public string title = "Song";
        public string singer = "";
        public string mood = "calm";      // calm, warm, happy, power, finale
        public string color = "Blue";
        public float[] rgb = { 0.27f, 0.43f, 1f };
        public string move = "still";     // still, sweep, circle, eight, nod
        public string gobo = "Open";      // Open, Dots, Star, Bars, Swirl
        public float dim = 45f;           // 0 to 100
        public float speed = 20f;         // 0 to 100
        public float bpm = 70f;
        public int mics = 1;

        public SongLook() { }

        public SongLook(string title, string singer, string mood, float r, float g, float b, string move, string gobo, float dim, float speed, float bpm, int mics)
        {
            this.title = title; this.singer = singer; this.mood = mood; rgb = new[] { r, g, b };
            this.move = move; this.gobo = gobo; this.dim = dim; this.speed = speed; this.bpm = bpm; this.mics = mics;
        }

        /// <summary>The colour as light (linear), a little white mixed in so faces stay visible.</summary>
        public Color Light
        {
            get
            {
                Color c = rgb != null && rgb.Length > 2 ? new Color(rgb[0], rgb[1], rgb[2]) : Color.white;
                return Color.Lerp(c.linear, Color.white, 0.05f);
            }
        }
    }

    /// <summary>The answer of the PC program at /api/hall.</summary>
    [Serializable]
    public class HallNote
    {
        public int now = -1;              // which song is playing, -1 when none
        public int heads = 4;
        public SongLook[] songs = new SongLook[0];
        public string[] people = new string[0];
    }

    public static class Songs
    {
        /// <summary>Examples, used until the PC program is connected.</summary>
        public static SongLook[] Examples()
        {
            return new[]
            {
                new SongLook("Quiet Sea", "Calm, slow song", "calm", 0.27f, 0.43f, 1.00f, "still", "Open", 45, 18, 70, 1),
                new SongLook("Hand in Hand", "Warm, slow song", "warm", 1.00f, 0.59f, 0.16f, "sweep", "Open", 60, 18, 70, 2),
                new SongLook("Night Drive", "Happy, medium speed", "happy", 1.00f, 0.35f, 0.75f, "circle", "Dots", 80, 45, 100, 2),
                new SongLook("Fire Up", "Power, fast song", "power", 1.00f, 0.19f, 0.19f, "eight", "Star", 100, 80, 130, 2),
                new SongLook("New Year", "Finale, everyone", "finale", 0.20f, 0.89f, 1.00f, "sweep", "Open", 100, 60, 130, 5),
            };
        }
    }
}
