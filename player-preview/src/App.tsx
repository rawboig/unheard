import { useEffect } from "react";
import shell from "./legacy/app-shell.html?raw";

export default function App() {
  useEffect(() => {
    // Temporary compatibility runtime: keeps current workflows alive while
    // individual screens and state are migrated into React components.
    void import("./legacy/runtime.js");
  }, []);

  return <div id="unheard-legacy-root" dangerouslySetInnerHTML={{ __html: shell }} />;
}
