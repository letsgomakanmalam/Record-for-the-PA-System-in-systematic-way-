using UnityEngine;

namespace PATeam
{
    /// <summary>The camera has weight: it needs time to start and to stop. Level 8 switches the weight on.</summary>
    [RequireComponent(typeof(Camera))]
    public class HallCamera : MonoBehaviour
    {
        [System.Serializable]
        public struct View { public string name; public Vector3 from, to; public float fov; }

        // x is mirrored against the web page, because Unity counts x the other way round
        public View[] views =
        {
            new View { name = "Our desk", from = new Vector3(-0.42f, 2.30f, 12.35f), to = new Vector3(0f, 1.66f, 0f), fov = 47f },
            new View { name = "Seat", from = new Vector3(0.35f, 1.66f, 6.2f), to = new Vector3(0f, 2.05f, -2f), fov = 52f },
            new View { name = "Stage", from = new Vector3(-2.35f, 1.95f, 4.4f), to = new Vector3(0.25f, 1.80f, -1.4f), fov = 54f },
            new View { name = "Side", from = new Vector3(4.45f, 3.0f, 7.2f), to = new Vector3(-0.8f, 1.4f, -1.0f), fov = 50f },
            new View { name = "Singer", from = new Vector3(-0.25f, 2.14f, -0.70f), to = new Vector3(0f, 1.20f, 6.8f), fov = 60f },
        };

        public int view;
        public bool weight = true;

        Camera cam;
        Vector3 look, speedFrom, speedTo;
        float speedFov;

        public string ViewName { get { return views[view].name; } }

        void Awake()
        {
            cam = GetComponent<Camera>();
            transform.position = views[view].from;
            look = views[view].to;
            cam.fieldOfView = views[view].fov;
        }

        public void Next() { view = (view + 1) % views.Length; }

        void LateUpdate()
        {
            View v = views[view];
            float t = Time.time, slow = weight ? 0.85f : 0.12f;
            Vector3 from = v.from, to = v.to;
            if (weight)
            {
                // a slow swing around the point we look at, and a little breath in the hand
                Quaternion swing = Quaternion.Euler(0.7f * Mathf.Sin(t * 0.23f + 1f), 2.9f * Mathf.Sin(t * 0.17f), 0f);
                from = to + swing * (from - to) + new Vector3(0.010f * Mathf.Sin(t * 1.1f), 0.008f * Mathf.Sin(t * 1.43f + 2f), 0f);
            }
            transform.position = Vector3.SmoothDamp(transform.position, from, ref speedFrom, slow);
            look = Vector3.SmoothDamp(look, to, ref speedTo, slow);
            cam.fieldOfView = Mathf.SmoothDamp(cam.fieldOfView, v.fov, ref speedFov, slow);
            transform.rotation = Quaternion.LookRotation(look - transform.position, Vector3.up);
        }
    }
}
