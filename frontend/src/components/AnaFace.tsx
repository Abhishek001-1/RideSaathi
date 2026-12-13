import { useEffect, useId, useRef } from "react";
import { anaMouthLevel } from "../audio/mascot";

/**
 * What Ana is doing: idle (blinks, bobs), talking (mouth moves with her voice), listening
 * (eyes up, a glow), hearing (listening, and words are coming in: a brighter glow), held
 * (on hold: sleepy, half-closed eyes).
 */
export type AnaMood = "idle" | "talking" | "listening" | "hearing" | "held";

/**
 * Ana, drawn: a cartoon auto-rickshaw whose two headlights are her eyes and whose front grille
 * is her mouth. While she talks, the mouth opens as wide as her voice is loud at that moment
 * (anaMouthLevel); with the phone's voice, which can't be measured, it simply loops.
 */
export function AnaFace({ mood, className }: { mood: AnaMood; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const id = useId().replace(/:/g, "");

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    if (mood !== "talking") {
      svg.classList.remove("ana-loop");
      svg.style.removeProperty("--mouth");
      return;
    }
    let frame = 0;
    let open = 0;
    const tick = () => {
      const level = anaMouthLevel();
      if (level === null) {
        svg.classList.add("ana-loop");
      } else {
        svg.classList.remove("ana-loop");
        // Opens fast, closes a little slower: reads as speech, not flicker.
        open = level > open ? level : open * 0.6 + level * 0.4;
        svg.style.setProperty("--mouth", (0.12 + 0.88 * open).toFixed(3));
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [mood]);

  return (
    <svg
      ref={ref}
      className={`ana ana-${mood}${className ? ` ${className}` : ""}`}
      viewBox="0 0 120 120"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={`${id}l`}>
          <circle cx="40" cy="66" r="9" />
        </clipPath>
        <clipPath id={`${id}r`}>
          <circle cx="80" cy="66" r="9" />
        </clipPath>
      </defs>
      <circle className="ana-glow" cx="60" cy="60" r="56" />
      <ellipse className="ana-shadow" cx="60" cy="114" rx="26" ry="3.5" />
      <g className="ana-body">
        {/* Front wheel */}
        <rect x="49" y="96" width="22" height="17" rx="7" fill="#2b2b2b" />
        <rect x="56" y="100" width="8" height="9" rx="3" fill="#777" />
        {/* Body */}
        <path
          d="M20 48 H100 Q105 48 103 60 L95 96 Q93 103 86 103 H34 Q27 103 25 96 L17 60 Q15 48 20 48 Z"
          fill="#2e9e5b"
          stroke="#1d5e38"
          strokeWidth="2"
        />
        {/* Canopy */}
        <path d="M17 50 Q17 11 60 9 Q103 11 103 50 Z" fill="#ffc93c" stroke="#b8871a" strokeWidth="2" />
        <rect x="29" y="22" width="62" height="23" rx="8" fill="#bfe7f7" stroke="#2b2b2b" strokeWidth="2" />
        <path d="M36 28 L44 28 M36 33 L40 33" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="13" y="45" width="94" height="8" rx="4" fill="#2b2b2b" />
        {/* Headlight eyes */}
        {(
          [
            [40, "l"],
            [80, "r"],
          ] as const
        ).map(([cx, side]) => (
          <g key={side}>
            <circle cx={cx} cy="66" r="12.5" fill="#d9d9d9" stroke="#2b2b2b" strokeWidth="2" />
            <g clipPath={`url(#${id}${side})`}>
              <circle cx={cx} cy="66" r="9" fill="#fffbe6" />
              <g className="ana-pupil">
                <circle cx={cx} cy="67" r="4.6" fill="#222" />
                <circle cx={cx + 1.6} cy="65.2" r="1.5" fill="#fff" />
              </g>
              <rect className="ana-lid" x={cx - 10} y="56" width="20" height="20" fill="#257f49" />
            </g>
          </g>
        ))}
        {/* Grille mouth */}
        <path className="ana-smile" d="M50 85 Q60 93 70 85" fill="none" stroke="#1d2b22" strokeWidth="3" strokeLinecap="round" />
        <g className="ana-mouth">
          <rect x="47" y="80" width="26" height="15" rx="7" fill="#3a1a1a" />
          <path d="M51 80.5 V84 M56 80.5 V84.5 M60 80.5 V84.5 M64 80.5 V84.5 M69 80.5 V84" stroke="#e8e8e8" strokeWidth="2" />
          <ellipse cx="60" cy="92" rx="7" ry="3" fill="#e46a6a" />
        </g>
        <text className="ana-zz" x="96" y="20">
          z
        </text>
      </g>
    </svg>
  );
}
