import React from "react";
import { createRoot } from "react-dom/client";
import { StarterApp } from "./StarterApp";
import "./starter.css";

export const BASE_PATH = "/starter";

export function mount(root: HTMLElement) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#111827");
  const path = window.location.pathname.replace(/\/+$/, "");
  createRoot(root).render(
    <React.StrictMode>
      <StarterApp notFound={path !== BASE_PATH} />
    </React.StrictMode>,
  );
}
