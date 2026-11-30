import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface RevisedGateEntry {
  subject_slug: string;
  revised_source_id: string;
  revised_source_sha256: string;
  topics_reviewed_approved: true;
  lesson_route_validated: true;
  approval_reference: string;
}
export interface RevisedGateConfig { schema_version: string; approved_subjects: RevisedGateEntry[] }

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

export function loadRevisedGate(file = path.join(moduleDir, 'revisedCurriculumGate.json')): RevisedGateConfig {
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  if (parsed?.schema_version !== 'ss1-revised-curriculum-gate-v1' || !Array.isArray(parsed.approved_subjects)) {
    throw new Error('Invalid SS1 revised-curriculum gate file');
  }
  return parsed as RevisedGateConfig;
}

/** A gate entry only counts when every evidence field is present and well-formed. */
export function isCompleteGateEntry(entry: Partial<RevisedGateEntry> | null | undefined): entry is RevisedGateEntry {
  return Boolean(entry) &&
    typeof entry!.subject_slug === 'string' && entry!.subject_slug.length > 0 &&
    typeof entry!.revised_source_id === 'string' && entry!.revised_source_id.trim().length > 0 &&
    typeof entry!.revised_source_sha256 === 'string' && /^[0-9a-f]{64}$/.test(entry!.revised_source_sha256) &&
    entry!.topics_reviewed_approved === true &&
    entry!.lesson_route_validated === true &&
    typeof entry!.approval_reference === 'string' && entry!.approval_reference.trim().length > 0;
}

const defaultConfig = loadRevisedGate();

/** Fail closed: unknown subject, incomplete entry or any load problem means the gate is shut. */
export function isRevisedGateOpen(subjectSlug: string, config: RevisedGateConfig = defaultConfig): boolean {
  return config.approved_subjects.some(entry => entry.subject_slug === subjectSlug && isCompleteGateEntry(entry));
}
