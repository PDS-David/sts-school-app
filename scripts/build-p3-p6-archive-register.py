#!/usr/bin/env python3
"""Read-only identity/topic register for the school-supplied Primary 3 and Primary 6 archives.
Usage: build-p3-p6-archive-register.py <BASIC_THREE.zip> <BASIC_SIX.zip> [workdir]
Needs soffice (LibreOffice). Writes derived CSVs only; source documents are never copied into the repo.
These archives are legacy school e-notes, NOT NERDC-published documents: nothing here marks a revised-NERDC slot verified."""
import sys, os, re, csv, zipfile, hashlib, shutil, subprocess, collections, io
OUT = 'docs/curriculum/primary1-6/p3-p6-archive'
zips = {'Primary 3': sys.argv[1], 'Primary 6': sys.argv[2]}
work = sys.argv[3] if len(sys.argv) > 3 else '/tmp/p36work'
os.makedirs(work, exist_ok=True)

def walk_zip(zf, trail):
    for n in zf.namelist():
        if n.endswith('/'): continue
        data = zf.read(n)
        if n.lower().endswith('.zip'):
            yield from walk_zip(zipfile.ZipFile(io.BytesIO(data)), trail + [os.path.basename(n)])
        elif n.lower().endswith(('.doc', '.docx')):
            yield trail, n, data

TERM_FOLDER = lambda p: ('1' if re.search(r'1st|first', p, re.I) else '2' if re.search(r'2nd|second', p, re.I) else '3' if re.search(r'3rd|third', p, re.I) else '')
def to_text(sha, data, ext):
    t = f'{work}/{sha}.txt'
    if not os.path.exists(t):
        src = f'{work}/{sha}.{ext}'; open(src, 'wb').write(data)
        subprocess.run(['soffice', '--headless', '--convert-to', 'txt:Text', '--outdir', work, src], capture_output=True, timeout=240)
    return open(t, errors='ignore').read().lstrip('\ufeff')

SUBJ_FILE = [('agric', 'Agricultural Science'), ('home econ', 'Home Economics'), ('basic sci', 'Basic Science'), ('bst', 'Basic Science and Technology'),
             ('basic tech', 'Basic Technology'), ('ict', 'ICT / Computer Studies'), ('computer', 'ICT / Computer Studies'), ('civic', 'Civic Education'),
             ('sos', 'Social Studies'), ('social', 'Social Studies'), ('cca', 'Cultural and Creative Arts'), ('phe', 'Physical and Health Education'),
             ('math', 'Mathematics'), ('eng', 'English Language')]
def subj_from_name(n):
    b = os.path.basename(n).lower()
    for k, v in SUBJ_FILE:
        if k in b: return v
    return 'UNKNOWN'
SUBJ_TEXT = [('agricultur', 'Agricultural Science'), ('home econom', 'Home Economics'), ('civic', 'Civic Education'), ('social studies', 'Social Studies'),
             ('cultural and creative', 'Cultural and Creative Arts'), ('cca', 'Cultural and Creative Arts'), ('physical and health', 'Physical and Health Education'),
             ('phe', 'Physical and Health Education'), ('mathematic', 'Mathematics'), ('maths', 'Mathematics'), ('english', 'English Language'),
             ('computer', 'ICT / Computer Studies'), ('ict', 'ICT / Computer Studies'), ('basic science and technology', 'Basic Science and Technology'),
             ('basic technology', 'Basic Technology'), ('basic science', 'Basic Science'), ('you and technology', 'Basic Technology')]
def subj_from_text(t):
    h = t[:1200].lower()
    return sorted({v for k, v in SUBJ_TEXT if re.search(r'\b' + re.escape(k) + r'\b', h)})
def terms_in_text(t):
    h = t[:1500].lower(); s = set()
    if re.search(r'\b(first|1st|ist)\s+term', h): s.add('1')
    if re.search(r'\b(second|2nd)\s+term', h): s.add('2')
    if re.search(r'\b(third|3rd)\s+term', h): s.add('3')
    return sorted(s)
def classes_in_text(t):
    h = t[:3000].lower(); s = set()
    words = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six'}
    for n, w in words.items():
        if re.search(rf'\b(pry|primary|basic)\s*{n}\b|\b(primary|basic|pry)\s+{w}\b|\bp{n}\b', h): s.add(f'Primary {n}')
    return sorted(s)

def topics(t):
    out = []
    for m in re.finditer(r'(?im)^\s*topic\s*:\s*(.+)$', t):
        v = re.sub(r'\s+', ' ', m.group(1)).strip(' .')
        if v and (not out or out[-1] != v): out.append(v)
    if out: return out, 'TOPIC_LINES'
    for m in re.finditer(r'(?im)^\s*week\s*[:\-]?\s*(\d+(?:\s*(?:&|and|-)\s*\d+)?)\s*[:\-]\s*(.+)$', t):
        v = re.sub(r'\s+', ' ', m.group(2)).strip(' .')
        if v: out.append(v)
    if out: return out, 'WEEK_LINES'
    for m in re.finditer(r'(?im)^\s*(?:\d{1,2})\.\s+(.{6,120})$', t[:6000]):
        v = re.sub(r'\s+', ' ', m.group(1)).strip(' .')
        out.append(v)
    return out[:20], ('NUMBERED_TOC_HEURISTIC' if out else 'NONE')

