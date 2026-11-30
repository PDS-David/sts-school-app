#!/usr/bin/env python3
"""Read-only audit of SS1 legacy candidate rows against fingerprint-verified revised TOCs.
Candidates are parsed from committed dry-run listings (docs/ss1/audit/REBUILD_20261129/dryrun/subjects/*.stdout.txt).
Nothing is promoted, imported or modified; original wording is preserved verbatim in *_raw columns."""
import csv, re, glob, os, collections
OUT = 'docs/curriculum/ss1-ss2-revised/audits'
PASSING7 = {'agricultural-science','biology','bookkeeping','catering-craft','french','literature','mathematics'}
TOC = {'english': ('ENGLISH_LANGUAGE','SS1_ENGLISH'), 'biology': ('BIOLOGY','SS1_BIOLOGY')}   # legacy slug -> revised TOC; digital-technologies has no legacy counterpart
STOP = set('and the of in to a an for on with by is are as at from or its their his her this that into about'.split())
def norm(s):
    s = re.sub(r'[\t]+',' ',s).lower(); s = re.sub(r'^[\s\-–•\d\.\)\(]+','',s)
    s = re.sub(r'[^a-z0-9 ]+',' ',s); return re.sub(r'\s+',' ',s).strip()
def toks(s): return {t.rstrip('s') for t in norm(s).split() if t not in STOP and len(t)>1}
def score(a,b):
    A,B = toks(a),toks(b)
    if not A or not B: return 0.0
    return len(A&B)/min(len(A),len(B))*0.5 + len(A&B)/len(A|B)*0.5
line = re.compile(r'^\s+SS 1 / (.+?) / (\d)(?:st|nd|rd) Term #(\d+): (.*)$')
rows=[]
for p in sorted(glob.glob('docs/ss1/audit/REBUILD_20261129/dryrun/subjects/*.stdout.txt')):
    slug = os.path.basename(p).split('.')[0]
    for raw in open(p, encoding='utf-8', errors='replace'):
        m = line.match(raw.rstrip('\n'))
        if not m: continue
        rest = m.group(4); parts = rest.rsplit(' / ',2)
        member, week, title = (parts+['','',''])[:3] if len(parts)==3 else (rest,'','')
        rows.append(dict(subject_slug=slug, subject_in_listing=m.group(1), term='T'+m.group(2), order_index=int(m.group(3)),
                         source_member_raw=member, week_label_raw=week, title_raw=title))
tocs = {}
for leg,(name,sid) in TOC.items():
    tocs[leg] = list(csv.DictReader(open(f'docs/curriculum/secondary/ss1/NERDC_SS1_{name}_TOC.csv')))
# duplicates: same normalized title within subject+term
grp = collections.defaultdict(list)
for i,r in enumerate(rows): grp[(r['subject_slug'],r['term'],norm(r['title_raw']))].append(i)
for r in rows:
    r['in_463_set'] = 'Y' if r['subject_slug'] in PASSING7 else 'N'
    key=(r['subject_slug'],r['term'],norm(r['title_raw']))
    r['duplicate_in_subject_term'] = 'Y' if len(grp[key])>1 and norm(r['title_raw']) else 'N'
    t = tocs.get(r['subject_slug'])
    if not t:
        r.update(match_class='NO_VERIFIED_REVISED_SOURCE', score='', matched_topic='', matched_official_page='', matched_outcome=''); 
    else:
        best = max(t, key=lambda x: score(r['title_raw'], x['topic'])); s = score(r['title_raw'], best['topic'])
        exact = norm(r['title_raw']) == norm(best['topic'])
        r['match_class'] = 'EXACT' if exact else ('PARTIAL' if s>=0.5 else 'UNMATCHED')
        r.update(score=f'{s:.2f}', matched_topic=best['topic'] if r['match_class']!='UNMATCHED' else '', matched_official_page=best['official_page'] if r['match_class']!='UNMATCHED' else '',
                 matched_outcome=best['learning_outcome'] if r['match_class']!='UNMATCHED' else '')
    r['promotion_state']='NOT_PROMOTED'
fields=['subject_slug','term','order_index','source_member_raw','week_label_raw','title_raw','in_463_set','duplicate_in_subject_term','match_class','score','matched_topic','matched_official_page','matched_outcome','promotion_state']
with open(f'{OUT}/SS1_CANDIDATE_ROW_AUDIT.csv','w',newline='') as fh:
    w=csv.DictWriter(fh,fieldnames=fields); w.writeheader(); w.writerows([{k:r[k] for k in fields} for r in rows])
