import { formulaForMove, sorobanMoveParts } from '../lib/mental-formulas.js';

export function classifyOp(value, delta) {
  const formula = formulaForMove(value, delta);
  return formula ? `f5${formula}` : 'direct';
}

export function mentalArithmeticChains(step) {
  if (step.missingAddend) return [];
  if (step.guideChain) return [step.guideChain];
  if (step.start != null && step.delta != null) return [[step.start, step.delta]];
  if (step.mode === 'transform') return [[step.cards[0], step.delta]];
  if (step.type === 'flash' && step.mode !== 'change' && step.cards.length > 1) return [step.cards];
  if (step.chain) return [step.checkpoint ? step.chain.slice(0, 2) : step.chain, ...(step.otherChain ? [step.otherChain] : [])];
  return [];
}

export function opsOf(step) {
  if (step.columns === 2) return rodOpsOf(step).map(({ formula }) => formula ? 'f5' + formula : 'direct');
  return mentalArithmeticChains(step).flatMap(([start, ...deltas]) => {
    let value = start;
    return deltas.map((delta) => {
      const tag = classifyOp(value, delta);
      value += delta;
      return tag;
    });
  });
}

export function rodOpsOf(step) {
  return mentalArithmeticChains(step).flatMap(([start, ...deltas]) => {
    let value = start;
    return deltas.flatMap((delta) => {
      const parts = sorobanMoveParts(value, delta);
      value += delta;
      return parts;
    });
  });
}

export function mentalStepFormat(step) {
  if (step.type === 'teach') return null;
  if (step.mode) return step.mode;
  if (step.type === 'solve') {
    if (step.useAbacus) return 'abacus';
    if (step.checkpoint) return 'checkpoint';
    if (step.missingAddend) return 'makeFive';
  }
  if (step.type === 'flash') {
    if (step.recall) return 'recall';
    if (step.cards.length > 1) return 'sumFlash';
  }
  if (step.type === 'set' && step.start != null) return 'move';
  return step.type;
}

export function mission(title, kind, skill, emoji, intro, ...groups) {
  return { title, kind, skill, cover: { emoji }, intro, steps: groups.flat() };
}

export function makeDays(days) {
  return days.flatMap(({ day, parentNote, missions }) => missions.map((item, index) => ({
    ...item,
    slug: `ma-m1-d${String(day).padStart(2, '0')}-mission-${String(index + 1).padStart(2, '0')}`,
    day,
    order: index + 1,
    free: false,
    parentNote,
  })));
}

export function teach(text, show, after) {
  return { type: 'teach', text, show, after };
}

export function set(...targets) {
  return targets.map((target) => ({ type: 'set', target, text: 'Набери число на абакусе.', say: `Набери на абакусе число ${target}.` }));
}

export function read(...values) {
  return values.map((value) => ({ type: 'read', value, text: 'Какое число показывает абакус?' }));
}

export function move(text, ...moves) {
  return moves.map(([start, delta]) => ({
    type: 'set', start, delta, target: start + delta, text,
    say: `На абакусе число ${start}. ${delta > 0 ? 'Прибавь' : 'Вычти'} ${Math.abs(delta)}. ${text}`,
  }));
}

export function solve(...chains) {
  return chains.map((chain) => ({ type: 'solve', chain, text: 'Представь бусины и посчитай в уме.', say: `Посчитай в уме. ${chainSpeech(chain)}` }));
}

export function listen(...chains) {
  return chains.map((chain) => ({
    type: 'solve', mode: 'listen', chain,
    text: 'Послушай числа и знаки. Удержи итог и запиши ответ.',
    say: chainSpeech(chain),
  }));
}

export function abacus(...chains) {
  return chains.map((chain) => ({
    type: 'solve', chain, useAbacus: true, text: 'Набери первое число. Выполни действия по порядку.',
    say: `Посчитай на абакусе. ${chainSpeech(chain)}`,
  }));
}

function chainSpeech([start, ...operations]) {
  return `${start}. ${operations.map((delta) => `${delta < 0 ? 'Минус' : 'Плюс'} ${Math.abs(delta)}.`).join(' ')}`;
}

export function stops(...chains) {
  return chains.map((chain) => ({ type: 'solve', mode: 'stops', chain,
    text: 'Поезд начинает путь с первого числа. Назови число на каждой остановке.',
    say: `Назови число на каждой остановке. ${chainSpeech(chain)}`,
  }));
}

