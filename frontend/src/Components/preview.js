import { useRef, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import "./Preview.css";

// preset swatch colours
const SWATCHES = [
  { hex: "#ffffff", label: "White", border: "1px solid #ccc" },
  { hex: "#f9d0e0", label: "Pink" },
  { hex: "#cdf2e7", label: "Mint" },
  { hex: "#d0e8f9", label: "Sky" },
  { hex: "#f9ecd0", label: "Cream" },
  { hex: "#e0d0f9", label: "Lavender" },
  { hex: "#1a1a1a", label: "Black" },
];

function Preview() {
  const location = useLocation();
  const mergedImage = location.state?.mergedImage; //safely gets the merged image from the location.state

  // colour picker
  const [colour, setColour] = useState("#FFFFFF");
  // track which preset swatch is active (null if using custom colour)
  const [activeSwatch, setActiveSwatch] = useState("#ffffff");

  function handleColourChange(event) {
    setColour(event.target.value);
    setActiveSwatch(null); // deselect preset when typing a custom colour
  }

  function handleSwatchClick(hex) {
    setColour(hex);
    setActiveSwatch(hex);
  }

  // canvas fn.s
  const canvasRef = useRef(null);
  const [filledImageUrl, setFilledImageUrl] = useState(null);

  useEffect(() => {
    if (!mergedImage) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const image = new Image();
    image.onload = () => {
      const border = 40;

      canvas.width = image.width + border * 2;
      canvas.height = image.height + border * 2;

      ctx.fillStyle = colour;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.drawImage(image, border, border, image.width, image.height);

      const finalUrl = canvas.toDataURL("image/png");
      setFilledImageUrl(finalUrl);
    };

    image.src = mergedImage;
  }, [mergedImage, colour]);

  return (
    <div className="preview-container">
      <h1>Image Preview</h1>
      <canvas ref={canvasRef} style={{ display: "none" }} />

      {filledImageUrl ? (
        <div className="preview-layout">
          {/* left: the photostrip */}
          <div className="Final-Image">
            <img src={filledImageUrl} alt="Photostrip" />
          </div>

          {/* right: controls */}
          <div className="preview-side">
            <div className="colour-picker">
              <label>Select a Colour: </label>

              {/* preset swatches */}
              <div className="colour-swatches">
                {SWATCHES.map(({ hex, label, border }) => (
                  <div
                    key={hex}
                    className={`colour-swatch${activeSwatch === hex ? " active" : ""}`}
                    style={{
                      background: hex,
                      border:
                        activeSwatch === hex
                          ? "2px solid #de4bb0"
                          : border || "2px solid transparent",
                    }}
                    title={label}
                    onClick={() => handleSwatchClick(hex)}
                  />
                ))}
              </div>

              {/* divider */}
              <div className="colour-divider">or pick custom</div>

              {/* manual colour input */}
              <div className="colour-custom-row">
                <input
                  type="color"
                  value={colour}
                  onChange={handleColourChange}
                />
                <span className="colour-hex-out">{colour}</span>
              </div>
            </div>

            <a
              className="btn-primary"
              href={filledImageUrl}
              download="photostrip.png"
            >
              Download
            </a>
            <Link className="btn-ghost" to="/">
              Return to Camera
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p>No image found. Return to camera.</p>
          <Link className="btn-ghost" to="/">
            Return to Camera
          </Link>
        </>
      )}
    </div>
  );
}

export default Preview;