
'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';

export function Hero() {
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const video = videoRef.current;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.28) return;
      video.play().catch(() => {});
      observer.disconnect();
    }, { threshold: 0.28 });

    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  function togglePlayback() {
    const video = videoRef.current;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  return (
    <section id="top" className="home-hero" aria-labelledby="home-title">
      <div className="home-shell home-hero-grid">
        <div className="home-hero-copy">
          <p className="home-eyebrow"><span className="home-spark" aria-hidden="true" /> {'Онлайн-занятия с 3 лет'}</p>
          <h1 id="home-title" className="home-hero-title">
            <span>Ребёнок учится</span>
            <span className="home-title-violet">смело, быстро</span>
            <span>и <span className="home-title-warm">с интересом<span className="home-title-swoosh" aria-hidden="true" /></span></span>
          </h1>
          <p className="home-hero-description">
            Рисование, ментальная арифметика и подготовка к школе. Ребёнок открывает урок, играет и пробует новое в своём темпе.
          </p>
          <div className="home-hero-actions">
            <a className="home-action home-action-orange" href="#free-lessons">
              Начать бесплатно <span className="home-action-icon"><Icon name="arrow" /></span>
            </a>
            <a className="home-action home-action-lime" href="#games">
              <Icon name="gamepad" /> Играть
            </a>
          </div>
          <ul className="home-hero-notes">
            <li><Icon name="check" /> Без карты</li>
            <li><Icon name="clock" /> В удобное время</li>
          </ul>
        </div>

        <div className="home-hero-visual">
          <figure className="home-hero-video">
            <div className="home-hero-video-screen">
              <video
                ref={videoRef}
                src="/images/video1.mp4"
                poster="/images/video-poster.webp"
                preload="metadata"
                muted={muted}
                loop
                playsInline
                aria-label="Видео о занятиях на Знайтоне"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
              />
            </div>
            <figcaption>
              <span className="home-hero-video-label"><Icon name="screen" /> Как проходят занятия</span>
              <div className="home-hero-video-controls">
                <button type="button" onClick={togglePlayback} aria-label={playing ? 'Поставить видео на паузу' : 'Воспроизвести видео'}>
                  <Icon name={playing ? 'pause' : 'play'} />
                </button>
                <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? 'Включить звук' : 'Выключить звук'}>
                  <Icon name={muted ? 'volumeOff' : 'volume'} />
                </button>
              </div>
            </figcaption>
          </figure>
          <span className="home-hero-edge" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
