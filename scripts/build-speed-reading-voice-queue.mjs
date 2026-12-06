import { speedReadingPilot } from '../data/speed-reading-pilot.js';
import { storyVariant } from '../data/speed-reading-stories.js';

const queue = [];
const stories = new Set();

function add(id, ...parts) {
  const text = parts.filter(Boolean).join(' ').replace(/\s+/gu, ' ').trim();
  if (text) queue.push({ relativePath: `${id}.mp3`, text });
}

function addStory(story, withParagraphs = true) {
  if (stories.has(story.id)) return;
  stories.add(story.id);
  add(story.id, /[.!?]$/u.test(story.title) ? story.title : `${story.title}.`, ...story.paragraphs);
  if (withParagraphs) story.paragraphs.forEach((text, index) => add(`${story.id}-p${index + 1}`, text));
}

if (process.argv.includes('--week-one-review')) {
  const { weekOneReview } = await import('../data/speed-reading-week-one.js');
  for (const lesson of weekOneReview) {
    for (const step of lesson.steps) {
      if (step.story) for (const grade of [1, 2, 3]) addStory(storyVariant(step.story, grade), false);
      const title = /[.!?]$/u.test(step.title) ? step.title : `${step.title}.`;
      add(`${step.id}-instruction`, title, step.prompt, step.example?.replace(' / ', ', '));
    }
    add(`case-week1-l${lesson.number}-bonus`, `${lesson.bonus.title}.`, lesson.bonus.text, lesson.bonus.question.text);
  }
} else {
  for (const lesson of speedReadingPilot.lessons) {
    for (const grade of [1, 2, 3]) addStory(storyVariant(lesson.story, grade));
    for (const step of lesson.steps) {
      if (step.story && step.type === 'evidence') {
        for (const grade of [1, 2, 3]) addStory(storyVariant(step.story, grade));
      }
      const title = /[.!?]$/u.test(step.title) ? step.title : `${step.title}.`;
      add(
        `${step.id}-instruction`,
        title,
        step.prompt,
        step.question !== step.title && step.question,
        step.type === 'read' && lesson.technique,
      );
      const model = step.rounds?.find((round) => round.model)?.model;
      if (model) add(`${step.id}-model`, model.replace(' / ', ', '));
      add(`${step.id}-hint`, step.hint);
      add(`${step.id}-explanation`, step.explanation);
      add(`${step.id}-partial`, step.partialHint);
      add(`${step.id}-anchor`, step.anchorHint);
      for (const [id, { hint }] of Object.entries(step.errorHints ?? {})) {
        add(`${step.id}-${id}`, hint);
      }
    }
  }
}

process.stdout.write(JSON.stringify(queue, null, 2));
