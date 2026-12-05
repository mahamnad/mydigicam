import Webcam from "react-webcam";
import { useCallback, useRef, useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import mergeImages from "merge-images";
import { ref, onValue } from "firebase/database";
import { db } from "../config/firebase-config";
import { apiPost, ensureSignedIn } from "../api";
import "./CustomWebcam.css";

function CustomWebcam() {
  const webcamRef = useRef(null);
  const [participants, setParticipants] = useState([]);
  const [imgSrc, setImgSrc] = useState(null); //this is what stores image data
  //Mirroring our camera
  const [mirrored, setMirrored] = useState(false);
  //capturing image
  const [capturedImages, setCapturedImages] = useState([]);
  //counter to limit # of pics taken
  const [count, setCount] = useState(0);
  const [hasRedirected, setHasRedirected] = useState(false);

  //nav fn
  const navigate = useNavigate();
  const location = useLocation();

  // read max pictures from navigation state (passed from App) or default to 4
  const maxPics = Number(location.state?.numPictures) || 4;
  const userId = location.state?.userId;
  const roomId = location.state?.roomId;
  const isHost = location.state?.isHost;

  // if in a group session... -> talk with firebase
  useEffect(() => {
    if (!roomId) return;

    let unsubscribe = () => {};
    let cancelled = false;

    // the database rules only let signed-in room members read the room,
    // so make sure the user is signed in before listening
    ensureSignedIn()
      .then(() => {
        if (cancelled) return;

        const sessionRef = ref(db, `sessions/${roomId}`);

        // listen for updates from firebase
        unsubscribe = onValue(
          sessionRef,
          async (snapshot) => {
            const data = snapshot.val();
            if (!data) return;

            // sync participants
            const pArray = data.participants
              ? Object.values(data.participants)
              : [];
            setParticipants(pArray);
            // update photos for everyone in the room
            if (data.photos) {
              const photosArray = Object.values(data.photos);
              setCapturedImages(photosArray);
              setCount(photosArray.length);
            }

            // When session is completed, merge images locally for everyone
            if (data.status === "completed" && data.photos && !hasRedirected) {
              setHasRedirected(true);

              const photosArray = Object.values(data.photos);

              const imageWidth = 600;
              const imageHeight = 500;

              const merged = await mergeImages(
                photosArray.map((src, i) => ({
                  src,
                  x: 0,
                  y: i * imageHeight,
                })),
                {
                  width: imageWidth,
                  height: photosArray.length * imageHeight,
                },
              );

              navigate("/preview", {
                state: { mergedImage: merged },
              });
            }
          },
          (error) => {
            // usually "permission denied": not a member of this room
            console.error("Session listener error:", error);
          },
        );
      })
      .catch((error) => console.error("Sign-in error:", error));

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [roomId, navigate, hasRedirected]);

  const isMyTurn = () => {
    if (!roomId) return true;
    if (participants.length === 0) return false;

    // turn logic: index of user matches current photo count
    const turnIndex = count % participants.length;
    return participants[turnIndex]?.id === userId;
  };

  //Creating a capture fn
  const capture = useCallback(async () => {
    const imageSrc = webcamRef.current?.getScreenshot();
    if (!imageSrc) return;

    if (roomId) {
      // tell the server to add the photo to the session
      try {
        await apiPost("/add-photo", { roomId, imageSrc });
      } catch (error) {
        console.error("Capture sync error: ", error);
        if (error.status) alert(error.message);
      }
    } else {
      //otherwise, continue using local state
      setCapturedImages((prev) => [...prev, imageSrc]);
      setCount((prev) => prev + 1);
      setImgSrc(imageSrc);
    }
  }, [roomId]);

  //Making our retake fn
  const retake = () => {
    setImgSrc(null);
  };

  //button functions
  const captureButton = () => {
    if (imgSrc) {
      retake();
    } else {
      if (count >= maxPics) return;
      capture();
    }
  };

  //takes the captured images into one photostrip and passes the merged image into the next page with states
  const endSession = async () => {
    if (roomId) {
      // first ensure we have images that can be merged
      if (capturedImages.length === 0) {
        alert("No photos captured yet!");
        return;
      }
      // tell the server to finalize
      // have server update firebase status to completed
      try {
        await apiPost("/finalize-session", { roomId });
      } catch (error) {
        console.error("Finalize error:", error);
        if (error.status) alert(error.message);
      }
    } else {
      // solo session: merge images locally and user redirects themselves
      const imageWidth = 600;
      const imageHeight = 500;
      const merged = await mergeImages(
        capturedImages.map((src, i) => ({
          src,
          x: 0,
          y: i * imageHeight,
        })),
        { width: imageWidth, height: capturedImages.length * imageHeight },
      );
      navigate("/preview", { state: { mergedImage: merged } });
    }
  };

  return (
    <div className="Display">
      <div className="Booth-Layout">
        <div className="Container">
          <h1>Photobooth!</h1>
          {/* room code badge — only shows in group sessions */}
          <h2>{roomId && `- Room: ${roomId}`}</h2>
          <div className="Camera-Feed">
            {imgSrc ? (
              <img src={imgSrc} alt="webcam" />
            ) : (
              <Webcam
                height={320}
                width={480}
                ref={webcamRef}
                mirrored={mirrored}
                screenshotFormat="image/jpeg"
                screenshotQuality={0.8}
              />
            )}
          </div>

          <div className="controls">
            <div className="checkbox">
              <input
                type="checkbox"
                checked={mirrored}
                onChange={(e) => setMirrored(e.target.checked)}
                id="mirror-toggle"
              />
              <label htmlFor="mirror-toggle">Mirror</label>
            </div>
            <div className="btn-container">
              {count < maxPics && (
                <>
                  {isMyTurn() ? (
                    <button className="pink-btn" onClick={captureButton}>
                      {imgSrc ? "Next Photo" : "Capture Photo"}
                    </button>
                  ) : (
                    <p>
                      Waiting for{" "}
                      {participants[count % participants.length]?.name}'s
                      turn...
                    </p>
                  )}
                </>
              )}

              {/* display end session button only if user is in solo mode or is host of a session*/}
              {count === maxPics && (!roomId || isHost) && (
                <button className="pink-btn" onClick={endSession}>End Session</button>
              )}

              {/* else, waiting message */}
              {count === maxPics && roomId && !isHost && (
                <p>Waiting for host to generate strip...</p>
              )}
            </div>
          </div>
        </div>
        <div className="Mini-Gallery">
          {/*captured images on the side */}
          <div className="Strip-preview">
            {capturedImages.map(
              (
                img,
                index /*formats images into a certain dimension & presentation*/,
              ) => (
                <img
                  key={index}
                  src={img}
                  alt={`capture-${index}`}
                />
              ),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default CustomWebcam;