'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';

export function Hero() {
  const videoRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [stickersVisible, setStickersVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= 0.2) {
        setStickersVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.2 });

    observer.observe(videoRef.current);
    return () => observer.disconnect();
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      video.play().catch(() => setIsPlaying(false));
    } else {
      video.pause();
    }
  }

  function toggleMute() {
    if (!videoRef.current) return;

    const nextMuted = !videoRef.current.muted;
    videoRef.current.muted = nextMuted;
    setIsMuted(nextMuted);
  }

  return (
    <section id="top" className="hero-stage relative isolate overflow-hidden pt-[122px] sm:pt-[138px] lg:pt-[154px]">
      <div className="grain-overlay pointer-events-none absolute inset-0 -z-10" />
      <div className="pointer-events-none absolute left-[-8rem] top-24 -z-10 h-[30rem] w-[30rem] rounded-full bg-brand-blue/24 blur-3xl" />
      <div className="pointer-events-none absolute right-[-8rem] top-8 -z-10 h-[32rem] w-[32rem] rounded-full bg-brand-pink/22 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-1/2 -z-10 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-brand-orange/20 blur-3xl" />

      <div className="container-pad grid min-h-[calc(100vh-88px)] items-center gap-10 pb-12 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="relative animate-rise">
          <span className="inline-flex rounded-full border-2 border-white/80 bg-white/78 px-5 py-3 text-sm font-extrabold uppercase tracking-[0.18em] text-forest-700 shadow-color backdrop-blur-xl">
            {'Онлайн-платформа для детей от\u00A03\u00A0лет'}
          </span>

          <h1 className="display-title hero-heading mt-7 max-w-4xl text-[clamp(1.75rem,8.6vw,2.9rem)] tracking-[-0.025em] sm:text-[3.35rem] lg:text-[clamp(2.65rem,4.7vw,4.35rem)]">
            <span className="block">Ребёнок <span className="text-[#12726E]">учится</span></span>
            <span className="mt-2 block w-fit bg-gradient-to-r from-[#2056BE] via-[#633FD2] to-[#A32A87] bg-clip-text text-transparent">
              смело, быстро
            </span>
            <span className="mt-2 block">
              и{' '}
              <span className="bg-gradient-to-r from-[#AE4B06] via-[#B52674] to-[#673AC4] bg-clip-text text-transparent">
                с интересом
              </span>
            </span>
          </h1>

          <p className="mt-6 max-w-2xl text-[1.08rem] font-semibold leading-8 text-ink/68 sm:text-lg">
            Самостоятельные уроки-игры по рисованию, ментальной арифметике и подготовке к школе. Ребёнок занимается в своём темпе.
          </p>

          <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:flex-wrap">
            <a href="#free-lessons" className="home-action home-action-orange min-h-[58px] px-6 text-base">
              Начать бесплатно
              <Icon name="arrow" className="h-5 w-5" />
            </a>
            <a href="#programs" className="home-action home-action-lime min-h-[58px] px-6 text-base">
              Посмотреть направления
            </a>
            <a href="#games" className="home-action home-action-lime min-h-[58px] px-6 text-base">
              <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-full bg-ink/10 text-[10px]">▶</span>
              Играть бесплатно
            </a>
          </div>

          <div className="mt-9 grid max-w-2xl grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-[22px] border border-white/80 bg-white/78 px-2.5 py-3 shadow-card sm:p-4">
              <p className="font-display text-lg font-bold text-[#2056BE] sm:text-3xl">0 ₽</p>
              <p className="mt-1 text-xs font-extrabold leading-5 text-ink/68 sm:text-sm">первые уроки</p>
            </div>
            <div className="rounded-[22px] border border-white/80 bg-white/78 px-2.5 py-3 shadow-card sm:p-4">
              <p className="font-display text-lg font-bold text-[#A32A87] sm:text-3xl">от 3</p>
              <p className="mt-1 text-xs font-extrabold leading-5 text-ink/68 sm:text-sm">лет</p>
            </div>
            <a href="/tarify" className="home-action home-action-orange flex-col items-start gap-1 rounded-[22px] px-2.5 text-left sm:p-4">
              <span className="font-display text-lg font-bold leading-7 sm:text-3xl">от 390 ₽</span>
              <span className="text-xs font-extrabold leading-5 sm:text-sm">Тарифы →</span>
            </a>
          </div>
        </div>

        <div className="relative min-h-[430px] animate-rise sm:min-h-[520px] lg:min-h-[620px]" style={{ animationDelay: '130ms' }}>
          <div className="hero-orbit absolute -inset-4 rounded-[44px] opacity-65 blur-xl" />
          <div className="absolute inset-x-5 bottom-0 top-14 rounded-[34px] bg-night shadow-luxe" />

          <div aria-hidden="true" data-stickers-visible={stickersVisible} className="pointer-events-none absolute inset-0 z-10">
            <span className="hero-sticker -right-2 -top-7 w-[82px] bg-left-top [--sticker-tilt:13deg] sm:-right-4 sm:-top-10 sm:w-[124px]" />
            <span className="hero-sticker -left-4 bottom-24 w-[66px] bg-right-top [--sticker-delay:-0.9s] [--sticker-tilt:-17deg] sm:-left-6 sm:bottom-28 sm:w-[98px]" />
            <span className="hero-sticker -bottom-7 right-[21%] w-[90px] bg-left-bottom [--sticker-delay:-1.5s] [--sticker-tilt:8deg] sm:-bottom-9 sm:w-[132px]" />
            <span className="hero-sticker -left-1 top-5 w-[46px] bg-right-bottom [--sticker-delay:-0.4s] [--sticker-tilt:-13deg] sm:-left-4 sm:top-8 sm:w-[74px]" />
          </div>

          <div className="relative ml-auto h-full max-w-[690px] overflow-hidden rounded-[34px] border-2 border-white/75 bg-white/50 p-3 shadow-luxe backdrop-blur-xl">
            <video
              ref={videoRef}
              src="/images/video1.mp4"
              poster="/images/video-poster.webp"
              autoPlay
              muted={isMuted}
              loop
              playsInline
              preload="metadata"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              aria-label="Видео занятий платформы «Знайтон»"
              className="h-[430px] w-full rounded-[22px] object-cover object-center sm:h-[520px] lg:h-[620px]"
            />
            <div className="pointer-events-none absolute inset-3 rounded-[22px] bg-gradient-to-t from-night/30 via-transparent to-white/10 ring-1 ring-white/50" />

            <button
              type="button"
              onClick={togglePlay}
              className="absolute bottom-6 left-6 z-30 flex h-[52px] w-[52px] items-center justify-center rounded-full border border-white/65 bg-white/78 text-ink shadow-luxe backdrop-blur-xl transition hover:-translate-y-1 hover:scale-105 hover:bg-white focus:outline-none focus:ring-4 focus:ring-white/40"
              aria-label={isPlaying ? 'Поставить видео на паузу' : 'Воспроизвести видео'}
            >
              <span className="text-sm font-black">{isPlaying ? 'II' : '▶'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="absolute bottom-6 right-6 z-40 flex h-[52px] min-w-[72px] items-center justify-center rounded-full border border-white/65 bg-white/90 px-4 text-ink shadow-luxe backdrop-blur-xl transition hover:-translate-y-1 hover:scale-105 hover:bg-white focus:outline-none focus:ring-4 focus:ring-white/40"
              aria-label={isMuted ? 'Включить звук' : 'Выключить звук'}
            >
              <span className="text-xs font-black uppercase tracking-[0.12em]">{isMuted ? 'Звук' : 'Тихо'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
