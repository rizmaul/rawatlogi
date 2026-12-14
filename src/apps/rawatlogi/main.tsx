import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

export function mount(root: HTMLElement) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#f6f5f0");
  createRoot(root).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
