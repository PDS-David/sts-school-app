"""Build docs/curriculum/incoming/jss1/ deliverables from harness output.
Usage: python3 -I build_jss1_package.py <harness.json> <music_parsed.json> <archive.zip> <out_dir> <clean_dryrun.txt>
Reads only local files. No network, no database.
"""
import csv, hashlib, io, json, os, re, sys, zipfile
from collections import defaultdict, OrderedDict

harness_p, music_p, archive_p, out, dryrun_p = sys.argv[1:6]
H = json.load(open(harness_p))
MUSIC = json.load(open(music_p))
os.makedirs(os.path.join(out, 'import_ready'), exist_ok=True)

TERM_NO = {'1st Term': 1, '2nd Term': 2, '3rd Term': 3}
W = {w: i + 1 for i, w in enumerate('one two three four five six seven eight nine ten eleven twelve thirteen'.split())}
sha = lambda b: hashlib.sha256(b if isinstance(b, bytes) else b.encode('utf-8')).hexdigest()
norm_body = lambda s: sha(re.sub(r'\s+', ' ', s).strip().lower())

def week_numbers(label):
    s = re.sub(r'^\s*week\s*[:.\-]*\s*', '', label, flags=re.I).lower()
    s = re.sub(r'\b(' + '|'.join(W) + r')\b', lambda m: str(W[m.group(1)]), s)
    n = [int(x) for x in re.findall(r'\d+', s)]
    if len(n) == 2 and re.search(r'[-–]', s):
        return list(range(n[0], n[1] + 1))
    return n

def subtopics(body):
    found = [m.group(1).strip()[:120] for m in re.finditer(r'^\s*sub[\s\-]*topics?\s*\d*\s*[:;\-–—]+\s*(.+)$', body, re.I | re.M)]
    return ' | '.join(OrderedDict.fromkeys(found).keys()) if found else ''

def objectives(body):
    m = re.search(r'^\s*(?:specific\s+|behaviou?ral\s+|performance\s+|learning\s+|instructional\s+)?objectives?\b[^\n]*\n', body, re.I | re.M)
    if not m:
        return ''
    tail = [l.strip() for l in body[m.end():].split('\n') if l.strip()][:4]
    head = body[m.start():m.end()].strip()
    return re.sub(r'\s+', ' ', ' '.join([head] + tail))[:300]

NON_INSTR = re.compile(r'^\W*(general\s+)?(revision|examination|exam\b|mid[\s\-]*term|reviews? of first half|la revision de l)', re.I)
POOR_TITLE = re.compile(r'^\s*([;:.\-]|objectives?\s*:|lecon\s*\d|j\.?s\.?s\.?\s*1$|continuation$|lesson\s*\d)', re.I)

# Reviewed, row-specific findings (subject, term, order_index) -> (flag, note).
# Each was verified against the extracted source text during this audit.
SPECIFIC = {}
def mark(subject, term, orders, flag, note):
    for o in orders:
        SPECIFIC.setdefault((subject, term, o), []).append((flag, note))

mark('English Language', '1st Term', range(1, 12), 'SCHEME_ROW_DUPLICATES_LESSON',
     'Scheme-of-work row (body < 120 chars). The same file then repeats the term as lesson notes (rows #12-#21). No JSS1 lessonBodyStart rule exists for 1st Term/ENGLISH STUDIES.docx.')
mark('English Language', '1st Term', range(12, 22), 'WEEK_NUMBERING_DIFFERS_FROM_SCHEME',
     'Lesson-note week numbers (1-10) do not align one-to-one with the 11-week scheme in the same file.')
mark('Yoruba', '3rd Term', range(1, 10), 'SCHEME_ROW_DUPLICATES_LESSON',
     'Scheme row (short body). Lesson notes follow as rows #10-#18. Existing rule (start at 2nd WEEK 1) leaves the scheme in the plan.')
