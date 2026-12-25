{
  "name": "sts-school-app",
  "version": "1.0.0",
  "private": true,
  "description": "Sow the Seed Schools – Unified Android App + Backend",
  "scripts": {
    "backend:dev": "cd backend && npm run dev",
    "backend:start": "cd backend && npm start",
    "backend:seed": "cd backend && npm run db:seed",
    "mobile:start": "cd mobile && npm start",
    "mobile:android": "cd mobile && npm run android",
    "test:mobile:offline": "node --import tsx --experimental-test-module-mocks --test tests/mobile/offline-replay.test.mts tests/mobile/offline-write-confirmation.test.mts tests/mobile/attendance-workflow.test.mts tests/mobile/attendance-ordering.test.mts",
    "test:mobile:class-term-pdf": "node --import tsx --experimental-test-module-mocks --test tests/mobile/class-term-pdf.test.mts tests/mobile/report-sheet-layout.test.mts tests/mobile/report-template.test.mts tests/mobile/report-pdf-runtime-policy.test.mts",
    "test:mobile:attendance-access": "node --import tsx --test tests/mobile/attendance-menu-access.test.mts",
    "test:mobile:frontend-contracts": "node --import tsx --test tests/mobile/frontend-contracts.test.mts tests/mobile/promotion-classes.test.mts tests/mobile/report-print-export-policy.test.mts tests/mobile/report-remarks-screen.test.mts tests/mobile/subject-remarks.test.mts tests/mobile/teacher-subject-loading.test.mts tests/mobile/teacher-dashboard-home-screen.test.mts tests/mobile/score-null-not-zero.test.mts tests/mobile/score-entry-screen.test.mts",
    "test:mobile:auth": "node --import tsx --test tests/mobile/login-form.test.mts tests/mobile/pin-setup.test.mts tests/mobile/pin-setup-wiring.test.mts tests/mobile/pending-approval-message.test.mts tests/mobile/pending-approval-refusal.test.mts tests/mobile/login-schools.test.mts",
    "install:all": "cd backend && npm install && cd ../mobile && npm install",
    "test:ss1:english": "node --import tsx --test tests/ss1/english.package.test.mts",
    "validate:ss1": "node --import tsx backend/src/db/ss1/validateSubjectPackages.ts",
    "ss1:refresh-hashes": "node --import tsx backend/src/db/ss1/refreshIntegrityHashes.ts",
    "validate:ss23": "node --import tsx backend/src/db/ss23/validateSubjectPackages.ts",
    "ss23:refresh-hashes": "node --import tsx backend/src/db/ss23/refreshIntegrityHashes.ts",
    "test:ss23": "node --import tsx --test tests/ss23/*.test.mts",
    "validate:ss1:english": "node --import tsx backend/src/db/ss1/validateSubjectPackages.ts english",
    "test:primary4": "cd backend && npm run test:primary4",
    "audit:primary4": "cd backend && npm run audit:primary4",
    "mobile:typecheck": "npm run typecheck --workspace=mobile",
    "typecheck": "tsc --noEmit -p backend/tsconfig.json && tsc --noEmit -p mobile/tsconfig.json",
    "test:static": "node --test tests/*.cjs && node --import tsx --test tests/topic-assets-metadata.test.mts tests/topic-assets-loading.test.mts tests/jss3-supplements.test.mts tests/jss3-batch2-assets.test.mts tests/jss3-batch2-content.test.mts tests/jss3-supplement-revision.test.mts tests/jss3-lit-exercise.test.mts tests/jss3-delivery-correction.test.mts tests/jss3-d-verification.test.mts tests/jss3-g4-figures.test.mts tests/lesson-image.test.mts tests/jss3-manifest-generation.test.mts tests/jss3-v1-business.test.mts tests/jss3-v2-math-figures.test.mts tests/jss3-m2-connectors.test.mts tests/jss3-math3-binary-notation.test.mts tests/jss3-math4-equivalents.test.mts tests/jss3-closeout-content.test.mts tests/jss3-y3-marriage.test.mts tests/jss3-y3-question-context.test.mts tests/jss3-teacher1-math-decisions.test.mts tests/jss3-v3-science.test.mts tests/jss3-yo-license.test.mts tests/jss3-yo-text.test.mts tests/jss3-yo-iwi.test.mts tests/jss3-yo-r1.test.mts tests/jss3-yo-distribution-r3.test.mts tests/jss3-sequence.test.mts tests/subject-matching.test.mts tests/student-nerdc-preview.contract.test.mts tests/nerdc-preview-jss2-static-catalog.test.mts",
    "test:db": "node --import tsx --test tests/*.db.test.mts",
    "test:ss1": "node --import tsx --test tests/ss1/english.package.test.mts tests/ss1/bookkeeping.package.test.mts tests/ss1/bookkeeping.assessment.test.mts tests/ss1/biology.package.test.mts tests/ss1/yoruba.package.test.mts tests/ss1/chemistry.package.test.mts",
    "test": "npm run test:static && npm run test:ss1",
    "test:ss1:yoruba": "node --import tsx --test tests/ss1/yoruba.package.test.mts",
    "test:ss1:chemistry": "node --import tsx --test tests/ss1/chemistry.package.test.mts",
    "test:backend:export-excel": "node --import tsx --test tests/backend-admin-export-excel.integration.test.mts",
    "postinstall": "node scripts/patch-domutils-is-tag.cjs"
  },
  "workspaces": [
    "backend",
    "mobile"
  ],
  "overrides": {
    "css-select": {
      ".": "5.2.2",
      "domutils": "4.1.2"
    },
    "domutils": "4.1.2"
  }
}
