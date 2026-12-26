import { Router } from 'express';
import { query } from '../db/pool.js';
import { P2_NERDC_PREVIEW_A } from '../data/nerdcPreviewP2A.js';
import { P2_NERDC_PREVIEW_B } from '../data/nerdcPreviewP2B.js';
import { P4_NERDC_PREVIEW } from '../data/nerdcPreviewP4.js';
import { JSS1_NERDC_PREVIEW } from '../data/nerdcPreviewJSS1.js';
import { JSS2_NERDC_PREVIEW } from '../data/nerdcPreviewJSS2.js';
import { SS1_NERDC_PREVIEW } from '../data/nerdcPreviewSS1.js';
import { SS1_OWNER_ARCHIVE_NERDC_PREVIEW } from '../data/nerdcPreviewSS1OwnerArchive.js';
import { SS2_NERDC_PREVIEW } from '../data/nerdcPreviewSS2.js';
import { requireAuth, requirePerm, requireRole, denyTeacherAccess } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, denyTeacherAccess);

// This endpoint is intentionally separate from the active learning routes.
// STAGED NERDC records are browsable for reference, but are not lesson,
// assessment, sequencing, completion or learner-progress content.
router.get('/catalog', requirePerm('topics.read'), requireRole('student'), async (req, res) => {
  const { rows: studentRows } = await query(
    'SELECT id, school_code, class_name FROM students WHERE user_id=$1 AND deleted_at IS NULL LIMIT 1',
    [req.user!.id],
  );
  const student = studentRows[0] as { id: string; school_code: string; class_name: string } | undefined;
  if (!student) return res.status(404).json({ error: 'No active student record for this account.' });
  if (!req.user?.school_code || student.school_code !== req.user.school_code) {
    return res.status(403).json({ error: 'Your student account is not correctly linked to its school. Contact the school administrator.' });
  }

  const { rows } = await query(
    'SELECT p.id AS package_id, p.class_name, p.subject_name, p.source_id, p.source_title, p.edition, p.source_url, p.source_sha256, t.topic_index, t.title, t.theme, t.official_page, t.pdf_printed_page, t.learning_outcome, t.registered_learning_outcome FROM nerdc_curriculum_packages p JOIN nerdc_curriculum_topics t ON t.package_id=p.id WHERE p.school_code=$1 AND p.class_name=$2 AND p.status=$3 ORDER BY p.subject_name, p.source_id, t.topic_index',
    [student.school_code, student.class_name, 'STAGED'],
  );
  res.set('Cache-Control', 'private, no-store, max-age=0');
  // The P2 MVP preview is served from the fingerprint-verified source bundles
  // committed with the app. It does not require production database staging.
  // If reviewed staged records exist, keep using those; otherwise provide the
  // same read-only preview directly from the bundled source register.
  const staticPackages = student.class_name === 'Primary 2'
    ? [...P2_NERDC_PREVIEW_A, ...P2_NERDC_PREVIEW_B].filter(item => item.class_name === student.class_name)
    : student.class_name === 'Primary 4'
      ? [...P4_NERDC_PREVIEW].filter(item => item.class_name === student.class_name)
      : (student.class_name === 'JSS 1' || student.class_name === 'JSS1')
        ? [...JSS1_NERDC_PREVIEW].filter(item => item.class_name === 'JSS 1')
        : (student.class_name === 'JSS 2' || student.class_name === 'JSS2')
          ? [...JSS2_NERDC_PREVIEW].filter(item => item.class_name === 'JSS 2')
          : (student.class_name === 'SS1' || student.class_name === 'SS 1')
            ? [...SS1_NERDC_PREVIEW, ...SS1_OWNER_ARCHIVE_NERDC_PREVIEW].filter(item => item.class_name === 'SS1')
            : (student.class_name === 'SS2' || student.class_name === 'SS 2')
              ? [...SS2_NERDC_PREVIEW].filter(item => item.class_name === 'SS2')
              : [];
  if (rows.length === 0 && staticPackages.length > 0) {
    return res.json({
      mode: 'PREVIEW_ONLY',
      notice: 'These are source-verified NERDC curriculum topics for reference only. They are not the active school curriculum and do not affect lessons, assessments or progress.',
      class_name: student.class_name,
      subjects: staticPackages.map((item, index) => ({
        package_id: -(index + 1),
        subject_name: item.subject_name,
        source_id: item.source_id,
        source_title: item.source_title,
        edition: item.edition,
        source_url: item.source_url,
        source_sha256: item.source_sha256,
        topics: item.topics,
      })),
    });
  }
  const subjects = rows.reduce((groups: any[], row: any) => {
    let group = groups.find(item => item.subject_name === row.subject_name && item.package_id === Number(row.package_id));
    if (!group) {
      group = {
        package_id: Number(row.package_id),
        subject_name: row.subject_name,
        source_id: row.source_id,
        source_title: row.source_title,
        edition: row.edition,
        source_url: row.source_url,
        source_sha256: row.source_sha256,
        topics: [],
      };
      groups.push(group);
    }
    group.topics.push({
      topic_index: Number(row.topic_index),
      title: row.title,
      theme: row.theme,
      official_page: row.official_page,
      pdf_printed_page: row.pdf_printed_page,
      learning_outcome: row.learning_outcome,
      registered_learning_outcome: row.registered_learning_outcome,
    });
    return groups;
  }, []);

  // For Primary 4, JSS1-JSS2 and SS1-SS2, combine reviewed staged records with fingerprinted
  // static reference bundles for subjects that have not yet been staged.
  if (student.class_name === 'Primary 4' || student.class_name === 'JSS 1' || student.class_name === 'JSS1' || student.class_name === 'JSS 2' || student.class_name === 'JSS2' || student.class_name === 'SS1' || student.class_name === 'SS 1' || student.class_name === 'SS2' || student.class_name === 'SS 2') {
    staticPackages.forEach((item, index) => {
      if (subjects.some((group: any) => group.source_id === item.source_id || group.subject_name === item.subject_name)) return;
      subjects.push({
        package_id: -(100 + index),
        subject_name: item.subject_name,
        source_id: item.source_id,
        source_title: item.source_title,
        edition: item.edition,
        source_url: item.source_url,
        source_sha256: item.source_sha256,
        topics: item.topics,
      });
    });
  }

  return res.json({
    mode: 'PREVIEW_ONLY',
    notice: 'These are source-verified or reviewed NERDC curriculum topics for reference only. They are not the active school curriculum and do not affect lessons, assessments or progress.',
    class_name: student.class_name,
    subjects,
  });
});

export default router;
