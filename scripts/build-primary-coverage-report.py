#!/usr/bin/env python3
"""Join the approved-subject slot register with the cover-verified discovery register.
Produces docs/curriculum/primary1-6/NERDC_PRIMARY1_6_COVERAGE_REPORT.csv (+ .md summary).
Never promotes anything to approved: review/lesson/assessment/student-access columns are fixed NOT_VERIFIED here."""
import csv, pathlib, re, collections
B = pathlib.Path('docs/curriculum/primary1-6')
slots = list(csv.DictReader(open(B / 'NERDC_PRIMARY1_6_SOURCE_STATUS.csv')))
disc = list(csv.DictReader(open(B / 'NERDC_PRIMARY1_6_DISCOVERED_SOURCES.csv')))
norm = lambda s: re.sub(r'\s+', ' ', s.lower().replace('&', 'and').replace('pre-vocational', 'pre-vocational')).strip()
index = {(d['class'], norm(d['subject_on_cover'])): d for d in disc}

def key(slot):
    s = slot['nerdc_subject_as_listed'].lower()
    opt = slot['choice_option']
    if s.startswith('nigerian languages'): return norm(f'{opt} language')
    if s.startswith('crs'): return 'christian religious studies'
    if s.startswith('is ('): return 'islamic studies'
    if s.startswith('physical'): return 'physical and health education'
    if s.startswith('cultural'): return 'cultural and creative arts'
    if s.startswith('social and citizenship'): return 'social and citizenship studies'
    if s.startswith('pre-vocational'): return 'pre-vocational studies'
    if s.startswith('arabic'): return 'arabic language'
    if s.startswith('french'): return 'french'
    return norm(re.sub(r'\s*\(.*\)', '', s))

VERIFIED_TOPICS = {'TOC_AND_OVERVIEW_VERIFIED', 'TOC_VERIFIED', 'TOPIC_AND_OUTCOME_VERIFIED'}
out = []
for s in slots:
    d = index.get((s['class'], key(s)))
    found = d is not None
    out.append({
        'class': s['class'], 'subject_slot': s['subject_slot'], 'nerdc_subject_as_listed': s['nerdc_subject_as_listed'],
        'choice_option': s['choice_option'], 'offering_status': s['offering_status'],
        'source_discovered': 'YES' if found else 'NO',
        'fingerprint_verified': 'YES' if found and d['cover_status'] == 'COVER_VERIFIED' and len(d['sha256']) == 64 else 'NO',
        'source_url': d['source_url'] if found else '', 'bytes': d['bytes'] if found else '',
        'sha256': d['sha256'] if found else '', 'pdf_pages': d['pdf_pages'] if found else '',
        'edition': d['edition'] if found else '',
        'topics_extracted_existing_register': s['verified_topic_count'] if s['source_status'] in VERIFIED_TOPICS else '0',
        'topics_reviewed_approved': 'NO', 'lesson_generation_path_verified': 'NOT_VERIFIED',
        'assessments_verified': 'NOT_VERIFIED', 'student_access_verified': 'NOT_VERIFIED',
        'term_allocation': 'NOT_SPECIFIED_BY_SOURCE',
        'gap_reason': '' if found else 'No official PDF found at lmis.nerdcportals.com.ng/pry_N/necurrdc/K.pdf for this class/subject; not substituted.',
    })
with open(B / 'NERDC_PRIMARY1_6_COVERAGE_REPORT.csv', 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
c = collections.defaultdict(lambda: [0, 0, 0])
for o in out:
    c[o['class']][0] += 1; c[o['class']][1] += o['source_discovered'] == 'YES'; c[o['class']][2] += o['fingerprint_verified'] == 'YES'
lines = ['| Class | Approved slots | Source discovered | Fingerprint + cover verified | Reviewed/approved topics |', '|---|---:|---:|---:|---:|']
for k in sorted(c): lines.append(f'| {k} | {c[k][0]} | {c[k][1]} | {c[k][2]} | 0 |')
(B / 'NERDC_PRIMARY1_6_COVERAGE_SUMMARY.md').write_text('\n'.join(lines) + '\n')
print('\n'.join(lines))
unmatched = [d for d in disc if not any(index.get((o['class'], key(s))) is d for s, o in zip(slots, out))]
print('discovered but not mapped to a slot:', [(d['class'], d['subject_on_cover']) for d in unmatched])
