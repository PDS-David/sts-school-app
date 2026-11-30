#!/usr/bin/env python3
"""Build JSS 3 incoming curriculum deliverables from importer dry-run evidence.
Inputs (scratchpad): rows.json, music_rows.json, dryrun.txt, root/, txt/, x1..x3, zips list.
Output: <repo>/docs/curriculum/incoming/jss3/
"""
import csv, hashlib, io, json, os, re, sys, zipfile, difflib, collections
S = sys.argv[1]; REPO = sys.argv[2]; ATT = sys.argv[3]
OUT = os.path.join(REPO, 'docs/curriculum/incoming/jss3')
IMP = os.path.join(OUT, 'import-ready')
os.makedirs(IMP, exist_ok=True)

def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()
def nsha(t):
    return hashlib.sha256(re.sub(r'\s+', ' ', t).strip().lower().encode()).hexdigest()

TERMTAG = {'1ST': '1st Term', '2ND': '2nd Term', '3RD': '3rd Term'}
def src_term_of(path):
    m = re.search(r'JSS3 ([123](?:ST|ND|RD)) TERM', path)
    return TERMTAG[m.group(1)] if m else ''
def rel(path):
    i = path.index('JSS 3/')
    return path[i:]

# ---------- archives ----------
archives = []
for fn in sorted(os.listdir(ATT)):
    if fn.endswith('.zip'):
        archives.append(fn)
arch_label = {}
members = []  # (archive_name_clean, member, size, date, term)
for fn in archives:
    clean = re.sub(r'^[0-9a-f]{8}-', '', fn)
    z = zipfile.ZipFile(os.path.join(ATT, fn))
    for i in z.infolist():
        if i.is_dir(): continue
        members.append(dict(archive=clean, member=i.filename, size=i.file_size,
                            date='%04d-%02d-%02d' % i.date_time[:3]))
# repo expected hashes
exp = {}
with open(os.path.join(REPO, 'docs/jss3/batch2-close/F_INTEGRATION/EXPECTED_SOURCES.csv'), newline='', encoding='utf-8') as f:
    for r in csv.DictReader(f): exp[r['source_document']] = r['expected_sha256']

# ---------- importer rows ----------
rows = json.load(open(os.path.join(S, 'rows.json')))
music = json.load(open(os.path.join(S, 'music_rows.json')))
dry = open(os.path.join(S, 'dryrun.txt'), encoding='utf-8').read()

# third-term map
m = re.search(r'JSS3 THIRD-TERM SOURCE -> DESTINATION MAP \(csv\)\n(.*?)\nEND JSS3 THIRD-TERM MAP', dry, re.S)
tmap = list(csv.DictReader(io.StringIO(m.group(1))))
# held pending
held = []
for ln in dry.splitlines():
    if ln.startswith('  HELD: '):
        parts = ln[len('  HELD: '):].split(' / ', 5)
        held.append(dict(cls=parts[0], subject=parts[1], term=parts[2].replace('original term ', ''),
                         file=parts[3], week=parts[4], title=parts[5]))
assert len(held) == 8, len(held)

WORDS = {'ONE':1,'TWO':2,'THREE':3,'FOUR':4,'FIVE':5,'SIX':6,'SEVEN':7,'EIGHT':8,'NINE':9,'TEN':10,'ELEVEN':11,'TWELVE':12,'THIRTEEN':13}
def weeks_of(label):
    s = label.upper()
    s = re.sub(r'\(MANIFEST:.*?\)', '', s)
    nums = set()
    for w, n in WORDS.items():
        if re.search(r'\b%s\b' % w, s): nums.add(n)
    ds = [int(x) for x in re.findall(r'\d+', s)]
    if re.search(r'\d+\s*(?:-|–|TO)\s*\d+', s) and len(ds) >= 2:
        a, b = ds[0], ds[1]
        if a <= b <= 20: nums.update(range(a, b + 1)); ds = ds[2:]
    for d in ds:
        if 1 <= d <= 20: nums.add(d)
    return nums

def mode_of(title):
    t = title.lower()
    if re.search(r'\bexam(?:s|ination|inations)?\b|past question|jsce|jssce|practice past', t): return 'examination_preparation'
    if re.search(r'^\W*(?:revis|review|recapitulation)', t): return 'revision'
    return 'instructional'

SUBJ_ORDER = ['Agricultural Science','Basic Science','Basic Technology','Business Studies','Civic Education',
              'Cultural & Creative Arts','English Language','French','Home Economics','Mathematics','Music',
              'Physical & Health Education','Social Studies','Yoruba']
