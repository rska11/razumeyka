'use client';

// Проигрыватель одного урока ментальной арифметики.
// Всё происходит на экране: наставник объясняет, ребёнок двигает бусины
// интерактивного абакуса и отвечает на вопросы кнопками. В конце — «покажи
// родителю» (живая похвала вместо оценок), как в уроках рисования.
//
// Типы шагов (контракт описан в data/mental-lessons.js):
//   teach — объяснение с показом числа на абакусе (или картинки-эмодзи для дня 0);
//   set   — «набери число» на интерактивном абакусе (авто-проверка);
//   read  — «какое число на абакусе?» с кнопками-вариантами;
//   flash — флеш-карты (числа мелькают, ребёнок называет);
//   solve — пример-цепочка, опционально с абакусом-помощником;
//   count — «посчитай предметы» (эмодзи, без абакуса — ступень 0).
//   compare — сравни два абакуса и выбери, где число больше;
//   missing — найди пропавшее число в короткой последовательности.
//
// paceFactor — возрастной множитель темпа (mentalAgeBands): растягивает показ
// флеш-карт для младших. Контент от возраста не меняется.

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Soroban, columnsFor } from './Soroban.jsx';
import { reachGoal } from '@/lib/metrika';
import { mentalWorkshopScenes } from '@/data/mental-lessons.js';
import { FIVE_FORMULAS, formulaForMove, sorobanMoveParts } from '@/lib/mental-formulas.js';

const FRAME_ANSWERS = ['Стало меньше', 'Без изменений', 'Стало больше'];
const SIDE_ANSWERS = ['Справа', 'Равны', 'Слева'];
const NumericEntry = createContext({ manual: false, turn: 0 });
const PRAISE = ['Верно!', 'Точно!', 'Получилось!', 'Отличный ход!', 'Так и есть!', 'Хороший счёт!'];
const RETRY = ['Проверь последний ход.', 'Сверь знак и промежуточное число.', 'Прикинь, сколько бусин переместится.', 'Вернись к числу перед последним знаком.', 'Посчитай ещё раз в своём темпе.'];

function chainSum(chain) {
  return chain.reduce((a, b) => a + b, 0);
}

function chainLabel(chain) {
  return chain
    .map((n, i) => (i === 0 ? String(n) : n < 0 ? ` − ${Math.abs(n)}` : ` + ${n}`))
    .join('');
}

function compareLabel(left, right) {
  return `${left} ${left === right ? '=' : left > right ? '>' : '<'} ${right}`;
}

function signedLabel(value) {
  return `${value < 0 ? '−' : '+'}${Math.abs(value)}`;
}

function explainChain([start, ...moves]) {
  let value = start;
  const parts = moves.map((delta) => {
    const formula = FIVE_FORMULAS[formulaForMove(value, delta)];
    const description = `${value} ${signedLabel(delta)} = ${value + delta}.`;
    const exchanges = value > 9 || value + delta > 9 ? sorobanMoveParts(value, delta)
      .filter((part) => part.formula)
      .map(({ place, formula: rodFormula }) => `${place === 'tens' ? 'Десятки' : 'Единицы'}: ${FIVE_FORMULAS[rodFormula]}.`) : [];
    value += delta;
    return formula ? `${description} При обмене ${formula}.` : [description, ...exchanges].join(' ');
  });
  return parts.join(' ');
}

function answerFor(step) {
  if (step.type === 'read') {
    if (step.place === 'tens') return Math.floor(step.value / 10);
    if (step.place === 'ones') return step.value % 10;
    return step.value;
  }
  if (step.type === 'flash') {
    if (step.mode === 'change') return FRAME_ANSWERS[Math.sign(step.cards[1] - step.cards[0]) + 1];
    if (step.mode === 'transform') return step.cards[0] + step.delta;
    return chainSum(step.cards);
  }
  if (step.type === 'solve') {
    if (step.mode === 'repair') return chainSum(step.chain.slice(0, step.wrongAt + 1));
    if (step.missingAddend) return step.chain[1];
    return chainSum(step.checkpoint ? step.chain.slice(0, 2) : step.chain);
  }
  if (step.type === 'count') return step.n;
  if (step.type === 'missing') return step.answer;
  return null;
}

