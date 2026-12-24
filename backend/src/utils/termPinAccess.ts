/**
 * Term-independent NERDC topics have no term allocation in the official source.
 * When term PIN enforcement is enabled, require at least one successfully
 * redeemed school term PIN for these topics. Topics with an explicit term
 * still require the matching PIN. This preserves the PIN gate without
 * inventing a term assignment.
 */
export function termPinAllowsTopic(
  termLabel: string | null | undefined,
  redeemedTerms: ReadonlySet<string>,
  enforced: boolean,
): boolean {
  if (!enforced) return true;
  if (termLabel == null || termLabel.trim() === '') return redeemedTerms.size > 0;
  return redeemedTerms.has(termLabel);
}
