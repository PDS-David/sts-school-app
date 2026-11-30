#!/usr/bin/env python3
"""Slot-by-slot crosswalk of the revised-NERDC Primary 3/6 catalogue to the school-supplied legacy archives.
Candidate = same-named legacy subject exists in the archive. It is NEVER treated as NERDC-verified and never as equivalent content."""
import csv, collections
B = 'docs/curriculum/primary1-6/'; A = B + 'p3-p6-archive/'
slots = [s for s in csv.DictReader(open(B + 'NERDC_PRIMARY1_6_SOURCE_STATUS.csv')) if s['class'] in ('Primary 3', 'Primary 6')]
ident = list(csv.DictReader(open(A + 'P3_P6_ARCHIVE_DOCUMENT_IDENTITY.csv')))
def legacy(slot):
    s = slot['nerdc_subject_as_listed'].lower(); c = slot['class']
    if s.startswith('english'): return ['English Language']
    if s.startswith('mathematics'): return ['Mathematics']
    if s.startswith('basic science and technology'): return ['Basic Science and Technology', 'Basic Technology']
    if s.startswith('basic science'): return ['Basic Science']
    if s.startswith('physical'): return ['Physical and Health Education']
    if s.startswith('cultural'): return ['Cultural and Creative Arts']
    if s.startswith('social and citizenship'): return ['Civic Education', 'Social Studies']
    if s.startswith('basic digital'): return ['ICT / Computer Studies']
    if s.startswith('pre-vocational'): return ['Agricultural Science', 'Home Economics']
    return []   # Nigerian Languages, CRS, IS, Nigerian History, Arabic, French: no legacy counterpart in the archives
rows = []
for s in slots:
    cand = legacy(s)
    docs = [d for d in ident if d['class'] == s['class'] and d['subject_from_filename'] in cand]
    per = collections.defaultdict(list)
    for d in docs:
        if 'CLASS_TEXT_MISMATCH' in d['identity_flags']: continue
        per[d['folder_term']].append(d)
    terms = ''.join(t for t in '123' if per.get(t))
    rows.append({'class': s['class'], 'nerdc_subject_as_listed': s['nerdc_subject_as_listed'], 'choice_option': s['choice_option'], 'offering_status': s['offering_status'],
                 'legacy_subject_candidates': '+'.join(cand), 'archive_documents_usable': sum(len(v) for v in per.values()),
                 'archive_terms_present': terms or 'NONE',
                 'archive_documents_flagged': sum(1 for d in docs if d['identity_flags'] != 'NONE' and any(k in d['identity_flags'] for k in ('MISMATCH', 'TERM_TEXT', 'IDENTICAL', 'BINARY'))),
                 'nerdc_source_verified': 'NO',
                 'status': 'LEGACY_ARCHIVE_CANDIDATE_NOT_NERDC_VERIFIED' if terms else 'NO_SOURCE_AVAILABLE_NERDC_PDF_REQUIRED',
                 'note': 'Legacy school e-note only; do not treat as revised-NERDC topics/outcomes.' if terms else 'No same-named legacy subject in archive; nothing substituted.'})
with open(A + 'P3_P6_NERDC_SLOT_ARCHIVE_CROSSWALK.csv', 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
c = collections.Counter((r['class'], r['status']) for r in rows)
for k in sorted(c): print(k, c[k])
