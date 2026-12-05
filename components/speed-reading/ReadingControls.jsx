'use client';

import { Icon } from '@/components/Icon.jsx';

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