# reverse coverage: revised topics with no EXACT/PARTIAL candidate
rev=[]
for leg,t in tocs.items():
    used = {r['matched_topic'] for r in rows if r['subject_slug']==leg and r['matched_topic']}
    for x in t: rev.append(dict(subject_slug=leg, revised_topic=x['topic'], official_page=x['official_page'], candidate_match='YES' if x['topic'] in used else 'NONE'))
with open(f'{OUT}/SS1_REVISED_TOPIC_REVERSE_COVERAGE.csv','w',newline='') as fh:
    w=csv.DictWriter(fh,fieldnames=['subject_slug','revised_topic','official_page','candidate_match']); w.writeheader(); w.writerows(rev)
# summary
c463=[r for r in rows if r['in_463_set']=='Y']
L=['# SS1 candidate-row audit (read-only)','',
 f'Parsed {len(rows)} legacy candidate rows from committed dry-run listings; **{len(c463)} are the 463-row set** (seven dry-run-passing subjects). Nothing was promoted, imported or changed. Original wording is preserved in `title_raw`, `source_member_raw`, `week_label_raw`.','',
 'Matching is automated string/token similarity against the fingerprint-verified revised TOC topics. EXACT = identical after normalisation. PARTIAL = similarity >= 0.50 (a lead for human review, **not** confirmed equivalence). UNMATCHED = no similar revised topic. NO_VERIFIED_REVISED_SOURCE = no verified revised TOC exists for that subject, so the row cannot be assessed.','',
 '## The 463-row set','','| Subject | Rows | EXACT | PARTIAL | UNMATCHED | NO_VERIFIED_REVISED_SOURCE | Duplicate-title rows |','|---|---:|---:|---:|---:|---:|---:|']
for s in sorted(PASSING7):
    rs=[r for r in c463 if r['subject_slug']==s]; cnt=collections.Counter(r['match_class'] for r in rs)
    L.append(f"| {s} | {len(rs)} | {cnt['EXACT']} | {cnt['PARTIAL']} | {cnt['UNMATCHED']} | {cnt['NO_VERIFIED_REVISED_SOURCE']} | {sum(1 for r in rs if r['duplicate_in_subject_term']=='Y')} |")
cnt=collections.Counter(r['match_class'] for r in c463)
L+=[f"| **Total** | {len(c463)} | {cnt['EXACT']} | {cnt['PARTIAL']} | {cnt['UNMATCHED']} | {cnt['NO_VERIFIED_REVISED_SOURCE']} | {sum(1 for r in c463 if r['duplicate_in_subject_term']=='Y')} |",'',
 f"Only Biology ({sum(1 for r in c463 if r['subject_slug']=='biology')} rows) has a verified revised TOC among the seven. The other six subjects ({sum(1 for r in c463 if r['subject_slug']!='biology')} rows) are unassessable until their revised PDFs are recovered.",'',
 '## Other legacy rows (not in the 463 set)','']
for s in TOC:
    if s in PASSING7: continue
    rs=[r for r in rows if r['subject_slug']==s]; cnt=collections.Counter(r['match_class'] for r in rs)
    if not rs: L.append(f"- {s}: **not auditable here.** The earlier dry-run reported it BLOCKED (241 candidate rows) and its committed listing has no parseable per-row lines, so no rows were audited. The revised TOC has 40 topics.")
    else: L.append(f"- {s}: {len(rs)} rows; EXACT {cnt['EXACT']}, PARTIAL {cnt['PARTIAL']}, UNMATCHED {cnt['UNMATCHED']}.")
L+=['','## Revised topics with no candidate lead','']
for s in TOC:
    miss=[x for x in rev if x['subject_slug']==s and x['candidate_match']=='NONE']
    if not any(r['subject_slug']==s for r in rows): L.append(f"- {s}: reverse coverage not assessable (no parsed candidate rows)."); continue
    L.append(f"- {s}: {len(miss)} of {sum(1 for x in rev if x['subject_slug']==s)} revised topics have no candidate lead (see `SS1_REVISED_TOPIC_REVERSE_COVERAGE.csv`).")
L+=['- digital-technologies: 17 revised topics; no legacy SS1 counterpart exists in the candidate set, so all 17 have no candidate lead.','',
 '## Interpretation','','Legacy candidates reflect the old scheme of work, not the revised curriculum. A match is only a lead for reviewers. No candidate is promoted or approved by this audit (`promotion_state` is `NOT_PROMOTED` on every row).','']
open(f'{OUT}/SS1_CANDIDATE_AUDIT_SUMMARY.md','w').write('\n'.join(L)+'\n')
print(len(rows),len(c463),dict(cnt))