export function wrongTurn(chain, wrongAt, wrongValue) {
  return { type: 'solve', mode: 'repair', chain, wrongAt, wrongValue,
    text: 'В одном окошке чужого решения ошибка. Найди её и поставь своё число.',
    say: `Найди ошибку в записи и исправь её. ${chainSpeech(chain)}`,
  };
}

export function imagine(...chains) {
  return chains.map((chain) => ({ type: 'solve', mode: 'imagine', chain,
    text: 'Запомни расположение бусин. Скрой абакус и продолжи движение в уме.',
    say: `Запомни бусины. Скрой абакус и посчитай. ${chainSpeech(chain)}`,
  }));
}

export function checkpoint(...chains) {
  return chains.map((chain) => ({
    type: 'solve', chain, checkpoint: true, text: 'Какое число получится после первого действия? Остановись до второго знака.',
    say: `Назови число после первого действия. ${chainSpeech(chain)}`,
  }));
}

export function makeFive(...numbers) {
  return numbers.map((number) => ({
    type: 'solve', chain: [number, 5 - number], missingAddend: true, text: 'Сколько нужно прибавить, чтобы получить пять?',
    say: `Сколько нужно прибавить к числу ${number}, чтобы получить пять?`,
  }));
}

export function flash(speedMs, view, ...cards) {
  return cards.map((values) => ({
    type: 'flash', cards: values, speedMs, view,
    text: values.length === 1 ? 'Запомни число, пока карточка видна.' : 'Запоминай числа и складывай их по порядку.',
  }));
}

export function recall(speedMs, view, ...values) {
  return values.map((value) => ({
    type: 'flash', cards: [value], speedMs, view, recall: true,
    text: 'Запомни число. Когда карточка исчезнет, восстанови его на абакусе.',
  }));
}

export function compareFrames(...cards) {
  return cards.map((pair) => ({ type: 'flash', mode: 'change', cards: pair, speedMs: 1800,
    text: 'Посмотри два кадра. Что произошло с числом от первого кадра ко второму?',
  }));
}

export function transform(speedMs, view, ...moves) {
  return moves.map(([start, delta]) => ({
    type: 'flash', mode: 'transform', cards: [start], delta, speedMs, view, recall: true,
    text: 'Запомни первое число. После показа сделай один ход в уме и набери результат.',
  }));
}

export function signedCards(speedMs, ...cards) {
  return cards.map((values) => ({
    type: 'flash', mode: 'signed', cards: values, speedMs, view: 'abacus',
    text: 'Запомни число с абакуса. Затем выполняй плюс и минус с карточек по очереди.',
  }));
}

export function revealMoves(...chains) {
  return chains.map((chain) => ({
    type: 'solve', mode: 'reveal', chain,
    text: 'Открывай ходы по одному. После каждого назови число про себя и только потом открой следующий ход.',
    say: `Начни с числа ${chain[0]}. Открывай ходы по одному. После каждого хода назови промежуточное число про себя.`,
  }));
}

export function choosePace(speedMs, ...values) {
  return values.map((value) => ({
    type: 'flash', mode: 'tempo', cards: [value], speedMs, view: 'abacus', recall: true,
    text: 'Выбери удобный темп. После показа восстанови число на абакусе.',
  }));
}

export function compareRoutes(...pairs) {
  return pairs.map(([chain, otherChain]) => ({
    type: 'solve', mode: 'routes', chain, otherChain,
    text: 'Реши два примера и сравни результаты. Числа могут совпасть.',
    say: `Сравни результаты двух примеров. Слева: ${chainSpeech(chain)} Справа: ${chainSpeech(otherChain)}`,
  }));
}

export function compare(...pairs) {
  return pairs.map(([left, right]) => ({ type: 'compare', left, right, text: 'Сравни два абакуса. Числа могут быть равны.' }));
}

export function missing(start, difference, ...positions) {
  return positions.map((position, index) => {
    const first = start + index * Math.sign(difference);
    const sequence = Array.from({ length: 4 }, (_, i) => i === position ? null : first + i * difference);
    return { type: 'missing', sequence, answer: first + position * difference, text: 'Найди шаг ряда и вставь пропущенное число.' };
  });
}
