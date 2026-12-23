import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Measured } from "./Measured";

createRoot(document.getElementById("app")!).render(<App />);
createRoot(document.getElementById("measured")!).render(<Measured />);