docs = collections.OrderedDict()
for cls, zp in zips.items():
    for trail, n, data in walk_zip(zipfile.ZipFile(zp), []):
        sha = hashlib.sha256(data).hexdigest()
        d = docs.setdefault((cls, sha), {'class': cls, 'sha': sha, 'size': len(data), 'ext': n.rsplit('.', 1)[1].lower(), 'paths': [], 'data': data})
        d['paths'].append('/'.join(trail + [n]))
ident, topic_rows = [], []
for (cls, sha), d in docs.items():
    t = to_text(sha, d['data'], d['ext'])
    primary = min(d['paths'], key=len)
    folder_term = TERM_FOLDER(primary.split('/')[-2] if '/' in primary else primary)
    in_terms, in_cls = terms_in_text(t), classes_in_text(t)
    s_name, s_txt = subj_from_name(primary), subj_from_text(t)
    flags = []
    if in_terms and folder_term not in in_terms: flags.append(f'TERM_TEXT_{"+".join(in_terms)}_VS_FOLDER_{folder_term}')
    if not in_terms: flags.append('NO_TERM_IN_FIRST_1500_CHARS')
    if in_cls and cls not in in_cls: flags.append('CLASS_TEXT_MISMATCH:' + '+'.join(in_cls))
    if not in_cls: flags.append('NO_CLASS_IN_FIRST_3000_CHARS')
    if s_txt and s_name not in s_txt and not (s_name.startswith('ICT') and any(x.startswith('ICT') for x in s_txt)): flags.append(f'SUBJECT_NAME_{s_name}_VS_TEXT_{"+".join(s_txt)}')
    if not s_txt: flags.append('NO_SUBJECT_IN_FIRST_1200_CHARS')
    ctrl = sum(1 for ch in t[:5000] if ord(ch) < 32 and ch not in '\n\r\t')
    if ctrl > 20: flags.append('TEXT_EXTRACTION_FAILED_BINARY_CONTENT')
    tsha = hashlib.sha256(re.sub(r'\s+', ' ', t).strip().lower().encode()).hexdigest()
    tl, how = topics(t)
    ident.append({'class': cls, 'folder_term': folder_term, 'subject_from_filename': s_name, 'subject_keywords_in_text': '+'.join(s_txt),
                  'term_in_text': '+'.join(in_terms), 'class_in_text': '+'.join(in_cls), 'sha256': sha, 'bytes': d['size'], 'format': d['ext'],
                  'text_chars': len(t), 'normalized_text_sha256': tsha, 'path_count': len(d['paths']), 'archive_paths': ' | '.join(sorted(d['paths'])),
                  'first_text_line': re.sub(r'\s+', ' ', next((l for l in t.splitlines() if l.strip()), ''))[:120],
                  'topic_extraction_method': how, 'topics_extracted': len(tl),
                  'identity_flags': ';'.join(flags) or 'NONE',
                  'provenance': 'SCHOOL_SUPPLIED_LEGACY_ENOTE_NOT_NERDC_PUBLISHED', 'review_status': 'UNREVIEWED'})
    for i, v in enumerate(tl, 1):
        topic_rows.append({'class': cls, 'folder_term': folder_term, 'subject_from_filename': s_name, 'order': i, 'topic_as_written': v,
                           'extraction_method': how, 'completeness': 'HEURISTIC_MAY_BE_PARTIAL', 'source_sha256': sha, 'review_status': 'UNREVIEWED', 'nerdc_slot_mapping': 'NOT_MAPPED'})
bytext = collections.defaultdict(list)
for r in ident: bytext[(r['normalized_text_sha256'])].append(r)
for r in ident:
    others = [o for o in bytext[r['normalized_text_sha256']] if o is not r and o['text_chars'] > 200]
    for o in others:
        if (o['class'], o['folder_term']) != (r['class'], r['folder_term']) or o['subject_from_filename'] != r['subject_from_filename']:
            r['identity_flags'] = ('' if r['identity_flags'] == 'NONE' else r['identity_flags'] + ';') + f"TEXT_IDENTICAL_TO:{o['class']}/T{o['folder_term']}/{o['sha256'][:8]}"
ident.sort(key=lambda r: (r['class'], r['folder_term'], r['subject_from_filename'], r['sha256']))
for name, rows in (('P3_P6_ARCHIVE_DOCUMENT_IDENTITY.csv', ident), ('P3_P6_ARCHIVE_TOPICS.csv', topic_rows)):
    with open(f'{OUT}/{name}', 'w', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
print(len(ident), 'unique documents;', len(topic_rows), 'topic rows;', sum(1 for r in ident if r['identity_flags'] != 'NONE'), 'with identity flags')
