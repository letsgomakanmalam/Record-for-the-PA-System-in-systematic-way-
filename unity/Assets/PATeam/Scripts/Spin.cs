using UnityEngine;

namespace PATeam
{
    /// <summary>Turns a ceiling fan.</summary>
    public class Spin : MonoBehaviour
    {
        public float speed = 300f;
        void Update() { transform.Rotate(0f, speed * Time.deltaTime, 0f, Space.Self); }
    }
}
