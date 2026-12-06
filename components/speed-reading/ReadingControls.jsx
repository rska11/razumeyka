'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon.jsx';

export function useNarrator(audioRoot = '/audio/speed-reading-pilot') {
  const player = useRef(null);
  const [playing, setPlaying] = useState('');
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => () => player.current?.pause(), []);

  function stop() {
    player.current?.pause();
    player.current = null;
    setPlaying('');
    setUnavailable(false);
  }

  function play(clip) {
    const active = playing === clip;
    stop();
    if (active) return;

    const audio = new Audio(`${audioRoot}/${clip}.mp3?v=3`);
    player.current = audio;
    setPlaying(clip);
    audio.onended = () => {
      if (player.current === audio) stop();
    };
    audio.play().catch(() => {
      if (player.current !== audio) return;
      stop();
      setUnavailable(true);
    });
  }

  return { play, stop, playing, unavailable };
}

export function AudioButton({ narrator, clip, label, compact = false }) {
  const playing = narrator.playing === clip;
  const text = playing ? 'Остановить' : label;

  return (
    <button
      type="button"
      className={`srp-audio${compact ? ' srp-audio-icon' : ''}`}
      onClick={() => narrator.play(clip)}
      aria-label={playing ? `Остановить. ${label}` : label}
      title={text}
      aria-pressed={playing}
    >
      <Icon name={playing ? 'pause' : 'volume'} className="h-5 w-5" />
      {!compact && <span>{text}</span>}
    </button>
  );
}

export function Button({ children, secondary = false, ...props }) {
  return <button type="button" className={secondary ? 'srp-secondary' : 'srp-primary'} {...props}>{children}</button>;
}

export function ReadingTimer({ started = null, seconds = null, attempt, readyHint = 'Нажми кнопку, когда будешь готов читать.', children }) {
  const [elapsed, setElapsed] = useState(null);
  const running = started !== null;
  const state = running ? 'running' : seconds === null ? 'ready' : 'stopped';

  useEffect(() => {
    if (started === null) return;
    const timer = setInterval(() => setElapsed({ started, seconds: (performance.now() - started) / 1000 }), 200);
    return () => clearInterval(timer);
  }, [started]);

  const time = Math.floor(running ? (elapsed?.started === started ? elapsed.seconds : 0) : seconds ?? 0);
  const display = [Math.floor(time / 60), time % 60].map((value) => String(value).padStart(2, '0')).join(':');
  const status = running ? 'Чтение идёт' : state === 'stopped' ? 'Чтение завершено' : 'Готов к запуску';

  return (
    <div className="srp-reading-timer" data-state={state}>
      <div className="srp-reading-clock">
        <span><Icon name="clock" className="h-4 w-4" /> Секундомер</span>
        <strong role="timer" aria-label={`Время чтения ${display}`}>{display}</strong>
      </div>
      <div className="srp-reading-timer-copy">
        <div role="status" className="srp-reading-timer-status">{status}{attempt && <span> · {attempt}</span>}</div>
        <p>{running ? 'Читай вслух. Дочитаешь — нажми «Я дочитал».' : state === 'stopped' ? 'Отсчёт остановлен.' : readyHint}</p>
      </div>
      {children && <div className="srp-reading-timer-controls">{children}</div>}
    </div>
  );
}

export function ReadingTimerActions({ running, onStart, onFinish, onCancel, startLabel = 'Начать чтение', finishLabel = 'Я дочитал · остановить' }) {
  return (
    <div className="srp-actions srp-reading-actions">
      <Button data-reading-action={running ? 'stop' : 'start'} onClick={running ? onFinish : onStart}>
        <Icon name={running ? 'check' : 'play'} className="h-5 w-5" />
        {running ? finishLabel : startLabel}
      </Button>
      {running && onCancel && <button type="button" className="srp-reading-cancel" onClick={onCancel}>Отменить попытку</button>}
    </div>
  );
}

export function ContinueExercise({ label = 'Дальше', onContinue, onWithoutResult, buttonRef, children }) {
  return (
    <div className="srp-actions">
      <Button ref={buttonRef} onClick={onContinue}>{label}<Icon name="arrow" className="h-5 w-5" /></Button>
      {onWithoutResult && <Button secondary onClick={onWithoutResult}>Дальше без записи результата</Button>}
      {children}
    </div>
  );
}

export function Options({ options, selected, onPick }) {
  return (
    <div className="srp-options" role="group" aria-label="Варианты ответа">
      {options.map((option) => {
        const picked = selected === option.id;
        return (
          <button
            type="button"
            className="srp-option"
            key={option.id}
            aria-pressed={picked}
            onClick={() => onPick(option.id)}
          >
            <span className="srp-option-mark" aria-hidden="true">
              {picked && <Icon name="check" className="h-4 w-4" />}
            </span>
            {option.text}
          </button>
        );
      })}
    </div>
  );
}
