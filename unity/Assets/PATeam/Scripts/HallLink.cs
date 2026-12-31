using System.Collections;
using UnityEngine;
using UnityEngine.Networking;

namespace PATeam
{
    /// <summary>Reads tonight's note from the PC program (server.py) on this same PC, two times a second. It only reads.</summary>
    public class HallLink : MonoBehaviour
    {
        public HallShow show;
        public string address = "http://localhost:8080/api/hall";
        [Tooltip("Seconds between two questions to the PC program")]
        public float every = 0.5f;

        public bool Connected { get; private set; }

        IEnumerator Start()
        {
            string last = "";
            while (true)
            {
                using (UnityWebRequest ask = UnityWebRequest.Get(address))
                {
                    ask.timeout = 3;
                    yield return ask.SendWebRequest();
                    Connected = ask.result == UnityWebRequest.Result.Success;
                    if (Connected && ask.downloadHandler.text != last)
                    {
                        last = ask.downloadHandler.text;
                        HallNote note = null;
                        try { note = JsonUtility.FromJson<HallNote>(last); }
                        catch (System.ArgumentException e) { Debug.LogWarning("PA Team: the answer could not be read. " + e.Message); }
                        if (note != null) show.Use(note);
                    }
                }
                yield return new WaitForSeconds(Connected ? every : 4f);
            }
        }
    }
}
