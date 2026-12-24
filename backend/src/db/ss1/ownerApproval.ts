import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

export interface CurriculumOwnerApproval {
  schema_version: string;
  approval_id: string;
  class_name: string;
  subject: string;
  package_path: string;
  package_commit: string;
  package_blob_sha: string;
  approver: string;
  approver_role: string;
  decision: string;
  scope?: string;
}

export interface OwnerApprovalPackageIdentity {
  className: string;
  subject: string;
  packagePath: string;
  packageBlobSha: string;
}

const normalize = (value: unknown) =>
  String(value ?? '').replace(/\\s+/g, ' ').trim().toLocaleLowerCase('en');

export function gitBlobSha1(bytes: Buffer): string {
  return createHash('sha1')
    .update(Buffer.from(`blob ${bytes.length}\\0`))
    .update(bytes)
    .digest('hex');
}

/** Match a separately recorded owner decision to one exact repository package snapshot. */
export function matchesOwnerApproval(
  value: unknown,
  expected: OwnerApprovalPackageIdentity,
): value is CurriculumOwnerApproval {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const approval = value as Partial<CurriculumOwnerApproval>;
  return approval.schema_version === 'curriculum-owner-approval-v1' &&
    typeof approval.approval_id === 'string' && Boolean(approval.approval_id.trim()) &&
    approval.class_name === expected.className &&
    normalize(approval.subject) === normalize(expected.subject) &&
    approval.package_path === expected.packagePath &&
    typeof approval.package_commit === 'string' && /^[a-f0-9]{40}$/.test(approval.package_commit) &&
    approval.package_blob_sha === expected.packageBlobSha &&
    typeof approval.approver === 'string' && Boolean(approval.approver.trim()) &&
    typeof approval.approver_role === 'string' && Boolean(approval.approver_role.trim()) &&
    approval.decision === 'APPROVED_FOR_STUDENT_DELIVERY' &&
    typeof approval.scope === 'string' && approval.scope.toLocaleLowerCase('en').includes('exact package snapshot');
}

/**
 * Fail closed unless exactly one approval sidecar matches the current package's
 * Git blob SHA, class, subject and repository-relative path.
 */
export function hasExactOwnerApproval(
  packageFile: string,
  className: string,
  subject: string,
  repositoryRoot: string,
): boolean {
  try {
    const root = realpathSync(repositoryRoot);
    const absolutePackage = path.resolve(packageFile);
    const packageRelative = path.relative(root, absolutePackage).split(path.sep).join('/');
    if (!packageRelative || packageRelative.startsWith('..') || path.isAbsolute(packageRelative)) return false;
    if (!existsSync(absolutePackage)) return false;
    const realPackage = realpathSync(absolutePackage);
    if (!realPackage.startsWith(root + path.sep) || !statSync(realPackage).isFile()) return false;

    const packageBlobSha = gitBlobSha1(readFileSync(realPackage));
    const approvalDirectory = path.join(root, 'docs', 'curriculum', 'approvals');
    if (!existsSync(approvalDirectory)) return false;
    const realApprovalDirectory = realpathSync(approvalDirectory);
    if (!realApprovalDirectory.startsWith(root + path.sep) || !statSync(realApprovalDirectory).isDirectory()) return false;

    const matches: CurriculumOwnerApproval[] = [];
    for (const filename of readdirSync(realApprovalDirectory).filter(name => name.endsWith('.json')).sort()) {
      const file = path.join(realApprovalDirectory, filename);
      try {
        const realFile = realpathSync(file);
        if (!realFile.startsWith(realApprovalDirectory + path.sep) || !statSync(realFile).isFile()) continue;
        const value: unknown = JSON.parse(readFileSync(realFile, 'utf8'));
        if (matchesOwnerApproval(value, {
          className,
          subject,
          packagePath: packageRelative,
          packageBlobSha,
        })) matches.push(value);
      } catch {
        // Invalid or unreadable sidecars never grant delivery.
      }
    }
    return matches.length === 1;
  } catch {
    return false;
  }
}