mark('Yoruba', '3rd Term', [12], 'SOURCE_WEEK_LABEL_REPEATED', 'Source labels this lesson OSE KEJI (week 2) again; scheme places Litireso in week 3.')
mark('Agricultural Science', '3rd Term', [1], 'SCHEME_TABLE_CAPTURED_AS_ROW', 'Body is the term scheme table (weeks 1-9), not a lesson.')
mark('Cultural & Creative Arts', '3rd Term', [1], 'SCHEME_TABLE_CAPTURED_AS_ROW', 'Body is the term scheme table (weeks 1-11), not a lesson.')
mark('Cultural & Creative Arts', '3rd Term', [7], 'POSSIBLE_OFF_SUBJECT_TOPIC',
     'Topic "Consequences of using fake and adulterated goods" appears in the source CCA scheme itself; subject-expert confirmation needed.')
mark('Literature-in-English', '2nd Term', [1, 2], 'SUBJECT_MISCLASSIFIED',
     'Sigma Term 2018 Eng JSS1.docx is an English Studies file (header "SUBJECT: ENGLISH STUDIES"); importer assigned its pre-header weeks 1-2 to Literature-in-English. Should be English Language weeks 1-2.')
mark('Business Studies', '2nd Term', [9], 'REVIEWED_EXCLUSION_NOT_APPLIED',
     'jss1CurriculumResolutions.ts intends to drop the anomalous Week 9 chemicals lesson, but compares canonical week "9" while the source label is "WEEK NINE" (canonical "nine"), so the row still enters the plan.')
mark('French', '1st Term', [7, 8], 'SOURCE_WEEK_LABEL_REPEATED', 'Two consecutive lessons both labelled WEEK 8 in source.')
mark('Physical & Health Education', '1st Term', [6, 7], 'SOURCE_WEEK_LABEL_OVERLAP', 'Source labels WEEK 8 & 9 then WEEK 9; week 7 absent.')
mark('Mathematics', '3rd Term', [2, 3], 'SOURCE_WEEK_LABEL_REPEATED', 'Plane shapes and area/perimeter both labelled week 3 (after the existing reviewed realignment).')

rows_out = []
plan_rows = []
for r in H['rows']:
    key = (r['subject'], r['term_label'], r['order_index'])
    flags = [f for f, _ in SPECIFIC.get(key, [])]
    notes = [n for _, n in SPECIFIC.get(key, [])]
    mode = 'revision_or_assessment_week' if NON_INSTR.search(r['title']) else 'normal_instruction'
    if mode != 'normal_instruction':
        flags.append('NON_INSTRUCTIONAL_WEEK')
    if POOR_TITLE.search(r['title']) or len(r['title']) > 110 or (r['title'][:1].islower() and len(r['title']) > 60):
        flags.append('TITLE_NEEDS_CLEANUP')
    if len(r['source_reference']) < 60:
        flags.append('SHORT_SOURCE_TEXT')
    status = 'importer_plan_needs_review' if any(f not in ('TITLE_NEEDS_CLEANUP',) for f in flags) else 'importer_plan'
    if flags == ['TITLE_NEEDS_CLEANUP']:
        status = 'importer_plan_title_cleanup'
    rows_out.append({
        'class_name': 'JSS 1', 'school_code': 'secondary', 'subject': r['subject'], 'term_label': r['term_label'],
        'term_number': TERM_NO[r['term_label']], 'order_index': r['order_index'], 'source_week_label': r['week_label'],
        'original_week_label': r['original_week_label'], 'week_numbers': ' '.join(map(str, week_numbers(r['week_label']))),
        'topic_title': r['title'].strip(), 'subtopics': subtopics(r['source_reference']), 'objectives_excerpt': objectives(r['source_reference']),
        'delivery_mode': mode, 'exam_preparation': 'false', 'record_status': status, 'review_flags': ';'.join(flags),
        'review_notes': ' / '.join(notes), 'source_file': r['source_file'], 'source_path_in_archive': r['source_identity'],
        'source_file_sha256': r['source_sha256'], 'source_location': f"extracted-text line {r['extracted_text_line']}; marker '{r['original_week_label']}'",
        'source_reference_chars': len(r['source_reference']), 'source_reference_sha256': sha(r['source_reference']),
        'in_import_ready_plan': 'true',
    })
    plan_rows.append({'school_code': 'secondary', 'subject_name': r['subject'], 'class_name': 'JSS 1', 'term_label': r['term_label'],
                      'title': r['title'], 'source_reference': r['source_reference'], 'order_index': r['order_index'], 'source_file': r['source_file']})