// Выбираем два соседних числа из того же диапазона, что и ответ.
function makeOptions(step) {
  if (step.mode === 'change') return FRAME_ANSWERS;
  const answer = answerFor(step);
  if (Array.isArray(step.options) && step.options.length) return step.options;
  const max = step.type === 'count' ? 10 : 10 ** columnsFor(answer) - 1;
  const pool = [-3, -2, -1, 1, 2, 3].map((offset) => answer + offset).filter((number) => number >= 0 && number <= max);
  const picks = [];
  while (picks.length < 2 && pool.length) {
    picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  const options = [answer, ...picks];
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

// Сколько разрядов абакуса нужно уроку (по самому большому числу в шагах).
function lessonColumns(lesson) {
  if (lesson.columns) return lesson.columns;
  let max = 9;
  for (const s of lesson.steps ?? []) {
    if (s.type === 'teach') max = Math.max(max, s.show ?? 0, s.after ?? 0);
    if (s.type === 'set') max = Math.max(max, s.target, s.start ?? 0);
    if (s.type === 'read') max = Math.max(max, s.value);
    if (s.type === 'flash') max = Math.max(max, ...s.cards);
    if (s.type === 'solve') {
      let acc = 0;
      for (const n of s.chain) {
        acc += n;
        max = Math.max(max, acc);
      }
    }
    if (s.type === 'compare') max = Math.max(max, s.left, s.right);
    if (s.type === 'missing') max = Math.max(max, ...s.sequence.filter(Number.isFinite), s.answer);
  }
  return columnsFor(max);
}

const INTERACTIVE_TYPES = new Set(['set', 'read', 'flash', 'solve', 'count', 'compare', 'missing']);

function hintFor(step) {
  if (step.mode === 'listen') return 'После каждой команды держи в памяти только новое число. Если нужно, прослушай пример ещё раз.';
  if (step.columns === 2) {
    if (step.type === 'read' || step.type === 'set' && step.delta == null) {
      return 'Левая спица показывает десятки, правая — единицы. Пустая спица означает ноль в своём разряде.';
    }
    if (step.type === 'set') return 'Проверь, какой разряд меняется. Если меняются оба, начни с десятков слева.';
    if (step.type === 'compare') return 'Сначала сравни десятки. Если десятков поровну, сравни единицы.';
    if (step.type === 'flash' && step.recall) return 'Запомни по отдельности цифру десятков и цифру единиц. Заметь, если одна спица пуста.';
  }
  switch (step.type) {
    case 'set':
      if (step.delta != null) return 'Если нижних бусин не хватает, используй верхнюю пятёрку и поменяй оставшиеся единицы. При вычитании может понадобиться разменять пятёрку.';
      return 'Верхняя бусина у перекладины даёт пять. Каждая нижняя даёт один. Сначала реши, нужна ли пятёрка.';
    case 'solve':
      if (step.mode === 'routes') return 'Посчитай левый пример и назови ответ про себя. Потом посчитай правый и сравни два числа.';
      if (step.mode === 'reveal') return 'Храни одно число: результат последнего открытого действия. Он станет исходным для следующего хода.';
      if (step.mode === 'repair') return 'Начни слева. Сверь результат каждого хода с записью и остановись, как только числа разойдутся.';
      if (step.mode === 'stops') return 'На каждой остановке используй число из предыдущего окошка. Плюс добавляет пассажиров, минус убирает.';
      if (step.missingAddend) return 'Начни с числа слева. Посчитай, сколько шагов от него до пяти.';
      return step.checkpoint
        ? 'Возьми первое число и выполни только ближайшее действие. Остановись перед вторым знаком.'
        : 'Начни с первого числа. На плюс придвигай бусины, на минус убирай. Назови промежуточное число, прежде чем двигаться дальше.';
    case 'flash':
      if (step.mode === 'transform') return 'Вспомни картинку до движения. Плюс придвигает бусины к перекладине, минус убирает их. Набери уже новое число.';
      if (step.mode === 'signed') return 'Первый кадр даёт исходное число. Следи за знаком и оставляй в памяти только результат последнего действия.';
      if (step.mode === 'change') return 'Запомни первое число, затем сравни его со вторым. Если бусины стоят так же, число не изменилось.';
      return step.cards.length > 1
        ? 'Посмотри карточки ещё раз. После каждого кадра удерживай в памяти сумму, которая уже получилась.'
        : 'Посмотри карточку ещё раз. Запомни отдельно, была ли пятёрка и сколько нижних бусин у перекладины.';
    case 'read':
      return 'Считай только бусины у перекладины. Верхняя даёт пять, каждая нижняя даёт один.';
    case 'compare':
      return 'Сначала проверь верхнюю пятёрку на обоих абакусах. Если она стоит одинаково, сравни нижние бусины.';
    case 'missing':
      return 'Найди два соседних числа без пропуска. Посмотри, как меняется число за один шаг.';
    default:
      return null;
  }
}

function nextHintFor(step) {
  if (step.type === 'solve') {
    if (['repair', 'stops', 'routes', 'reveal', 'listen'].includes(step.mode)) return null;
    const [start, delta] = step.chain;
    if (step.missingAddend) return { value: start, text: 'Представь, что верхняя пятёрка уже набрана. Сколько единиц отделяют от неё исходное число?' };
    const followUp = step.checkpoint ? 'Здесь и остановись.' : step.chain.length > 2 ? 'Затем переходи к следующему знаку.' : 'Посмотри, какое число получилось.';
    return { value: start, text: `Вот исходное число ${start}. Начни с хода «${delta < 0 ? 'минус' : 'плюс'} ${Math.abs(delta)}». ${followUp}` };
  }
  if (step.type === 'set' && step.delta != null) {
    const { start, delta, target } = step;
    if (step.columns === 2) {
      const parts = sorobanMoveParts(start, delta);
      return { text: parts.map((part) => {
        const place = part.place === 'tens' ? 'Десятки' : 'Единицы';
        return `${place}: ${part.formula ? FIVE_FORMULAS[part.formula] : 'сделай ход ' + signedLabel(part.delta)}.`;
      }).join(' ') };
    }
    const units = Math.abs(delta);
    if (start < 5 && target >= 5 && units < 5) return { text: `Прибавь верхнюю пятёрку и убери ${5 - units} нижние единицы.` };
    if (start >= 5 && target < 5 && units < 5) return { text: `Убери верхнюю пятёрку и прибавь ${5 - units} нижние единицы.` };
    if (units === 5) return { text: 'Для этого хода достаточно изменить положение верхней бусины.' };
    return { text: 'Для этого хода можно двигать только нижние бусины. Верхнюю оставь на месте.' };
  }
  return null;
}

function AnswerFeedback({ correct = false, title, detail, retryText }) {
  return (
    <div className="mt-2 min-h-5 text-center" aria-live="polite">
      {correct ? (
        <div className="rounded-xl bg-brand-green/10 px-3 py-2">
          <p className="font-display text-base font-extrabold text-emerald-800">{title}</p>
          {detail && <p className="mt-1 text-xs font-semibold text-ink/75">{detail}</p>}
        </div>
      ) : retryText && <p className="text-sm font-bold text-red-800">{retryText}</p>}
    </div>
  );
}

function NumberPad({ answer, onCorrect, onRetry, successText, explanation, label = 'Твой ответ' }) {
  const { turn = 0 } = useContext(NumericEntry);
  const [value, setValue] = useState('');
  const [correct, setCorrect] = useState(false);
  const [misses, setMisses] = useState(0);
  const [isWrong, setIsWrong] = useState(false);
  const ready = /^\d{1,3}$/.test(value);
  const worked = misses >= 2;

  function enter(next) {
    setValue(next.replace(/\D/g, '').slice(0, 3));
    setIsWrong(false);
  }

  function submit(event) {
    event.preventDefault();
    if (!ready || correct || worked) return;
    if (Number(value) === answer) {
      setCorrect(true);
      onCorrect(misses === 0);
    } else {
      setMisses(misses + 1);
      setIsWrong(true);
      setValue('');
      onRetry?.();
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 w-full max-w-[260px] self-center text-center">
      <label className="block text-sm font-extrabold text-ink/75">
        {label}
        <input inputMode="none" autoComplete="off" maxLength={3} value={correct ? answer : value} disabled={correct || worked} aria-invalid={isWrong && !worked}
          onChange={(event) => enter(event.target.value)}
          className="mx-auto mt-1 block h-10 w-24 rounded-xl border-2 border-blue-200 bg-white text-center font-display text-2xl font-extrabold text-ink focus:border-brand-blue focus:outline-none disabled:border-emerald-300 disabled:bg-emerald-50" />
      </label>
      {!correct && !worked && (
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 'Стереть', 0].map((key) => (
            <button key={key} type="button" aria-label={String(key)} onClick={() => enter(key === 'Стереть' ? value.slice(0, -1) : value + key)}
              className="min-h-11 rounded-xl border border-blue-200 bg-white font-extrabold text-blue-950 hover:bg-blue-50">{key}</button>
          ))}
          <button type="submit" disabled={!ready} className="min-h-11 rounded-xl bg-ink px-1 text-xs font-extrabold text-white disabled:opacity-40">Проверить</button>
        </div>
      )}
      <AnswerFeedback correct={correct || worked} title={worked ? `Разберём ход. Ответ ${answer}.` : successText ?? `${PRAISE[turn % PRAISE.length]} Это ${answer}.`}
        detail={explanation} retryText={isWrong && !worked ? RETRY[turn % RETRY.length] : undefined} />
      {worked && !correct && <button type="button" onClick={() => { setCorrect(true); onCorrect(false, true); }}
        className="mt-2 min-h-11 rounded-xl bg-blue-100 px-3 font-extrabold text-blue-950">Разобрался</button>}
    </form>
  );
}

function AnswerButtons(props) {
  const { manual } = useContext(NumericEntry);
  if (manual && typeof props.answer === 'number') return <NumberPad {...props} />;
  return <ChoiceAnswers {...props} />;
}

function ChoiceAnswers({ options, answer, onCorrect, onRetry, successText = `Верно! Это ${answer}.`, explanation }) {
  const [picked, setPicked] = useState(null); // последний неверный выбор
  const [ok, setOk] = useState(false);
  const missesRef = useRef(0);

  function pick(n) {
    if (ok) return;
    if (n === answer) {
      setOk(true);
      onCorrect(missesRef.current === 0);
    } else {
      missesRef.current += 1;
      onRetry?.();
      setPicked(n);
    }
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
        {options.map((n) => (
          <button
            key={n}
            onClick={() => pick(n)}
            disabled={ok}
            className={`grid h-14 place-items-center rounded-2xl border-2 font-display font-extrabold transition ${typeof n === 'string' ? 'min-w-[82px] px-3 text-sm' : 'w-14 text-2xl'} ${
              ok && n === answer
                ? 'border-brand-green bg-brand-green/12 text-brand-green'
                : picked === n
                  ? 'border-brand-red/50 bg-brand-red/8 text-brand-red'
                  : 'border-ink/12 bg-white text-ink hover:-translate-y-0.5 hover:border-brand-blue/45'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <AnswerFeedback
        correct={ok}
        title={successText}
        detail={explanation}
        retryText={picked != null ? 'Почти! Посмотри ещё раз и попробуй снова.' : undefined}
      />
    </div>
  );
}

// ——— Шаги ———
function TeachStep({ step, columns }) {
  const [exchangeStage, setExchangeStage] = useState(0);
  if (step.after != null) {
    const adding = step.after > step.show;
    const units = 5 - Math.abs(step.after - step.show);
    const beads = units === 1 ? 'одну нижнюю бусину' : `${units} нижние бусины`;
    const values = [step.show, adding ? step.show + 5 : step.show - 5, step.after];
    const explanations = [
      `На абакусе число ${step.show}.`,
      adding ? 'Сначала придвинули верхнюю пятёрку.' : 'Сначала убрали верхнюю пятёрку.',
      adding ? `Теперь отвели от перекладины ${beads}.` : `Теперь придвинули к перекладине ${beads}.`,
    ];
    const actions = ['Показать обмен', 'Завершить обмен', 'Вернуть как было'];
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2">
        <div className="rounded-[24px] bg-amber-50 px-8 py-3 shadow-sm">
          <Soroban value={values[exchangeStage]} columns={columns} interactive={false} className="mx-auto h-36 w-auto sm:h-44" />
        </div>
        <p className="min-h-6 text-center text-sm font-bold text-ink/75" aria-live="polite">
          {explanations[exchangeStage]}
          {exchangeStage > 0 && <span className="block">На абакусе {values[exchangeStage]}.</span>}
        </p>
        <button type="button" onClick={() => setExchangeStage((exchangeStage + 1) % 3)} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-extrabold text-amber-900">
          {actions[exchangeStage]}
        </button>
        {step.fingerNote && <p className="text-center text-xs font-semibold text-ink/65">{step.fingerNote}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      {step.show != null ? (
        <>
          <Soroban value={step.show} columns={columns} interactive={false} className="h-[225px] w-auto sm:h-[265px]" />
          <p className="mt-2 text-sm font-extrabold text-ink/70">На абакусе {step.show}</p>
          {step.fingerNote && <p className="mt-1 text-center text-xs font-semibold text-ink/65">{step.fingerNote}</p>}
        </>
      ) : step.picture ? (
        <p className="text-center text-6xl leading-tight tracking-wide sm:text-7xl">{step.picture}</p>
      ) : null}
    </div>
  );
}

function GuidedAbacus({ chain, columns, onSolved }) {
  const [value, setValue] = useState(chain[0]);
  const [position, setPosition] = useState(1);
  const complete = position === chain.length;

  function moveBeads(next) {
    setValue(next);
    const target = chainSum(chain.slice(0, position + 1));
    if (next !== target) return;
    setPosition(position + 1);
    if (position === chain.length - 1) onSolved();
  }

  const delta = chain[position];
  const instruction = complete ? `Получилось ${value}!` : `${delta > 0 ? 'Прибавь' : 'Вычти'} ${Math.abs(delta)}.`;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3">
      <div className="text-center" aria-live="polite">
        {!complete && <p className="text-xs font-bold text-sky-800">Действие {position} из {chain.length - 1}</p>}
        <p className={`mt-1 font-display text-lg font-extrabold ${complete ? 'text-brand-green' : 'text-ink'}`}>{instruction}</p>
      </div>
      <div className="rounded-[24px] bg-sky-50 px-8 py-3">
        <Soroban value={value} onChange={moveBeads} interactive={!complete} columns={columns}
          highlight={complete ? undefined : Math.abs(chain[position]) >= 10 ? 0 : 1} className="h-40 w-auto sm:h-48" />
      </div>
      <div className="flex items-center gap-3">
        <p className="text-sm font-bold text-ink/70">Сейчас на абакусе {value}</p>
        <button type="button" onClick={() => { setValue(chain[0]); setPosition(1); }} className="rounded-xl border border-sky-200 px-2.5 py-1.5 text-xs font-extrabold text-sky-900 hover:bg-sky-50">Сначала</button>
      </div>
    </div>
  );
}

function CountStep({ step, onSolved, onRetry }) {
  const options = useMemo(() => makeOptions(step), [step]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <div className="flex max-w-[280px] flex-wrap items-center justify-center gap-2 rounded-[20px] bg-cream/60 p-5">
        {Array.from({ length: step.n }).map((_, i) => (
          <span key={i} className="text-5xl">{step.emoji}</span>
        ))}
      </div>
      <AnswerButtons options={options} answer={step.n} onCorrect={onSolved} onRetry={onRetry} />
    </div>
  );
}

function CompareStep({ step, columns, onSolved, onRetry }) {
  const { left, right } = step;
  const answer = SIDE_ANSWERS[Math.sign(left - right) + 1];
  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-[22px] bg-gradient-to-br from-brand-cyan/10 to-brand-purple/10 p-3">
        <div className="text-center"><Soroban value={step.left} columns={columns} interactive={false} className="mx-auto h-[150px] w-auto" /><b className="text-xs text-ink/45">Слева</b></div>
        <span className="font-display text-2xl font-black text-brand-purple">?</span>
        <div className="text-center"><Soroban value={step.right} columns={columns} interactive={false} className="mx-auto h-[150px] w-auto" /><b className="text-xs text-ink/45">Справа</b></div>
      </div>
      <p className="mt-3 text-xs font-extrabold text-ink/50">Где число больше?</p>
      <AnswerButtons options={['Слева', 'Равны', 'Справа']} answer={answer} successText={`Верно! ${compareLabel(left, right)}.`} explanation={`Слева было ${left}, справа ${right}.`} onCorrect={onSolved} onRetry={onRetry} />
    </div>
  );
}

function MissingStep({ step, onSolved, onRetry }) {
  const options = useMemo(() => makeOptions(step), [step]);
  const [solved, setSolved] = useState(false);
  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <div className="flex flex-wrap items-center justify-center gap-2 rounded-[22px] bg-gradient-to-br from-brand-yellow/16 to-brand-orange/8 p-5">
        {step.sequence.map((value, index) => (
          <span key={index} className={`grid h-16 w-16 place-items-center rounded-[18px] font-display text-3xl font-black ${value != null ? 'bg-white text-ink shadow-sm' : solved ? 'border-2 border-brand-green/40 bg-brand-green/10 text-brand-green' : 'border-2 border-dashed border-brand-orange/45 bg-white/70 text-brand-orange'}`}>
            {value ?? (solved ? step.answer : '?')}
          </span>
        ))}
      </div>
      <AnswerButtons options={options} answer={step.answer} successText={`Верно! Пропущено число ${step.answer}.`} onCorrect={(firstTry, assisted) => {
        setSolved(true);
        onSolved(firstTry, assisted);
      }} onRetry={onRetry} />
    </div>
  );
}

function SetStep({ step, columns, onSolved }) {
  const start = step.start ?? 0;
  const [value, setValue] = useState(start);
  const solved = value === step.target;

  useEffect(() => {
    if (solved) onSolved();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-full bg-brand-blue/10 px-4 py-1.5 text-sm font-extrabold text-brand-blue">
          {step.delta == null ? `Набери число ${step.target}` : `${chainLabel([start, step.delta])} = ${solved ? value : '?'}`}
        </span>
        <button
          onClick={() => setValue(start)}
          className="rounded-full border border-ink/12 bg-white px-3 py-1.5 text-xs font-extrabold text-ink/55 transition hover:bg-ink/5"
        >
          Сбросить
        </button>
      </div>
      <Soroban value={value} onChange={setValue} columns={columns} className="h-[220px] w-auto sm:h-[260px]" />
      {solved ? <AnswerFeedback correct title={`Точно! Это ${value}.`} detail={columns === 1 ? abacusExplanation(value) : undefined} /> : (
        <p className="mt-3 min-h-[24px] text-sm font-extrabold text-ink/55">Сейчас набрано: {value}</p>
      )}
    </div>
  );
}

function ReadStep({ step, columns, onSolved, onRetry }) {
  const options = useMemo(() => makeOptions(step), [step]);
  const place = step.place === 'tens' ? 0 : step.place === 'ones' ? 1 : undefined;
  const explanation = place != null
    ? `Слева ${Math.floor(step.value / 10)} десят. Справа ${step.value % 10} ед.`
    : columns === 1 ? abacusExplanation(step.value) : undefined;
  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <Soroban value={step.value} columns={columns} interactive={false} highlight={place} className="h-[200px] w-auto sm:h-[240px]" />
      <AnswerButtons options={options} answer={answerFor(step)} explanation={explanation} onCorrect={onSolved} onRetry={onRetry} />
    </div>
  );
}

function abacusExplanation(answer) {
  if (answer === 0) return 'У перекладины нет бусин.';
  if (answer < 5) return 'У перекладины только нижние бусины.';
  if (answer === 5) return 'У перекладины только верхняя бусина. Она обозначает пять.';
  return `Верхняя бусина и нижние единицы дают 5 + ${answer - 5} = ${answer}.`;
}

function FlashStep({ step, columns, onSolved, onRetry, paceFactor = 1 }) {
  const [phase, setPhase] = useState('idle'); // idle | flashing | answer
  const [card, setCard] = useState(null);
  const [frame, setFrame] = useState(0);
  const [value, setValue] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const recallMisses = useRef(0);
  const timers = useRef([]);
  const replayPace = useRef(1);
  const options = useMemo(() => makeOptions(step), [step]);
  const answer = answerFor(step);
  const speed = Math.round((step.speedMs ?? 1400) * paceFactor);
  const view = step.view ?? 'abacus';
  const signed = step.mode === 'signed';
  const transforming = step.mode === 'transform';
  const chooseSpeed = step.mode === 'tempo';
  const showFrameIndex = signed || step.mode === 'change';
  let explanation;
  if (step.mode === 'change') explanation = `В первом кадре было ${step.cards[0]}, во втором ${step.cards[1]}.`;
  else if (transforming) explanation = explainChain([step.cards[0], step.delta]);
  else if (step.cards.length > 1) explanation = explainChain(step.cards);
  else if (view === 'abacus' && columns === 1) explanation = abacusExplanation(answer);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function play(multiplier = 1) {
    if (phase === 'answer') onRetry?.('replay');
    replayPace.current = multiplier;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPhase('flashing');
    setCard(null);
    setFrame(0);
    setValue(0);
    setFeedback(null);
    const showMs = Math.round(speed * multiplier);
    step.cards.forEach((n, i) => {
      timers.current.push(setTimeout(() => { setCard(n); setFrame(i + 1); }, i * (showMs + 250)));
      timers.current.push(setTimeout(() => setCard(null), i * (showMs + 250) + showMs));
    });
    timers.current.push(setTimeout(() => setPhase('answer'), step.cards.length * (showMs + 250)));
  }

  function checkRecall() {
    if (value === answer) {
      setFeedback('correct');
      onSolved(recallMisses.current === 0);
    } else {
      recallMisses.current += 1;
      setFeedback(recallMisses.current >= 2 ? 'worked' : 'retry');
      if (recallMisses.current >= 2) setValue(answer);
      onRetry?.();
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <div className={`relative grid w-full max-w-[240px] place-items-center rounded-[20px] p-4 ${step.mode === 'change' ? 'bg-violet-100' : 'bg-gradient-to-br from-brand-blue/8 to-brand-purple/8'} ${phase === 'answer' && step.recall ? '' : 'min-h-[190px]'}`}>
        {phase === 'flashing' && showFrameIndex && frame > 0 && <span className="absolute right-2 top-2 rounded-full bg-white px-2 py-1 text-xs font-extrabold text-violet-800">Кадр {frame} из {step.cards.length}</span>}
        {phase === 'idle' && (chooseSpeed ? (
          <div className="grid gap-2">
            <button type="button" onClick={() => play()} className="primary-btn">Спокойный показ</button>
            <button type="button" onClick={() => play(.74)} className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm font-extrabold text-blue-900">Быстрый показ</button>
          </div>
        ) : <button onClick={() => play()} className="primary-btn">Показывай! ⚡</button>)}
        {phase === 'flashing' &&
          (card == null ? (
            <span className="text-4xl">👀</span>
          ) : view === 'digits' || (signed && frame > 1) ? (
            <span className="font-display text-7xl font-black text-brand-blue">{signed && frame > 1 ? signedLabel(card) : card}</span>
          ) : (
            <Soroban value={card} columns={columns} interactive={false} className="h-[170px] w-auto" />
          ))}
        {phase === 'answer' && (
          transforming ? (
            <div className="text-center">
              <p className="font-display text-3xl font-extrabold text-blue-900">{signedLabel(step.delta)}</p>
              <p className="mt-1 text-sm font-extrabold text-ink/70">Сделай этот ход в уме. Набери результат на счётах.</p>
            </div>
          ) : (
            <p className="text-center text-base font-extrabold text-ink/70">
              {step.mode === 'change' ? 'Что изменилось во втором кадре?' : step.recall ? 'Восстанови число на абакусе.' : step.cards.length > 1 ? 'Сколько получилось всего?' : 'Какое число мелькнуло?'}
            </p>
          )
        )}
      </div>
      {phase === 'answer' && (
        <>
          {step.recall ? (
            <>
              <Soroban value={value} columns={columns} interactive={feedback !== 'correct' && feedback !== 'worked'} onChange={setValue} className="mt-2 h-36 w-auto sm:h-40" />
              {feedback === 'worked' ? <button type="button" onClick={() => { setFeedback('correct'); onSolved(false, true); }} className="mt-2 rounded-xl bg-blue-100 px-4 py-2 text-sm font-extrabold text-blue-950">Разобрался</button> : (
                <button type="button" onClick={checkRecall} disabled={feedback === 'correct'} className="mt-2 rounded-xl border border-brand-blue/25 px-4 py-2 text-sm font-extrabold text-brand-blue disabled:opacity-60">Проверить число</button>
              )}
              <AnswerFeedback
                correct={feedback === 'correct' || feedback === 'worked'}
                title={recallMisses.current >= 2 ? `Разберём ход. Ответ ${answer}.` : `Верно! Это ${answer}.`}
                detail={transforming ? explanation : columns === 1 ? abacusExplanation(answer) : undefined}
                retryText={feedback === 'retry' ? (transforming ? 'Проверь, как меняется число после команды. Можно посмотреть первый кадр ещё раз.' : 'Проверь пятёрку и нижние бусины. Можно посмотреть ещё раз.') : undefined}
              />
            </>
          ) : <AnswerButtons options={options} answer={answer} successText={step.mode === 'change' ? `Верно! ${answer}.` : undefined} explanation={explanation} onCorrect={onSolved} onRetry={onRetry} />}
          {feedback !== 'correct' && feedback !== 'worked' && (
            <div className="mt-1 flex flex-wrap justify-center gap-3 text-xs font-extrabold text-brand-blue">
              <button type="button" onClick={() => play(replayPace.current)} className="hover:underline">Показать ещё раз</button>
              {(step.recall || showFrameIndex) && <button type="button" onClick={() => play(Math.min(2.1, replayPace.current * 1.5))} className="hover:underline">Показать медленнее</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function RevealMovesStep({ step, onSolved, onRetry }) {
  const [opened, setOpened] = useState(0);
  const options = useMemo(() => makeOptions(step), [step]);
  const last = step.chain.length - 1;
  const answer = answerFor(step);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3">
      <div className="grid min-h-32 w-full max-w-[235px] place-items-center rounded-[24px] bg-sky-100 px-4 py-3 text-center" aria-live="polite">
        <div>
          <p className="text-sm font-extrabold text-sky-900">{opened === 0 ? 'Исходное число' : `Ход ${opened} из ${last}`}</p>
          <p className="mt-1 font-display text-4xl font-black text-sky-950">{opened === 0 ? step.chain[0] : signedLabel(step.chain[opened])}</p>
        </div>
      </div>
      {opened < last ? (
        <button type="button" onClick={() => setOpened(opened + 1)} className="primary-btn">{opened === 0 ? 'Открыть первый ход' : 'Открыть следующий ход'}</button>
      ) : (
        <>
          <p className="font-extrabold text-ink">Какое число получилось в конце?</p>
          <AnswerButtons options={options} answer={answer} explanation={explainChain(step.chain)} onCorrect={onSolved} onRetry={onRetry} />
        </>
      )}
      {opened > 0 && <button type="button" onClick={() => { setOpened(0); onRetry('replay'); }} className="text-xs font-extrabold text-brand-blue hover:underline">Повторить цепочку с начала</button>}
    </div>
  );
}

function CompareRoutesStep({ step, onSolved, onRetry }) {
  const manual = step.requireTotals;
  const [side, setSide] = useState(0);
  const usedWalkthrough = useRef(false);
  const left = chainSum(step.chain);
  const right = chainSum(step.otherChain);
  const answer = SIDE_ANSWERS[Math.sign(left - right) + 1];

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3">
      <div className="grid w-full grid-cols-2 gap-2 text-center">
        {[['Слева', step.chain], ['Справа', step.otherChain]].map(([side, chain]) => (
          <div key={side} className="rounded-2xl bg-emerald-50 px-3 py-3">
            <p className="text-xs font-extrabold text-emerald-900">{side}</p>
            <p className="mt-1 break-words font-display text-sm font-extrabold text-ink sm:text-base">{chainLabel(chain)}</p>
          </div>
        ))}
      </div>
      {manual ? (side < 2 ? (
        <NumberPad key={side} label={side === 0 ? 'Ответ слева' : 'Ответ справа'} answer={side === 0 ? left : right} onRetry={onRetry}
          explanation={side === 0 ? `${chainLabel(step.chain)} = ${left}.` : `${chainLabel(step.otherChain)} = ${right}.`}
          onCorrect={(first, assisted) => {
            usedWalkthrough.current ||= Boolean(assisted);
            setSide(side + 1);
            if (side === 1) onSolved(first, usedWalkthrough.current);
          }} />
      ) : <AnswerFeedback correct title={`Верно! ${compareLabel(left, right)}.`}
        detail={`Слева ${chainLabel(step.chain)} = ${left}. Справа ${chainLabel(step.otherChain)} = ${right}.`} />) : (
        <>
          <p className="text-center text-sm font-bold text-ink/75">Где результат больше?</p>
          <AnswerButtons options={['Слева', 'Равны', 'Справа']} answer={answer} successText={`Верно! ${compareLabel(left, right)}.`}
            explanation={`Слева ${chainLabel(step.chain)} = ${left}. Справа ${chainLabel(step.otherChain)} = ${right}.`} onCorrect={onSolved} onRetry={onRetry} />
        </>
      )}
    </div>
  );
}

function ChainWorkshop({ step, onSolved, onRetry }) {
  const repairing = step.mode === 'repair';
  const [position, setPosition] = useState(repairing ? step.wrongAt : 1);
  const [finished, setFinished] = useState(false);
  const [located, setLocated] = useState(false);
  const [lastChecked, setLastChecked] = useState(null);
  const usedWalkthrough = useRef(false);
  const values = step.chain.map((_, index) => chainSum(step.chain.slice(0, index + 1)));
  const target = values[position];
  const options = useMemo(() => makeOptions({ type: 'read', value: target }), [target, position]);
  const finishText = repairing ? `Готово! В окошке должно быть ${target}.` : `Поезд прибыл! В вагоне осталось ${target}.`;

  function accept(firstTry, assisted) {
    usedWalkthrough.current ||= Boolean(assisted);
    if (repairing || position === values.length - 1) {
      setFinished(true);
      onSolved(firstTry, usedWalkthrough.current);
    } else {
      setPosition(position + 1);
    }
  }

  function checkPosition(index) {
    if (index === step.wrongAt) setLocated(true);
    else {
      onRetry();
      setLastChecked(index);
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2">
      <div className={`flex w-full flex-wrap items-center justify-center gap-1 rounded-[24px] px-2 py-5 sm:gap-2 ${repairing ? 'bg-orange-50' : 'bg-sky-50'}`}>
        {values.map((value, index) => (
          <div key={index} className="flex items-center gap-1 sm:gap-2">
            {index > 0 && <span className="text-xs font-extrabold text-ink/65">{step.chain[index] < 0 ? '−' : '+'}{Math.abs(step.chain[index])}</span>}
            {repairing && !located && index > 0 ? (
              <button type="button" onClick={() => checkPosition(index)} aria-label={`Проверить действие ${index}, записано ${index === step.wrongAt ? step.wrongValue : value}`} className={`grid h-9 w-9 place-items-center rounded-xl border-2 bg-white font-display text-lg font-extrabold text-orange-900 hover:border-orange-400 sm:h-11 sm:w-11 ${index === lastChecked ? 'border-emerald-500' : 'border-orange-200'}`}>
                {index === step.wrongAt ? step.wrongValue : value}
              </button>
            ) : (
              <span className={`grid h-9 w-9 place-items-center rounded-xl border-2 font-display text-lg font-extrabold sm:h-11 sm:w-11 ${index === position && !finished ? (repairing ? 'border-orange-400 bg-white text-orange-900' : 'border-sky-500 bg-white text-sky-900') : 'border-transparent bg-white/80 text-ink'}`}>
                {index < position || finished ? value : repairing ? (index === position ? step.wrongValue : value) : '?'}
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="text-center text-sm font-extrabold text-ink/75" aria-live="polite">
        {finished ? finishText : repairing ? (
          located ? 'Ты нашёл ошибку. Каким числом её исправим?' : lastChecked ? 'Это число верное. Проверь соседние окошки.' : 'Нажми на число, в котором ошибка.'
        ) : `Сколько пассажиров после остановки ${position}?`}
      </p>
      {!finished && (!repairing || located) && <AnswerButtons key={position} options={options} answer={target} explanation={`${values[position - 1]} ${signedLabel(step.chain[position])} = ${target}.`} onCorrect={accept} onRetry={onRetry} />}
    </div>
  );
}

function ImagineStep({ step, columns, onSolved, onRetry }) {
  const [hidden, setHidden] = useState(false);
  const [looked, setLooked] = useState(false);
  const options = useMemo(() => makeOptions(step), [step]);
  const answer = answerFor(step);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2">
      <div className="grid min-h-40 w-full max-w-[245px] place-items-center rounded-[24px] bg-violet-100 p-3">
        {hidden ? <p className="text-4xl" aria-hidden="true">💭</p> : <Soroban value={step.chain[0]} columns={columns} interactive={false} className="h-32 w-auto" />}
      </div>
      <button type="button" onClick={() => {
        if (hidden) { setLooked(true); onRetry('replay'); }
        setHidden(!hidden);
      }} className="rounded-xl border border-violet-300 px-3 py-2 text-sm font-extrabold text-violet-900">
        {hidden ? 'Снова посмотреть' : 'Спрятать абакус'}
      </button>
      {hidden && (
        <>
          <p className="font-display text-2xl font-extrabold">{chainLabel(step.chain)} = ?</p>
          <AnswerButtons options={options} answer={answer} explanation={explainChain(step.chain)} onCorrect={(first, assisted) => onSolved(first && !looked, assisted)} onRetry={onRetry} />
        </>
      )}
    </div>
  );
}

function SolveStep({ step, columns, onSolved, onRetry }) {
  const [value, setValue] = useState(0);
  const options = useMemo(() => makeOptions(step), [step]);
  const answer = answerFor(step);
  const solvedChain = step.checkpoint ? step.chain.slice(0, 2) : step.chain;
  const equation = explainChain(solvedChain);

  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      {step.missingAddend ? (
        <p className="text-center font-display text-3xl font-extrabold text-ink">{step.chain[0]} + <span className="text-brand-blue">?</span> = 5</p>
      ) : step.checkpoint ? (
        <p className="text-center font-display text-3xl font-extrabold text-ink"><span className="text-brand-blue">{chainLabel(step.chain.slice(0, 2))}</span>{chainLabel(step.chain).slice(chainLabel(step.chain.slice(0, 2)).length)}</p>
      ) : (
        <p className="text-center font-display text-3xl font-extrabold text-ink">{chainLabel(step.chain)} = <span className="text-brand-blue">?</span></p>
      )}
      {step.useAbacus && (
        <Soroban value={value} onChange={setValue} columns={columns} className="mt-3 h-[190px] w-auto sm:h-[220px]" />
      )}
      <AnswerButtons options={options} answer={answer} explanation={equation} onCorrect={onSolved} onRetry={onRetry} />
    </div>
  );
}

function DictationStep({ step, play, onSolved, onRetry }) {
  const [status, setStatus] = useState('ready');
  const [heard, setHeard] = useState(false);
  const [transcript, setTranscript] = useState(false);
  const [finished, setFinished] = useState(false);

  function listenAgain() {
    if (heard) onRetry('replay');
    setStatus('playing');
    play(
      () => { setHeard(true); setStatus('ready'); },
      () => setStatus('unavailable'),
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3">
      <div className="w-full max-w-[260px] rounded-[22px] border border-violet-200 bg-violet-50 px-4 py-4 text-center">
        <span className="block text-3xl" aria-hidden="true">🎧</span>
        <button type="button" onClick={listenAgain} disabled={status === 'playing' || finished}
          className="primary-btn mt-2 w-full disabled:opacity-60">
          {status === 'playing' ? 'Звучит пример…' : heard ? 'Послушать ещё раз' : 'Послушать пример'}
        </button>
        {status === 'unavailable' && <p role="status" className="mt-2 text-sm text-violet-950">Запись не загрузилась. Можно открыть числа текстом.</p>}
        {!transcript && !finished && <button type="button" disabled={status === 'playing'} onClick={() => setTranscript(true)}
          className="mt-2 text-sm font-bold text-violet-900 underline underline-offset-2 disabled:opacity-60">Показать числа текстом</button>}
        {transcript && <p className="mt-2 font-display text-lg font-bold">{chainLabel(step.chain)}</p>}
      </div>
      {(heard || transcript) && <NumberPad answer={chainSum(step.chain)} explanation={explainChain(step.chain)}
        label="Твой итог" onCorrect={(first, assisted) => {
          setFinished(true);
          onSolved(first, assisted || transcript);
        }} onRetry={onRetry} />}
    </div>
  );
}

const FESTIVAL_COLORS = ['#ffda8c', '#a8dfd0', '#e9b4ff', '#faf3d2'];

function MonthFestival({ monthComplete, monthProgress }) {
  return (
    <div className="mental-month-festival">
      <div className="mental-month-festival-lights" aria-hidden="true" />
      <div className="mental-month-festival-confetti" aria-hidden="true">
        {Array.from({ length: 16 }, (_, index) => (
          <span key={index} style={{
            '--x': `${6 + index * 5.8}%`,
            '--delay': `${index % 5 * 85}ms`,
            '--spin': `${index % 2 ? 125 : -95}deg`,
            '--color': FESTIVAL_COLORS[index % FESTIVAL_COLORS.length],
          }} />
        ))}
      </div>
      <div className="mental-month-festival-text">
        <h3 className="font-display text-2xl font-extrabold" aria-live="polite">
          {monthComplete ? 'Первый месяц пройден!' : 'Финальная миссия пройдена!'}
        </h3>
        <p className="mt-2 text-sm font-semibold">
          {monthComplete ? 'Ты прошёл путь от первых бусин до счёта на двух спицах.' :
            `Основной маршрут месяца · ${monthProgress.done} из ${monthProgress.total} дней`}
        </p>
      </div>
    </div>
  );
}

// ——— Плеер ———
export function MentalLessonPlayer({ lesson, nextLesson, onComplete, onNext, onRepeat, onSeeReport, onClose, monthProgress, paceFactor = 1, showUpgrade = false }) {
  const steps = lesson.steps ?? [];
  const total = steps.length;
  const columns = useMemo(() => lessonColumns(lesson), [lesson]);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [passed, setPassed] = useState({});
  const [hintsShown, setHintsShown] = useState({});
  const [exampleShown, setExampleShown] = useState({});
  const [voiceOn, setVoiceOn] = useState(false);
  const audioRef = useRef(null);
  const voiceOnRef = useRef(false);
  const retriedSteps = useRef(new Set());
  const [hearts, setHearts] = useState(3);
  const monthComplete = Boolean(monthProgress && monthProgress.done === monthProgress.total);
  const monthWasComplete = useRef(monthComplete);
  const showFestival = lesson.festival || monthComplete && !monthWasComplete.current;
  const hasReview = lesson.day >= 6;

  const starTotal = steps.filter((s) => INTERACTIVE_TYPES.has(s.type)).length;
  const stars = Object.values(passed).filter((result) => result === '1' || result === '4').length;
  const streak = Object.values(passed).filter((result) => ['1', '2', '3'].includes(result))
    .reduce((length, result) => result === '1' ? length + 1 : 0, 0);

  useEffect(() => {
    voiceOnRef.current = voiceOn;
  }, [voiceOn]);

  function stopVoice() {
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
    audioRef.current = null;
  }

  // Озвучка только готовым mp3 (Yandex SpeechKit), как в рисовании:
  // нет файла — тишина, браузерный робо-голос не используем.
  function speak(kind, index = step, onEnd, onError) {
    const text =
      kind === 'intro'
        ? lesson.intro
        : kind === 'parent'
          ? lesson.parentNote
          : steps[index]?.say ?? steps[index]?.text;
    if (typeof window === 'undefined' || !text) return;
    stopVoice();
    const src =
      kind === 'intro'
        ? `/audio/mental/${lesson.slug}/intro.mp3`
        : kind === 'parent'
        ? `/audio/mental/${lesson.slug}/parent.mp3`
        : `/audio/mental/${lesson.slug}/step-${(steps[index]?.sourceIndex ?? index) + 1}.mp3`;
    const audio = new Audio(src);
    audioRef.current = audio;
    if (onEnd) audio.onended = onEnd;
    if (onError) audio.onerror = onError;
    audio.play().catch(() => onError?.());
  }

  // Урок открыт — голос идёт автоматом: интро урока, затем первый шаг.
  // Запуск откладываем на тик, чтобы пережить двойной mount React StrictMode в dev.
  useEffect(() => {
    const timer = setTimeout(() => {
      setVoiceOn(true);
      voiceOnRef.current = true;
      if (audioRef.current) return;
      speak('intro', 0, () => {
        if (voiceOnRef.current && steps[0]?.mode !== 'listen') speak('step', 0);
      });
    }, 80);

    return () => {
      clearTimeout(timer);
      stopVoice();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function goTo(index) {
    stopVoice();
    setStep(index);
    if (voiceOnRef.current && steps[index]?.mode !== 'listen') speak('step', index);
  }

  function markRetry(reason) {
    retriedSteps.current.add(step);
    if (lesson.boss && reason !== 'replay') setHearts((count) => Math.max(0, count - 1));
  }

  function markPassed(firstTry, assisted) {
    let result = '1';
    if (steps[step].type === 'teach') result = '0';
    else if (steps[step].type === 'set') result = '4';
    else if (!firstTry || retriedSteps.current.has(step)) result = '2';
    if (hintsShown[step] || assisted) result = '3';
    setPassed((prev) => (prev[step] ? prev : { ...prev, [step]: result }));
  }

  function finish() {
    stopVoice();
    setDone(true);
    const marks = Array(lesson.fullStepCount ?? steps.length).fill('0');
    steps.forEach((item, index) => { marks[item.sourceIndex ?? index] = passed[index] ?? '0'; });
    onComplete?.(lesson.slug, hasReview ? marks.join('') : undefined, lesson.reviewSignature);
    if (voiceOnRef.current) speak('parent');
  }

  function toggleVoice() {
    const next = !voiceOnRef.current;
    voiceOnRef.current = next;
    setVoiceOn(next);
    if (next) speak('step', step);
    else stopVoice();
  }

  const current = steps[step];
  const needsAnswer = current && (INTERACTIVE_TYPES.has(current.type) || current.guideChain);
  const currentDone = !needsAnswer || Boolean(passed[step]);
  const lastStep = step >= total - 1;
  const hint = hasReview && current ? hintFor(current) : null;
  const nextHint = hint && nextHintFor(current);
  const dayFinish = lesson.order === 10 && mentalWorkshopScenes[lesson.day]?.finish;
  const solveViews = { imagine: ImagineStep, repair: ChainWorkshop, stops: ChainWorkshop, reveal: RevealMovesStep, routes: CompareRoutesStep, listen: DictationStep };
  const SolveView = solveViews[current?.mode] ?? SolveStep;

  return (
    <NumericEntry.Provider value={{ manual: hasReview, turn: step }}>
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-ink/45 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Урок: ${lesson.title}`}
    >
      <div
        className={`relative flex ${done ? 'max-h-[92dvh]' : 'h-[92dvh]'} w-full max-w-md flex-col overflow-hidden rounded-[26px] border border-white/80 bg-white shadow-luxe`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-ink/8 px-5 py-4">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-blue/10 text-2xl">{lesson.cover?.emoji ?? '🧮'}</span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-extrabold leading-tight text-ink sm:text-lg">{lesson.title}</p>
            <p className="mt-1 text-xs font-bold leading-snug text-ink/60">{lesson.skill}</p>
          </div>
          <button onClick={onClose} aria-label="Закрыть" className="grid h-9 w-9 place-items-center rounded-full border border-ink/10 text-ink/50 transition hover:bg-ink/5">✕</button>
        </div>

        <div className={done ? 'overflow-y-auto px-5 py-5' : 'flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-5'}>
          {!done && (
            <>
              <div className="mb-2 flex items-center justify-center gap-2">
                {current?.mode !== 'listen' && <button
                  onClick={toggleVoice}
                  aria-pressed={voiceOn}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition ${
                    voiceOn ? 'border-brand-blue/40 bg-brand-blue/10 text-brand-blue' : 'border-ink/12 bg-white text-ink/60 hover:bg-ink/5'
                  }`}
                >
                  {voiceOn ? '🔊 Голос включён' : '🔇 Озвучить'}
                </button>}
                {hasReview && voiceOn && current?.mode !== 'listen' && (
                  <button type="button" onClick={() => speak('step', step)} className="rounded-full border border-ink/12 px-3 py-1.5 text-xs font-extrabold text-ink/66 hover:bg-ink/5">Повторить аудио</button>
                )}
                <span className="rounded-full bg-cream/80 px-3.5 py-1.5 text-xs font-extrabold text-ink/50">
                  ⭐ {stars}/{starTotal}
                </span>
              </div>
              {hasReview && streak >= 3 && <p className="mb-1 text-center text-xs font-extrabold text-emerald-800" aria-live="polite">{streak} подряд с первой попытки!</p>}
              {lesson.boss && <p className="mb-1 text-center text-xs font-extrabold text-rose-800" aria-live="polite">Жизни {hearts} из 3{hearts === 0 ? ' · Можно закончить в своём темпе' : ''}</p>}

              <div className="mb-2 flex items-center justify-center gap-2">
                {steps.map((_, i) => (
                  <span key={i} className={`h-2.5 w-2.5 rounded-full transition ${i <= step ? 'bg-brand-blue' : 'bg-ink/14'}`} />
                ))}
              </div>

              <p className="min-h-[44px] text-center text-sm font-semibold leading-6 text-ink/74 sm:text-base">{current?.text}</p>

              {current?.type === 'teach' && (current.guideChain ? (
                <GuidedAbacus key={step} chain={current.guideChain} columns={columns} onSolved={() => markPassed(true)} />
              ) : <TeachStep key={step} step={current} columns={columns} />)}
              {current?.type === 'set' && (
                <SetStep key={step} step={current} columns={columns} onSolved={() => markPassed(true)} />
              )}
              {current?.type === 'read' && (
                <ReadStep key={step} step={current} columns={columns} onSolved={markPassed} onRetry={markRetry} />
              )}
              {current?.type === 'flash' && (
                <FlashStep key={step} step={current} columns={columns} paceFactor={paceFactor} onSolved={markPassed} onRetry={markRetry} />
              )}
              {current?.type === 'solve' && (
                <SolveView key={step} step={current} columns={columns} onSolved={markPassed} onRetry={markRetry}
                  play={(onEnd, onError) => speak('step', step, onEnd, onError)} />
              )}
              {current?.type === 'count' && (
                <CountStep key={step} step={current} onSolved={markPassed} onRetry={markRetry} />
              )}
              {current?.type === 'compare' && (
                <CompareStep key={step} step={current} columns={columns} onSolved={markPassed} onRetry={markRetry} />
              )}
              {current?.type === 'missing' && (
                <MissingStep key={step} step={current} onSolved={markPassed} onRetry={markRetry} />
              )}
              {hint && (hintsShown[step] ? (
                <div className="mt-2 rounded-xl bg-brand-yellow/15 px-3 py-2 text-sm font-semibold leading-5 text-ink/75" aria-live="polite">
                  <p>{hint}</p>
                  {nextHint && (exampleShown[step] ? (
                    <div className="mt-2 flex items-center gap-3 border-t border-ink/10 pt-2">
                      {nextHint.value != null && <Soroban value={nextHint.value} columns={columns} interactive={false} className="h-20 w-auto shrink-0" />}
                      <p>{nextHint.text}</p>
                    </div>
                  ) : !currentDone && <button type="button" onClick={() => setExampleShown((shown) => ({ ...shown, [step]: true }))} className="mt-1 font-extrabold text-brand-blue underline underline-offset-2">Показать первый ход</button>)}
                </div>
              ) : !currentDone && (
                <button type="button" onClick={() => setHintsShown((shown) => ({ ...shown, [step]: true }))} className="mt-2 self-center rounded-xl border border-brand-blue/25 px-3 py-1.5 text-xs font-extrabold text-brand-blue hover:bg-brand-blue/5">Подсказка</button>
              ))}

              <div className="mt-3 flex flex-none items-center gap-3">
                <button
                  onClick={() => goTo(Math.max(0, step - 1))}
                  disabled={step === 0}
                  className="grid h-12 w-12 flex-none place-items-center rounded-full border-2 border-ink/12 text-ink/60 transition enabled:hover:bg-ink/5 disabled:opacity-30"
                  aria-label="Назад"
                >
                  ←
                </button>
                {lastStep ? (
                  <button onClick={finish} disabled={!currentDone} className="primary-btn h-12 min-h-0 flex-1 disabled:cursor-not-allowed disabled:!opacity-40">
                    Я справился ✓
                  </button>
                ) : (
                  <button
                    onClick={() => goTo(step + 1)}
                    disabled={!currentDone}
                    className="primary-btn h-12 min-h-0 flex-1 disabled:cursor-not-allowed disabled:!opacity-40"
                  >
                    Дальше →
                  </button>
                )}
              </div>
            </>
          )}

          {done && (
            <div className="animate-softPop text-center">
              {showFestival ? <MonthFestival monthComplete={monthComplete} monthProgress={monthProgress} /> : (
                <>
                  <div className="text-6xl">🌟</div>
                  <p className="mt-3 font-display text-2xl font-extrabold text-ink">Готово! Молодец</p>
                </>
              )}
              {showFestival && (
                <button type="button" onClick={() => onSeeReport(4)} className="primary-btn mt-4 w-full">
                  Итог для родителей <span aria-hidden="true">→</span>
                </button>
              )}
              {starTotal > 0 && (
                <p className="mt-2 text-sm font-extrabold text-ink/55">
                  Собрано звёзд: {stars} из {starTotal}
                  {stars === starTotal ? (hasReview ? ' — отличный результат! 🏆' : ' — все с первой попытки! 🏆') : ''}
                </p>
              )}
              {!showFestival && dayFinish && <p className="mt-3 text-sm font-semibold leading-6 text-ink/75">{dayFinish}</p>}

              {showFestival ? (
                <details className="mt-4 rounded-2xl bg-brand-green/10 px-4 py-3 text-left">
                  <summary className="cursor-pointer text-sm font-extrabold text-brand-green">Как продолжить дома</summary>
                  <p className="mt-2 text-sm font-semibold leading-6 text-ink/70">{lesson.parentNote}</p>
                </details>
              ) : (
                <div className="mt-4 rounded-2xl bg-brand-green/10 px-5 py-4 text-left">
                  <p className="text-sm font-extrabold text-brand-green">Покажи родителю 💚</p>
                  <p className="mt-1 text-sm font-semibold leading-6 text-ink/70">{lesson.parentNote}</p>
                </div>
              )}

              {!showFestival && (nextLesson ? (
                <button onClick={onNext} className="primary-btn mt-5 w-full">
                  Следующий урок: {nextLesson.title} →
                </button>
              ) : showUpgrade ? (
                <div className="mt-5 rounded-2xl border border-brand-blue/18 bg-gradient-to-r from-brand-blue/8 to-brand-green/8 p-4 text-left">
                  <p className="font-display text-lg font-extrabold text-ink">Вы дошли до полного курса!</p>
                  <p className="mt-1 text-xs font-semibold leading-5 text-ink/58">Дальше ребёнка ждут новые числа, цепочки, флеш-карты и игровые миссии. Доступ на 30 дней стоит 490 ₽, без автосписания.</p>
                  <a
                    href="#podpiska"
                    onClick={() => {
                      reachGoal('mental_free_route_upgrade_click', { lesson: lesson.slug });
                      onClose?.();
                    }}
                    className="primary-btn mt-3 w-full"
                  >
                    Открыть полный курс за 490 ₽ →
                  </a>
                </div>
              ) : (
                <p className="mt-5 text-sm font-semibold text-ink/54">{lesson.reviewSignature && !lesson.core
                  ? 'Бонус пройден. На карте можно продолжить основной маршрут или выбрать другую практику.'
                  : 'Это последний доступный урок. Можно вернуться к карте и повторить любую миссию.'}</p>
              ))}
              {(hasReview || showFestival) && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={onRepeat} className="rounded-xl border border-brand-blue/25 px-3 py-2 text-sm font-extrabold text-brand-blue hover:bg-brand-blue/5">Повторить урок</button>
                  {!showFestival && <button type="button" onClick={() => onSeeReport()} className="rounded-xl border border-brand-blue/25 px-3 py-2 text-sm font-extrabold text-brand-blue hover:bg-brand-blue/5">Итог для родителей</button>}
                </div>
              )}
              <button onClick={onClose} className="mt-3 w-full text-sm font-extrabold text-ink/50 transition hover:text-ink">
                Вернуться к урокам
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
    </NumericEntry.Provider>
  );
}
