import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import NativeLifecycle from "./mobile/NativeLifecycle";
import "./mobile/mobile.css";
import "./styles.css";
import "./workspace.css";
import "./premium-depth.css";
import "./account.css";
// Tailwind goes last so it can see the tokens defined by the sheets above.
import "./tailwind.css";
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <NativeLifecycle />
    <App />
  </BrowserRouter>,
);
