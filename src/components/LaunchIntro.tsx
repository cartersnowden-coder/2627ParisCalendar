import { useEffect, useState } from "react";

const key = "gg-intro-seen";

function shouldPlay() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return false;
  try {
    return !sessionStorage.getItem(key);
  } catch {
    return false;
  }
}

export function LaunchIntro() {
  const [visible, setVisible] = useState(shouldPlay);
  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(key, "1");
    } catch {
      setVisible(false);
      return;
    }
    const dismiss = () => setVisible(false);
    const timer = window.setTimeout(dismiss, 1250);
    window.addEventListener("keydown", dismiss);
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("wheel", dismiss);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("wheel", dismiss);
    };
  }, [visible]);
  if (!visible) return null;
  return (
    <div className="launch" aria-hidden="true">
      <div className="launch-lockup">
        <div className="launch-crest">
          <svg
            viewBox="0 0 1200 640"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <rect x="24" y="24" width="1152" height="592" />
            <path d="M600 24v592M24 220h220v200H24M1176 220H956v200h220M24 54h120a280 280 0 0 1 0 532H24M1176 54h-120a280 280 0 0 0 0 532h120" />
            <circle cx="244" cy="320" r="74" />
            <circle cx="956" cy="320" r="74" />
            <circle cx="600" cy="320" r="78" />
          </svg>
          <img src="/brand/les-spurs-white.png" alt="" />
        </div>
        <strong>GLOBAL GAMES</strong>
        <span>PARIS · 2027</span>
        <i />
      </div>
    </div>
  );
}
