#!/usr/bin/env python3
"""Missing-source register for JSS1/JSS2 revised NERDC subjects. Built only from recorded probe results."""
import csv, pathlib
d = pathlib.Path(__file__).resolve().parent.parent / 'docs/curriculum/jss1-jss2-revised'
reg = list(csv.DictReader(open(d / 'JSS1_JSS2_SUBJECT_REGISTER.csv', newline='')))
probe = list(csv.DictReader(open(d / 'discovery/JSS1_JSS2_PDF_PROBE.csv', newline='')))
extra = d / 'discovery/JSS1_JSS2_EXTENDED_PROBE.csv'
if extra.exists(): probe += [r for r in csv.DictReader(open(extra, newline=''))]
miss = [r for r in reg if r['source_status'] == 'NOT_RETRIEVED']
# JSS1 slot analogy is a LEAD only: JSS2 slots 4,12,13 correspond to the JSS1 slots of Igbo, Arabic, French.
slot_lead = {('JSS2','IGBO'): '4', ('JSS2','ARABIC'): '12', ('JSS2','FRENCH'): '13'}
attempts = [r for r in probe if r['http_status'] != '200' or r['is_pdf'] != 'yes']
with open(d / 'MISSING_SOURCE_ATTEMPTS.csv', 'w', newline='') as h:
    w = csv.writer(h, lineterminator='\n'); w.writerow(['class','n','url','http_status','is_pdf'])
    for r in sorted(attempts, key=lambda r: (r['class'], int(r['n']))): w.writerow([r['class'].replace('jss_','JSS'), r['n'], r['url'], r['http_status'], r['is_pdf']])
cols = ['class','subject_id','subject','requirement','attempted_urls','attempt_count','http_results','slot_lead','status','next_pursuit_action','owner_action_required']
rows = []
for r in miss:
    pc = 'jss_1' if r['class'] == 'JSS1' else 'jss_2'
    lead = slot_lead.get((r['class'], r['subject_id']), '')
    if r['subject_id'].startswith('TRADE_'):
        att = [p for p in probe if p['class'] == pc and p['http_status'] != '200' and int(p['n']) > 16]
        action = 'Find the trade-subject curriculum location (crawl results, other URL patterns); confirm with NERDC which trade documents are published for this class'
    else:
        att = [p for p in probe if p['class'] == pc and p['n'] == lead]
        action = 'Slot returned 404; check NERDC/LMIS for a different path or publication; do not substitute JSS1 or another subject'
    codes = sorted({p['http_status'] for p in att})
    rows.append([r['class'], r['subject_id'], r['subject'], r['requirement'],
                 f"/{pc}/necurrdc/{att[0]['n']}.pdf..{att[-1]['n']}.pdf" if len(att) > 1 else (att[0]['url'] if att else ''),
                 len(att), ';'.join(codes), f'JSS2 slot {lead} (analogy to JSS1 only, not evidence)' if lead else 'none', 'OPEN', action,
                 'YES: obtain official document location or confirmation it is not published' ])
with open(d / 'MISSING_SOURCE_REGISTER.csv', 'w', newline='') as h:
    w = csv.writer(h, lineterminator='\n'); w.writerow(cols); w.writerows(rows)
print(len(rows), 'missing-source rows;', len(attempts), 'failed attempts')
