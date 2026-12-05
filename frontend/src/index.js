import ReactDOM from "react-dom/client";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import "./index.css";
import App from "./App";
import Preview from "./Components/preview";
import CustomWebcam from "./Components/CustomWebcam";
import { FlickeringGrid } from "./Components/ui/flickering-grid";
// theme.css goes LAST so it wins over the component stylesheets above
import "./theme.css";

const root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  <Router>
    <div style={{ position: "relative", minHeight: "100vh" }}>
      <div style={{ position: "fixed", inset: 0, zIndex: -1 }}>
        {/* calmer, softer grid so the glass panels read clearly */}
        <FlickeringGrid
          color="rgb(226, 160, 190)"
          maxOpacity={0.28}
          flickerChance={0.15}
          squareSize={15}
          gridGap={12}
        />
        {/* soft white + faint teal wash over the grid */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background:
              "radial-gradient(120% 80% at 50% 0%, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 60%), linear-gradient(180deg, rgba(208,236,233,0.28), rgba(244,230,238,0) 55%)",
          }}
        />
      </div>
      <Routes>
        <Route index element={<App />} />
        <Route path="/preview" element={<Preview />} />
        <Route path="/photobooth" element={<CustomWebcam />} />
      </Routes>
    </div>
  </Router>
);