const MISSION_SLUG = /^ma-m1-d(?:0[6-9]|1\d|20)-mission-(?:0[1-9]|10)$/;
const FIRST_CHECK = /^ma-m1-d16-mission-0[12]:first$/;
const REVIEW = /^\d{13}:[0-4]{3,12}(?::[a-f0-9]{8})?$/;

export const firstMentalReviewKey = (slug) => slug + ':first';

export function mergeMentalReviews(current, incoming) {
  const reviews = {};
  for (const source of [current, incoming]) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    for (const [slug, review] of Object.entries(source)) {
      const firstCheck = FIRST_CHECK.test(slug);
      if (!(firstCheck || MISSION_SLUG.test(slug)) || typeof review !== 'string' || !REVIEW.test(review)) continue;
      const saved = reviews[slug];
      const time = review.slice(0, 13);
      if (!saved || (firstCheck ? time < saved.slice(0, 13) : time >= saved.slice(0, 13))) reviews[slug] = review;
    }
  }
  return reviews;
}