MUSIC_PATH = 'JSS 1/JSS1 1ST TERM_/JSS1 ALPHA TERM MUSIC HANDOUT.rtf'
music_sha = None
for i, m in enumerate(MUSIC, 1):
    title = m['title']
    if m['weekLabel'].strip().upper() == 'WEEK EIGHT':
        title = 'CLASSIFICATION OF AFRICAN MUSICAL INSTRUMENTS'  # heading line directly under WEEK EIGHT in source (parser picked body sentence)
    rows_out.append({
        'class_name': 'JSS 1', 'school_code': 'secondary', 'subject': 'Music', 'term_label': '1st Term', 'term_number': 1, 'order_index': i,
        'source_week_label': m['weekLabel'].strip(), 'original_week_label': m['weekLabel'].strip(), 'week_numbers': ' '.join(map(str, week_numbers(m['weekLabel']))),
        'topic_title': title.strip(), 'subtopics': subtopics(m['body']), 'objectives_excerpt': objectives(m['body']), 'delivery_mode': 'normal_instruction',
        'exam_preparation': 'false', 'record_status': 'pending_unsupported_format', 'review_flags': 'UNSUPPORTED_FORMAT_RTF;THIRD_PARTY_PROVENANCE',
        'review_notes': 'RTF is blocked by ingestTopics.ts by design. Text extracted with pandoc for this inventory only. Handout header names "Elias International Schools" (author Oluyemi G. Joseph). Owner decision required before conversion/import.',
        'source_file': os.path.basename(MUSIC_PATH), 'source_path_in_archive': MUSIC_PATH, 'source_file_sha256': '', 'source_location': f"pandoc plain-text line {m['line']}; marker '{m['weekLabel'].strip()}'",
        'source_reference_chars': len(m['body']), 'source_reference_sha256': sha(m['body']), 'in_import_ready_plan': 'false',
    })

seen_struct = set()
for s in H['structural']:
    if '_x_JSS1_1ST_TERM_' in s['source_identity']:
        continue  # byte-identical copy of the loose 1st-term folder
    k = (s['source_identity'], s['week_label'], s['title'])
    if k in seen_struct:
        continue
    seen_struct.add(k)
    if s.get('dropped_by'):
        status, flag, note = 'not_imported_parser_artifact', 'REVIEWED_PARSER_ARTIFACT', 'Numeric artifact "1" before the genuine Week One lesson; dropped by existing resolveJss1ParsedTopic rule.'
    elif 'BUSINESS STUDIES_1' in s['source_identity']:
        status, flag, note = 'not_imported_reviewed_exclusion', 'REVIEWED_SOURCE_EXCLUSION', 'Existing isJss1SourceExcluded rule: genuine JSS1 scheme followed by a JSS3 Advertising lesson body. Scheme evidence only; no Business Studies 1st Term topics enter the plan.'
    else:
        status, flag, note = 'not_imported_reviewed_exclusion', 'REVIEWED_SOURCE_EXCLUSION;RE_REVIEW_SUGGESTED', 'Existing isJss1SourceExcluded rule excludes the whole file because lesson Week 1 is unrelated Road Safety text. Lesson weeks 2-10 appear to follow the JSS1 Basic Technology scheme; re-review suggested. Raw-text parse shown (scheme first, then lessons).'
    rows_out.append({
        'class_name': 'JSS 1', 'school_code': 'secondary', 'subject': s['subject'], 'term_label': s['term'], 'term_number': TERM_NO[s['term']], 'order_index': '',
        'source_week_label': s['week_label'], 'original_week_label': s['week_label'], 'week_numbers': ' '.join(map(str, week_numbers(s['week_label']))),
        'topic_title': s['title'].strip(), 'subtopics': '', 'objectives_excerpt': '', 'delivery_mode': 'not_applicable', 'exam_preparation': 'false',
        'record_status': status, 'review_flags': flag, 'review_notes': note, 'source_file': os.path.basename(s['source_identity']),
        'source_path_in_archive': s['source_identity'], 'source_file_sha256': '', 'source_location': f"extracted-text line {s['extracted_text_line']}; marker '{s['week_label']}'",
        'source_reference_chars': s['body_chars'], 'source_reference_sha256': '', 'in_import_ready_plan': 'false',
    })