TERM_ORDER = {'1st Term': 1, '2nd Term': 2, '3rd Term': 3}
SLUG = {s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-') for s in SUBJ_ORDER}

inv = []
def add(**k):
    k.setdefault('notes', ''); k.setdefault('duplicate_of', ''); k.setdefault('body_chars', ''); k.setdefault('body_sha256_normalized', '')
    inv.append(k)

# A: importer rows
for r in rows:
    fp = rel(r['filePath'])
    add(record_id='', class_name=r['className'], class_slug='jss3', subject=r['subjectName'], subject_slug=SLUG[r['subjectName']],
        source_term=src_term_of(fp), destination_term=r['termLabel'], order_index=r['orderIndex'],
        source_week=r['weekLabel'].strip(), topic_title=r['title'].strip(), delivery_mode=mode_of(r['title']),
        status='importer_parsed', import_ready='yes', source_file=fp,
        source_location='document body; week label "%s"' % ' '.join(r['weekLabel'].split()),
        body_chars=len(r['sourceReference']), body_sha256_normalized=nsha(r['sourceReference']))

# B: third-term map rows not in the importer rows
def third_status(c, kind):
    return {'revision': 'excluded_revision_marker', 'examination': 'excluded_examination_marker',
            'exact-duplicate': 'excluded_exact_duplicate', 'held': 'held_owner_decision'}.get(c)
n_instr_map = 0
for t in tmap:
    c = t['classification']
    fp = 'JSS 3/JSS3 3RD TERM/' + t['source_file']
    if c == 'instructional':
        n_instr_map += 1; continue  # already represented in importer rows (redistributed)
    mode = {'revision': 'revision', 'examination': 'examination_preparation'}.get(c)
    if c in ('exact-duplicate', 'held'): mode = mode_of(t['source_heading'])
    note = t['note']
    if t['kind'] == 'scheme-only': note = '[scheme-only line, no lesson body] ' + note
    add(record_id='', class_name='JSS 3', class_slug='jss3', subject=t['subject'], subject_slug=SLUG[t['subject']],
        source_term='3rd Term', destination_term='', order_index='', source_week=t['source_week'], topic_title=t['source_heading'].strip(),
        delivery_mode=mode, status=third_status(c, t['kind']), import_ready='no', source_file=fp,
        source_location=('scheme-of-work line' if t['kind'] == 'scheme-only' else 'document body; week label "%s"' % t['source_week']),
        duplicate_of=t['duplicate_of'], body_sha256_normalized=t['source_content_sha256'], notes=note)
assert n_instr_map == 50, n_instr_map

# C: manifest-pending held entries
for h in held:
    fp = h['file'].replace('JSS3 1ST TERM /', 'JSS3 1ST TERM/').replace('JSS3 2ND TERM /', 'JSS3 2ND TERM/')
    add(record_id='', class_name='JSS 3', class_slug='jss3', subject=h['subject'], subject_slug=SLUG[h['subject']],
        source_term=h['term'], destination_term='', order_index='', source_week=re.sub(r'\s*\(manifest:.*\)', '', h['week'], flags=re.I),
        topic_title=h['title'].strip(), delivery_mode=mode_of(h['title']), status='held_owner_decision', import_ready='no',
        source_file=fp, source_location='scheme/week entry held by importer manifest',
        notes='Held by repository importer (jss3PendingEntries): integration status "pending parser and plan integration; do not import"; no owner approval on record.')

# D: Music Alpha RTF candidates
for i, r in enumerate(music, 1):
    add(record_id='', class_name='JSS 3', class_slug='jss3', subject='Music', subject_slug='music', source_term='1st Term',
        destination_term='1st Term (provisional)', order_index='', source_week=' '.join(r['weekLabel'].split()),
        topic_title=' '.join(r['title'].split()), delivery_mode=mode_of(r['title']), status='rtf_candidate_unconfirmed',
        import_ready='no', source_file='JSS 3/JSS3 1ST TERM/JSS3 Alpha term music Enote.rtf',
        source_location='document body (RTF converted to DOCX with LibreOffice, scratch only); week label "%s"' % ' '.join(r['weekLabel'].split()),
        body_chars=len(r['sourceReference']), body_sha256_normalized=nsha(r['sourceReference']),
        notes='Importer rejects RTF; rows parsed from a scratch LibreOffice DOCX conversion. Repository expects an owner-supplied converted DOCX (sha256 2556cd70...). Not confirmed; ordering relative to the 3 Third-Term Music rows already placed in 1st Term is undecided.')

# duplicate flags among importer rows (exact body, possible title)
imp = [r for r in inv if r['status'] == 'importer_parsed']
byhash = collections.defaultdict(list)
for r in imp: byhash[r['body_sha256_normalized']].append(r)
def norm(t): return re.sub(r'[^a-z0-9 ]', '', t.lower()).strip()
exact_dups, possible_dups = [], []
for h, lst in byhash.items():
    if len(lst) > 1: exact_dups.append(lst)
by_subj = collections.defaultdict(list)
for r in imp: by_subj[r['subject']].append(r)
for subj, lst in by_subj.items():
    for i in range(len(lst)):
        for j in range(i + 1, len(lst)):
            a, b = lst[i], lst[j]
            if a['body_sha256_normalized'] == b['body_sha256_normalized']: continue
            ta, tb = norm(a['topic_title']), norm(b['topic_title'])
            if len(ta) < 5 or len(tb) < 5: continue
            if ta == tb or difflib.SequenceMatcher(None, ta, tb).ratio() >= 0.88:
                possible_dups.append((a, b))
for lst in exact_dups:
    for r in lst[1:]: r['duplicate_of'] = '%s/%s/#%s' % (lst[0]['subject'], lst[0]['destination_term'], lst[0]['order_index'])
pd_keys = {id(x) for p in possible_dups for x in p}
for a, b in possible_dups:
    for r in (a, b):
        r['notes'] = (r['notes'] + ' ' if r['notes'] else '') + 'Possible duplicate title (see validation_report.md).'

# sort + ids
def key(r):
    st = r['status']
    return (SUBJ_ORDER.index(r['subject']), TERM_ORDER.get(str(r['destination_term']).split(' (')[0] or r['source_term'], 9),
            0 if st == 'importer_parsed' else 1, r['order_index'] if r['order_index'] != '' else 999, TERM_ORDER[r['source_term']])
inv.sort(key=key)
for i, r in enumerate(inv, 1): r['record_id'] = 'JSS3-%04d' % i

FIELDS = ['record_id','class_name','class_slug','subject','subject_slug','source_term','destination_term','order_index','source_week',
          'topic_title','delivery_mode','status','import_ready','source_file','source_location','body_chars','body_sha256_normalized','duplicate_of','notes']
def write_csv(path, fields, rs):
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator='\n'); w.writeheader()
        for r in rs: w.writerow({k: r.get(k, '') for k in fields})
