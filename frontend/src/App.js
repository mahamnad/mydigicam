import "./App.css";
import "./index.css";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiPost } from "./api";

const NAME_KEY = "digicam-username";
const COUNTS = [1, 2, 3, 4];

// remember the name between visits (fails quietly if storage is blocked)
function loadName() {
  try {
    return localStorage.getItem(NAME_KEY) || "";
  } catch {
    return "";
  }
}
function saveName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
}

// server errors have a status and a friendly message; network errors don't
function messageFor(err, fallback) {
  return err.status ? err.message || fallback : fallback;
}

function App() {
  const navigate = useNavigate();
  const [numPictures, setNumPictures] = useState(4); // default is 4 pics
  const [joinCode, setJoinCode] = useState(""); // for friends joining
  const [username, setUsername] = useState(loadName);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(null); // null | "create" | "join"

  const startSoloSession = () => {
    navigate("/photobooth", { state: { numPictures } });
  };

  // creating a session
  const createGroupSession = async () => {
    const name = username.trim();
    if (!name) {
      setError("Please enter your name first!");
      return;
    }

    setError("");
    setLoading("create");
    saveName(name);

    try {
      const data = await apiPost("/create-room", {
        username: name,
        numPictures,
      });

      navigate("/photobooth", {
        state: {
          numPictures,
          roomId: data.roomId,
          isHost: true,
          userId: data.hostId,
        },
      });
    } catch (err) {
      console.error("Creation error: ", err);
      setError(
        messageFor(err, "Couldn't reach the server. Try again in a moment!"),
      );
    } finally {
      setLoading(null);
    }
  };

  // joining a session
  const joinGroupSession = async () => {
    const name = username.trim();
    const code = joinCode.trim().toUpperCase();

    if (!name) {
      setError("Please enter your name first!");
      return;
    }
    if (!code) {
      setError("Please enter a room code!");
      return;
    }

    setError("");
    setLoading("join");
    saveName(name);

    try {
      const data = await apiPost("/join-room", {
        username: name,
        joinCode: code,
      });

      navigate("/photobooth", {
        state: { roomId: data.roomId, isHost: false, userId: data.userId },
      });
    } catch (err) {
      console.error("Join error:", err);
      setError(
        messageFor(err, "Couldn't reach the server. Try again in a moment!"),
      );
    } finally {
      setLoading(null);
    }
  };

  // enter key: join if a code is typed, otherwise create a room
  const handleFriendsSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    if (joinCode.trim()) joinGroupSession();
    else createGroupSession();
  };

  return (
    <div className="App">
      <div className="Info-Container">
        <h1>Welcome to My Digi-Cam!</h1>
      </div>

      <div className="Num-Pics">
        <span id="num-pics-label">
          Select the number of pictures you'd like to take today:
        </span>
        <div
          className="count-picker"
          role="radiogroup"
          aria-labelledby="num-pics-label"
        >
          {COUNTS.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={numPictures === n}
              className={`count-btn${numPictures === n ? " active" : ""}`}
              onClick={() => setNumPictures(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="session-options">
        {/* solo mode */}
        <div className="option-card">
          <div className="mini-strip" aria-hidden="true">
            {Array.from({ length: numPictures }, (_, i) => (
              <span key={i} />
            ))}
          </div>
          <p className="card-note">
            {numPictures} {numPictures === 1 ? "shot" : "shots"} · just you
          </p>
          <button className="pink-btn" onClick={startSoloSession}>
            Start Solo Session!
          </button>
        </div>

        {/* with friends */}
        <div className="option-card">
          <form className="form-container" onSubmit={handleFriendsSubmit}>
            <input
              placeholder="Enter your name"
              aria-label="Your name"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />

            <button
              type="button"
              className="pink-btn"
              onClick={createGroupSession}
              disabled={loading !== null}
            >
              {loading === "create" ? "Creating…" : "Create New Room!"}
            </button>

            <div className="or-divider">or join a friend's room</div>

            <div className="join-row">
              <input
                placeholder="Enter Code"
                aria-label="Room code"
                autoCapitalize="characters"
                autoComplete="off"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
              />
              <button
                type="button"
                className="btn-ghost"
                onClick={joinGroupSession}
                disabled={loading !== null}
              >
                {loading === "join" ? "Joining…" : "Join!"}
              </button>
            </div>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

export default App;