# ---------- archive reconciliation ----------
recon = []
file_info = {f['source_identity']: f for f in H['files']}
top = zipfile.ZipFile(archive_p)
def classify(path_in_root):
    f = file_info.get(path_in_root)
    return f
for zi in sorted(top.infolist(), key=lambda z: z.filename):
    if zi.is_dir():
        continue
    data = top.read(zi)
    ext = os.path.splitext(zi.filename)[1].lower()
    entry = {'container': 'uploaded archive', 'archive_path': zi.filename, 'format': ext.lstrip('.'), 'bytes': len(data), 'sha256': sha(data)}
    if ext == '.zip':
        entry.update(status='nested_archive_extracted', processed_by='python zipfile / unzip', notes='Term archive; every member listed below.')
        recon.append(entry)
        inner = zipfile.ZipFile(io.BytesIO(data))
        for ii in sorted(inner.infolist(), key=lambda z: z.filename):
            if ii.is_dir():
                continue
            idata = inner.read(ii)
            term_dir = '_x_' + os.path.basename(zi.filename).split('-2023')[0].replace(' ', '_')
            root_rel = f"JSS 1/{term_dir}/{ii.filename}"
            recon.append(dict(container=zi.filename, archive_path=ii.filename, format=os.path.splitext(ii.filename)[1].lower().lstrip('.'), bytes=len(idata), sha256=sha(idata), _rel=root_rel))
    else:
        entry['_rel'] = zi.filename
        recon.append(entry)

rows_by_file = defaultdict(int)
for r in H['rows']:
    rows_by_file[r['source_identity']] += 1
hash_first = {}
for e in recon:
    rel = e.pop('_rel', None)
    if rel is None:
        continue
    f = file_info.get(rel)
    e['class'] = 'JSS 1'
    e['term'] = (f or {}).get('term') or ('1st Term' if re.search(r'1st|alpha', rel, re.I) else '')
    if e['format'] == 'rtf':
        e.update(status='unsupported_by_importer_extracted_for_inventory', processed_by='pandoc -f rtf (inventory only)', subjects='Music',
                 rows_in_plan=0, notes='9 Music topics recorded as pending_unsupported_format. Third-party header (Elias International Schools).')
        if e['sha256'] in hash_first:
            e.update(status='exact_duplicate', duplicate_of=hash_first[e['sha256']], rows_in_plan=0, notes='Byte-identical to the loose 1st-term copy.')
        hash_first.setdefault(e['sha256'], f"{e['container']}::{e['archive_path']}")
        continue
    if f is None:
        e.update(status='not_found_in_walk', notes='')
        continue
    st = f.get('status')
    e['processed_by'] = 'mammoth (docx/docm) or word-extractor (doc) via repo ingestTopics.ts'
    e['subjects'] = '+'.join(f.get('section_subjects') or []) or ''
    e['rows_in_plan'] = rows_by_file.get(rel, 0)
    e['status'] = st
    if st == 'exact_duplicate_ignored':
        e['duplicate_of'] = f.get('duplicate_of')
        e['notes'] = 'Byte-identical copy (term archive vs loose folder); ignored by importer exact-copy rule.'
    elif st == 'excluded_by_reviewed_jss1_rule':
        e['subjects'] = 'Business Studies' if 'BUSINESS' in rel else 'Basic Technology'
        e['notes'] = 'Excluded by existing isJss1SourceExcluded rule; scheme rows listed in topic_inventory as not_imported_reviewed_exclusion.'
    hash_first.setdefault(e['sha256'], f"{e['container']}::{e['archive_path']}")

# ---------- coverage ----------
plan_count = defaultdict(int)
for r in H['rows']:
    plan_count[(r['subject'], r['term_label'])] += 1
subjects = sorted({r['subject'] for r in H['rows']} | {'Music'})
flagcount = defaultdict(int)
for r in rows_out:
    if r['in_import_ready_plan'] == 'true' and r['record_status'] == 'importer_plan_needs_review':
        flagcount[(r['subject'], r['term_label'])] += 1
