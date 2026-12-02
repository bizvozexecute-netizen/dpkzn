"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Окно с видео из бокса (Моушен v10): луп без звука. До старта — постер.
 * Десктоп с мышью — autoplay muted после события load (LCP уже зафиксирован);
 * телефон — запуск по нажатию; reduced-motion, Save-Data и 2G/3G — только
 * постер, ролик не грузится.
 */
export default function HeroLoopWindow({ poster, videoBase }: { poster: string; videoBase: string }) {
  const [on, setOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [allowed, setAllowed] = useState(false);
  // Постер окна грузится после load: он не должен делить канал с постером
  // hero (LCP) на медленной мобильной сети.
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const done = () => setLoaded(true);
    if (document.readyState === "complete") {
      const t = window.setTimeout(done, 0);
      return () => window.clearTimeout(t);
    }
    window.addEventListener("load", done, { once: true });
    return () => window.removeEventListener("load", done);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || (conn?.effectiveType && ["slow-2g", "2g", "3g"].includes(conn.effectiveType))) return;
    // Кнопка запуска появляется после гидрации (без синхронного setState в эффекте)
    const t = window.setTimeout(() => setAllowed(true), 0);
    if (!window.matchMedia("(min-width: 1024px) and (hover: hover)").matches) return () => window.clearTimeout(t);
    const go = () => window.setTimeout(() => setOn(true), 300);
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("load", go);
    };
  }, []);

  const mobile = typeof window !== "undefined" && !window.matchMedia("(min-width: 1024px)").matches;
  const base = mobile ? `${videoBase}-m` : videoBase;

  return (
    <div className="home-loop">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {loaded && <img src={poster} alt="" width={240} height={135} loading="lazy" decoding="async" className="home-loop__media" />}
      {on && (
        <video
          ref={ref}
          autoPlay
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          onPlaying={() => setPlaying(true)}
          className={`home-loop__media home-loop__video${playing ? " is-on" : ""}`}
        >
          <source src={`${base}.webm`} type="video/webm" />
          <source src={`${base}.mp4`} type="video/mp4" />
          <source src={`${videoBase}.mp4`} type="video/mp4" />
        </video>
      )}
      {!on && allowed && (
        <button type="button" className="home-loop__play" onClick={() => setOn(true)} aria-label="Включить видео из бокса">
          <span aria-hidden="true">▶</span>
        </button>
      )}
      <span className="home-loop__cap">Из бокса · полировка</span>
    </div>
  );
}