write_csv(os.path.join(OUT, 'topic_inventory.csv'), FIELDS, inv)
json.dump(dict(class_name='JSS 3', class_slug='jss3', generated_by='Claude Code (import-preparation only)',
               record_count=len(inv), status_counts=dict(collections.Counter(r['status'] for r in inv)), records=inv),
          open(os.path.join(OUT, 'topic_inventory.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)

# ---------- import-ready ----------
imp_rows = []
src_ref_by_key = {}
for r, raw in zip([x for x in inv if x['status'] == 'importer_parsed'], [None] * 0): pass
# rows.json order == importer order; rebuild map (subject,destTerm,order)->raw
raw_by = {(x['subjectName'], x['termLabel'], x['orderIndex']): x for x in rows}
ready = []
for r in [x for x in inv if x['status'] == 'importer_parsed']:
    raw = raw_by[(r['subject'], r['destination_term'], r['order_index'])]
    ready.append(dict(school_code='secondary', class_name='JSS 3', subject_name=r['subject'], term_label=r['destination_term'],
                      order_index=r['order_index'], week_label=r['source_week'], title=r['topic_title'],
                      source_file=r['source_file'], source_term=r['source_term'], delivery_mode=r['delivery_mode'],
                      inventory_record_id=r['record_id'], source_reference=raw['sourceReference']))
RF = ['school_code','class_name','subject_name','term_label','order_index','week_label','title','source_file','source_term','delivery_mode','inventory_record_id','source_reference']
write_csv(os.path.join(IMP, 'jss3_topics_import_ready.csv'), RF, ready)
json.dump(ready, open(os.path.join(IMP, 'jss3_topics_import_ready.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
mus = [dict(school_code='secondary', class_name='JSS 3', subject_name='Music', term_label='1st Term (provisional)', order_index='',
            week_label=' '.join(r['weekLabel'].split()), title=' '.join(r['title'].split()),
            source_file='JSS 3/JSS3 1ST TERM/JSS3 Alpha term music Enote.rtf', status='UNCONFIRMED - do not import', source_reference=r['sourceReference'])
       for r in music]
os.makedirs(os.path.join(IMP, 'unconfirmed'), exist_ok=True)
json.dump(mus, open(os.path.join(IMP, 'unconfirmed/music_alpha_rtf_candidates.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)

# ---------- source reconciliation ----------
def txtname(path):
    t = {'1ST':'1ST','2ND':'2ND','3RD':'3RD'}[re.search(r'([123](?:ST|ND|RD)) TERM', path).group(1)]
    return os.path.join(S, 'txt', '%s--%s.txt' % (t, os.path.splitext(os.path.basename(path))[0]))
srcrows = []
root = os.path.join(S, 'root')
files = []
for d, _, fs in os.walk(root):
    for f in fs: files.append(os.path.join(d, f))
files.sort(key=lambda p: (src_term_of(p), os.path.basename(p).lower()))
mem_by = {(mm['archive'], os.path.basename(mm['member'])): mm for mm in members}
arch_of_term = {'1st Term': 'JSS3_1ST_TERM_-20230730T165411Z-001.zip', '2nd Term': 'JSS3_2ND_TERM_-20230730T165414Z-001.zip', '3rd Term': 'JSS3_3RD_TERM_-20230730T165421Z-001.zip'}
imp_by_file = collections.Counter(); 
for r in inv:
    if r['status'] == 'importer_parsed': imp_by_file[r['source_file']] += 1
map_by_file = collections.Counter()
for r in inv:
    if r['source_term'] == '3rd Term': map_by_file[r['source_file']] += 1
hash_seen = collections.defaultdict(list)
for p in files: hash_seen[sha(p)].append(p)
for p in files:
    fp = rel(p); h = sha(p); st = src_term_of(p); b = os.path.basename(p)
    mm = mem_by.get((arch_of_term[st], b), {})
    ex_key = os.path.basename(os.path.dirname(mm['member'])) + '/' + b if mm else ''
    ex_key = mm.get('member', '')
    expected = exp.get(ex_key, '')
    status_hash = 'not_in_repository_manifest' if not expected else ('MATCH' if expected == h else 'MISMATCH')
    ext = os.path.splitext(b)[1].lower()
    if ext == '.rtf':
        processed = 'no_by_importer; yes_by_scratch_conversion'
        rows_n = 0; note = 'Importer rejects RTF. Converted to DOCX with LibreOffice (scratch) and parsed: 8 candidate Music rows (weeks 1-8), unconfirmed. Byte-identical standalone upload also supplied (sha256 matches).'
    else:
        processed = 'yes'; rows_n = imp_by_file.get(fp, 0)
        note = ''
    tx = ''
    try: tx = open(txtname(p), encoding='utf-8', errors='replace').read()
    except Exception: pass
    wk = len([l for l in tx.splitlines() if re.match(r'\s*(week|wk)\b', l, re.I)]) if tx else ''
    if st == '3rd Term':
        n3 = map_by_file.get(fp, 0)
        note = ('Third Term source redistributed by importer: %d map entries (rows placed in 1st/2nd Term appear in the inventory with source_term=3rd Term). ' % n3) + note
    if status_hash == 'MISMATCH': note += ' Hash differs from repository expected source.'
    dupe = [os.path.basename(x) for x in hash_seen[h] if x != p]
    srcrows.append(dict(source_term=st, archive=arch_of_term[st], archive_member=mm.get('member', ''), size_bytes=os.path.getsize(p),
        archive_member_date=mm.get('date', ''), sha256=h, format=ext.lstrip('.'), readable='yes', processed=processed,
        subjects_identified=', '.join(sorted({r['subject'] for r in inv if r['source_file'] == fp})) or ('Music' if ext == '.rtf' else ''),
        importer_rows_destination=rows_n, inventory_records_total=sum(1 for r in inv if r['source_file'] == fp),
        independent_week_marker_lines=wk, repo_expected_sha256=expected, repo_hash_status=status_hash,
        exact_duplicate_in_upload=';'.join(dupe), notes=note.strip()))
# standalone RTF
sa = [f for f in os.listdir(ATT) if f.endswith('.rtf')][0]
shsa = sha(os.path.join(ATT, sa))
srcrows.append(dict(source_term='1st Term', archive='(standalone upload)', archive_member=re.sub(r'^[0-9a-f]{8}-', '', sa), size_bytes=os.path.getsize(os.path.join(ATT, sa)),
    archive_member_date='', sha256=shsa, format='rtf', readable='yes', processed='duplicate_of_archive_member', subjects_identified='Music',
    importer_rows_destination=0, inventory_records_total=0, independent_week_marker_lines='', repo_expected_sha256='', repo_hash_status='not_applicable',
    exact_duplicate_in_upload='JSS3 Alpha term music Enote.rtf (1ST TERM archive)', notes='Byte-identical to the RTF inside the 1ST TERM archive; adds no new source.'))
SF = list(srcrows[0].keys())
write_csv(os.path.join(OUT, 'source_reconciliation.csv'), SF, srcrows)

# ---------- subject coverage ----------
cov = []
for subj in SUBJ_ORDER:
    for term in ['1st Term', '2nd Term']:
        rs = [r for r in inv if r['subject'] == subj and r['status'] == 'importer_parsed' and r['destination_term'] == term]
        from_orig = sum(1 for r in rs if r['source_term'] == term)
        from_third = sum(1 for r in rs if r['source_term'] == '3rd Term')
        modes = collections.Counter(r['delivery_mode'] for r in rs)
        orders = sorted(r['order_index'] for r in rs)
        contiguous = orders == list(range(1, len(orders) + 1))
        # excluded
        ex = [r for r in inv if r['subject'] == subj and r['source_term'] == term and r['status'] != 'importer_parsed' and r['status'] != 'rtf_candidate_unconfirmed']
        cand = [r for r in inv if r['subject'] == subj and r['source_term'] == term and r['status'] == 'rtf_candidate_unconfirmed']
        weeks = set()
        for r in inv:
            if r['subject'] == subj and r['source_term'] == term and r['status'] != 'rtf_candidate_unconfirmed':
                weeks |= weeks_of(r['source_week'])
        gap = [w for w in range(1, max(weeks) + 1) if w not in weeks] if weeks else []
        cov.append(dict(class_name='JSS 3', subject=subj, term=term, importer_rows=len(rs), from_original_term_source=from_orig,
            from_third_term_redistribution=from_third, instructional=modes['instructional'], revision=modes['revision'],
            examination_preparation=modes['examination_preparation'],
            held_or_excluded_records_with_this_source_term=len(ex), rtf_unconfirmed_candidates=len(cand),
            order_index_contiguous='yes' if contiguous else 'NO', source_weeks_seen_for_term=';'.join(map(str, sorted(weeks))),
            source_weeks_absent_within_range=';'.join(map(str, gap)),
            status='OK' if rs else 'NO ROWS'))
    # third term source summary row
    rs3 = [r for r in inv if r['subject'] == subj and r['source_term'] == '3rd Term']
    c3 = collections.Counter(r['status'] for r in rs3)
    cov.append(dict(class_name='JSS 3', subject=subj, term='3rd Term (source only; no destination term)', importer_rows=0,
        from_original_term_source='', from_third_term_redistribution=c3['importer_parsed'], instructional='', revision=sum(1 for r in rs3 if r['status']=='excluded_revision_marker'),
        examination_preparation=sum(1 for r in rs3 if r['status']=='excluded_examination_marker'),
        held_or_excluded_records_with_this_source_term=sum(v for k, v in c3.items() if k not in ('importer_parsed',)),
        rtf_unconfirmed_candidates=0, order_index_contiguous='n/a', source_weeks_seen_for_term='', source_weeks_absent_within_range='',
        status='redistributed into 1st/2nd Term by importer rule; see topic_inventory.csv'))
CF = list(cov[0].keys())
write_csv(os.path.join(OUT, 'subject_coverage_report.csv'), CF, cov)

# ---------- stats for reports ----------
stats = dict(
    total_inventory=len(inv), importer_rows=len(imp), ready=len(ready),
    by_status=dict(collections.Counter(r['status'] for r in inv)),
    by_mode_imp=dict(collections.Counter(r['delivery_mode'] for r in imp)),
    exact_dups=[[(r['subject'], r['destination_term'], r['order_index'], r['topic_title']) for r in l] for l in exact_dups],
    possible_dups=[((a['subject'], a['destination_term'], a['order_index'], a['topic_title'], a['source_file']),
                    (b['subject'], b['destination_term'], b['order_index'], b['topic_title'], b['source_file'])) for a, b in possible_dups],
    hash_status=dict(collections.Counter(r['repo_hash_status'] for r in srcrows)),
    subj_term={c['subject']+' | '+c['term']: c['importer_rows'] for c in cov if c['term'] in ('1st Term', '2nd Term')},
    gaps={c['subject']+' | '+c['term']: c['source_weeks_absent_within_range'] for c in cov if c['source_weeks_absent_within_range']},
    noncontig=[(c['subject'], c['term']) for c in cov if c['order_index_contiguous'] == 'NO'],
)
json.dump(stats, open(os.path.join(S, 'stats.json'), 'w'), indent=1, default=str)
print(json.dumps(stats, indent=1, default=str)[:6000])
