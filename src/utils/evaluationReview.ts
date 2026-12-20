export function validateReview(outcome: string, notes: string) {
  if (outcome !== 'PASS' && outcome !== 'FAIL') return 'Choose Pass or Fail.';
  if (notes.trim().length > 4000) return 'Review notes must be 4000 characters or shorter.';
  return '';
}
export function buildReviewSubmission(outcome: 'PASS' | 'FAIL', notes: string) { return { outcome, notes: notes.trim() }; }
