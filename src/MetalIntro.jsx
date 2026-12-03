import { useState, useEffect, useMemo } from "react";

const CUT_DURATION_MS = 1900;
const HOLD_DURATION_MS = 2000;
const EXIT_DURATION_MS = 700;

function buildSparks() {
  const sparks = [];
  for (let i = 0; i < 18; i++) {
    const progress = (i + 0.5) / 18;
    sparks.push({
      key: i,
      left: `${progress * 100}%`,
      top: `${100 - progress * 100}%`,
      delay: `${progress * (CUT_DURATION_MS / 1000) * 0.92}s`,
      dx: `${Math.round(-50 + Math.random() * 100)}px`,
      dy: `${Math.round(40 + Math.random() * 90)}px`,
      size: `${2 + Math.random() * 3}px`,
    });
  }
  return sparks;
}

export default function MetalIntro({ brand }) {
  const [phase, setPhase] = useState("cutting");
  const [finished, setFinished] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  const sparks = useMemo(buildSparks, []);

  useEffect(() => {
    if (finished) return undefined;

    const timers = [
      setTimeout(() => setPhase("revealed"), CUT_DURATION_MS),
      setTimeout(() => setPhase("exit"), CUT_DURATION_MS + HOLD_DURATION_MS),
      setTimeout(() => {
        try {
          sessionStorage.setItem("aok_intro_played", "1");
        } catch {
          /* private mode */
        }
        setFinished(true);
      }, CUT_DURATION_MS + HOLD_DURATION_MS + EXIT_DURATION_MS),
    ];

    document.body.style.overflow = "hidden";
    return () => {
      timers.forEach(clearTimeout);
      document.body.style.overflow = "";
    };
  }, [finished]);

  if (finished || !brand) return null;

  const namePrimary = brand.name || "AOK";
  const nameSecond = brand.nameSecond || "UNIVERSAL";

  return (
    <div
      className={`metal-intro ${phase}`}
      role="presentation"
      aria-hidden="true"
    >
      <div className="intro-plate intro-plate-top" />
      <div className="intro-plate intro-plate-bottom" />

      <div className="intro-cut-line">
        <span className="intro-cut-glow" />
      </div>

      <div className="intro-sparks" aria-hidden="true">
        {sparks.map((spark) => (
          <span
            key={spark.key}
            style={{
              left: spark.left,
              top: spark.top,
              animationDelay: spark.delay,
              "--dx": spark.dx,
              "--dy": spark.dy,
              "--size": spark.size,
            }}
          />
        ))}
      </div>

      <div className="intro-flash" />

      <div className="intro-brand">
        <h1 className="intro-name">
          <span className="intro-name-primary">{namePrimary}</span>{" "}
          <span className="intro-name-second">{nameSecond}</span>
        </h1>
        <span className="intro-underline" />
        <p className="intro-legal">
          {brand.legalName || `${namePrimary} ${nameSecond}`}
        </p>
      </div>

      <button
        type="button"
        className="intro-skip"
        onClick={() => {
          try {
            sessionStorage.setItem("aok_intro_played", "1");
          } catch {
            /* private mode */
          }
          setFinished(true);
        }}
      >
        Skip
      </button>
    </div>
  );
}
