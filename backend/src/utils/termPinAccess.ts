/**
 * Term-independent NERDC topics have no term allocation in the official source.
 * When term PIN enforcement is enabled, gate these topics using the school's
 * currently selected term PIN. This controls access without writing or
 * implying a curriculum term assignment. Explicit-term topics still require
 * the matching term PIN.
 */
export function termPinAllowsTopic(
  termLabel: string | null | undefined,
  redeemedTerms: ReadonlySet<string>,
  enforced: boolean,
  currentTermLabel?: string | null,
): boolean {
  if (!enforced) return true;
  const requiredTerm = termLabel == null || termLabel.trim() === ''
    ? currentTermLabel
    : termLabel;
  return typeof requiredTerm === 'string' && requiredTerm.trim() !== ''
    && redeemedTerms.has(requiredTerm);
}
