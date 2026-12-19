import { useEffect, useState } from "react";

const backgrounds = [
  "court",
  ...Array.from({ length: 17 }, (_, i) => `paris-${i + 1}`),
];
const key = "gg-backgrounds-v1";
let remaining: string[] = [];
let last = "";

function nextBackground() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (saved && Array.isArray(saved.remaining)) {
      last = saved.last;
      remaining = backgrounds.filter(
        (id) => saved.remaining.includes(id) && id !== last,
      );
    }
  } catch {
    /* Keep an in-memory rotation when storage is unavailable. */
  }
  if (!remaining.length) remaining = [...backgrounds];
  const choices = remaining.filter((id) => id !== last);
  last = choices[Math.floor(Math.random() * choices.length)];
  remaining = remaining.filter((id) => id !== last);
  try {
    localStorage.setItem(key, JSON.stringify({ last, remaining }));
  } catch {
    /* Storage is optional. */
  }
  return last;
}

// Pick once per document, including React's development double render.
const initial = nextBackground();
export function useBackground() {
  const [background, setBackground] = useState(initial);
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone;
    if (!standalone) return;
    const resume = () => {
      if (document.visibilityState === "visible")
        setBackground(nextBackground());
    };
    document.addEventListener("visibilitychange", resume);
    return () => document.removeEventListener("visibilitychange", resume);
  }, []);
  return background;
}