COV_NOTES = {
    'Basic Technology': 'T2: whole source file excluded by reviewed rule (0 rows); re-review suggested (D8). T1 starts at week 2.',
    'Business Studies': 'T1: source excluded by reviewed rule (JSS3 lesson body) -> 0 rows (D9). T2 week 9 anomaly still in plan (D7).',
    'CRS/IRS': 'Only a 2nd Term CRS file supplied; no 1st/3rd Term CRS and no IRS material (D10).',
    'Computer Studies': 'Only a 3rd Term file supplied (D10).',
    'Music': '1st Term RTF only, unsupported format and third-party provenance (D1, D2). No 2nd/3rd Term Music.',
    'Literature-in-English': 'Not a separate JSS1 source: 2 rows are English Studies weeks 1-2 misclassified (D6).',
    'English Language': 'T1 has 11 scheme rows plus 10 lesson rows (D3). T2 weeks 1-2 misfiled under Literature (D6).',
    'Yoruba': 'T2 source covers weeks 1-5 only. T3 has 9 scheme rows plus 9 lesson rows (D4).',
    'Cultural & Creative Arts': 'T2/T3 come from FINE ART files mapped to CCA by the existing importer. T3 row #1 is a scheme table (D5).',
    'Agricultural Science': 'T3 row #1 is a scheme table (D5).',
}
coverage = []
for s in subjects:
    row = {'class_name': 'JSS 1', 'subject': s}
    tot = 0
    for t in ('1st Term', '2nd Term', '3rd Term'):
        n = plan_count.get((s, t), 0)
        row[f'term{TERM_NO[t]}_import_plan_topics'] = n
        tot += n
    row['import_plan_total'] = tot
    row['pending_not_in_plan'] = 9 if s == 'Music' else 0
    row['rows_needing_review'] = sum(v for (ss, _), v in flagcount.items() if ss == s)
    row['terms_with_topics'] = ' '.join(str(TERM_NO[t]) for t in ('1st Term', '2nd Term', '3rd Term') if plan_count.get((s, t)))
    row['coverage_status'] = 'all_terms' if row['terms_with_topics'] == '1 2 3' else ('pending_only' if tot == 0 else 'partial_terms')
    row['notes'] = COV_NOTES.get(s, '')
    coverage.append(row)

def write_csv(name, rows, fields):
    with open(os.path.join(out, name), 'w', newline='', encoding='utf-8') as fh:
        w = csv.DictWriter(fh, fieldnames=fields, extrasaction='ignore', lineterminator='\n')
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, '') for k in fields})

INV_FIELDS = list(rows_out[0].keys())
for i, r in enumerate(rows_out, 1):
    r['record_id'] = f'JSS1-{i:04d}'
INV_FIELDS = ['record_id'] + INV_FIELDS
write_csv('topic_inventory.csv', rows_out, INV_FIELDS)
json.dump({'class': 'JSS 1', 'school_code': 'secondary', 'source_archive_sha256': sha(open(archive_p, 'rb').read()),
           'record_count': len(rows_out), 'records': [{k: r[k] for k in INV_FIELDS} for r in rows_out]},
          open(os.path.join(out, 'topic_inventory.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
write_csv('subject_coverage_report.csv', coverage, list(coverage[0].keys()))
write_csv('source_reconciliation.csv', recon, ['container', 'archive_path', 'format', 'bytes', 'sha256', 'class', 'term', 'subjects', 'status', 'rows_in_plan', 'duplicate_of', 'processed_by', 'notes'])
json.dump(plan_rows, open(os.path.join(out, 'import_ready', 'jss1_planned_topic_rows.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# sanitized dry-run log
log = open(dryrun_p, encoding='utf-8').read().replace('/home/claude/clean_root', '<JSS1-archive-root>')
open(os.path.join(out, 'import_ready', 'importer_dry_run.txt'), 'w', encoding='utf-8').write(log)

summary = {
    'plan_rows': len(plan_rows), 'plan_subjects': len({r['subject_name'] for r in plan_rows}),
    'inventory_records': len(rows_out),
    'status_counts': {k: sum(1 for r in rows_out if r['record_status'] == k) for k in sorted({r['record_status'] for r in rows_out})},
    'flag_counts': {k: sum(1 for r in rows_out if k in r['review_flags'].split(';')) for k in sorted({f for r in rows_out for f in r['review_flags'].split(';') if f})},
    'coverage': coverage, 'recon_files': len(recon),
}
json.dump(summary, open('/home/claude/runs/summary.json', 'w'), indent=1)
print(json.dumps({k: v for k, v in summary.items() if k != 'coverage'}, indent=1))
