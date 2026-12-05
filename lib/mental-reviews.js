const MISSION_SLUG = /^ma-m1-d(?:0[6-9]|1\d|20)-mission-(?:0[1-9]|10)$/;
const REVIEW = /^\d{13}:[0-4]{3,12}(?::[a-f0-9]{8})?$/;

export function mergeMentalReviews(current, incoming) {
  const reviews = {};
  for (const source of [current, incoming]) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    for (const [slug, review] of Object.entries(source)) {
      if (!MISSION_SLUG.test(slug) || typeof review !== 'string' || !REVIEW.test(review)) continue;
      if (!reviews[slug] || review.slice(0, 13) >= reviews[slug].slice(0, 13)) reviews[slug] = review;
    }
  }
  return reviews;
}
