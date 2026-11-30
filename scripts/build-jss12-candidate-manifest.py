#!/usr/bin/env python3
"""Build the JSS1/JSS2 candidate source manifest from CI probe + identification output.
Status is COVER_IDENTIFIED_FINGERPRINT_RECORDED at most; reviewer_confirmed stays NO until a human signs off.
Subject mapping is taken from the printed cover title (text layer and OCR agree), never from file numbering alone."""
import csv, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent / 'docs/curriculum'
d = root / 'jss1-jss2-revised'
probe = {(r['class'], r['n']): r for r in csv.DictReader(open(d / 'discovery/JSS1_JSS2_PDF_PROBE.csv', newline=''))}
lead = {(r['class'], r['n']): r for r in csv.DictReader(open(d / 'discovery/JSS1_JSS2_IDENTIFICATION_LEADS.csv', newline=''))}
official = {r['source_id']: r for r in csv.DictReader(open(root / 'NERDC_OFFICIAL_PDF_FINGERPRINTS.csv', newline=''))}
# (class, n) -> (subject_id, cover keyword that must appear in text layer or OCR)
m = {
 ('jss_1','1'):('ENGLISH','ENGLISH STUDIES'),('jss_1','2'):('MATHEMATICS','MATHEMATICS'),('jss_1','3'):('HAUSA','HAUSA'),
 ('jss_1','4'):('IGBO','IGBO'),('jss_1','5'):('YORUBA','YORUBA|YORÙ'),('jss_1','6'):('PHE','PHYSICAL AND HEALTH'),
 ('jss_1','7'):('CRS','CHRISTIAN RELIGIOUS'),('jss_1','8'):('ISLAMIC_STUDIES','ISLAMIC'),('jss_1','9'):('NIGERIAN_HISTORY','NIGERIAN HISTORY'),
 ('jss_1','10'):('SOCIAL_CITIZENSHIP','SOCIAL AND CITIZENSHIP'),('jss_1','11'):('CCA','CULTURAL AND CREATIVE'),('jss_1','12'):('ARABIC','ARABIC'),
 ('jss_1','13'):('FRENCH','FRENCH'),('jss_1','14'):('INTERMEDIATE_SCIENCE','INTERMEDIATE SCIENCE'),('jss_1','15'):('DIGITAL_TECHNOLOGIES','DIGITAL TECHNOLOGIES'),
 ('jss_1','16'):('BUSINESS_STUDIES','BUSINESS STUDIES'),
 ('jss_2','1'):('ENGLISH','ENGLISH STUDIES'),('jss_2','2'):('MATHEMATICS','MATHEMATICS'),('jss_2','3'):('HAUSA','HAUSA'),
 ('jss_2','5'):('YORUBA','YORUBA'),('jss_2','6'):('PHE','PHYSICAL AND HEALTH'),('jss_2','7'):('CRS','CHRISTIAN RELIGIOUS'),
 ('jss_2','8'):('ISLAMIC_STUDIES','ISLAMIC'),('jss_2','9'):('NIGERIAN_HISTORY','NIGERIAN HISTORY'),('jss_2','10'):('SOCIAL_CITIZENSHIP','SOCIAL AND CITIZENSHIP'),
 ('jss_2','11'):('CCA','CULTURAL AND CREATIVE'),('jss_2','14'):('INTERMEDIATE_SCIENCE','INTERMEDIATE SCIENCE'),
 ('jss_2','15'):('DIGITAL_TECHNOLOGIES','DIGITAL TECHNOLOGIES'),('jss_2','16'):('BUSINESS_STUDIES','BUSINESS STUDIES'),
}
cols = ['class','subject_id','source_url','bytes','sha256','pdf_pages','edition_evidence','cover_class_evidence','cover_match','official_manifest_source_id','status','reviewer_confirmed']
rows, bad = [], []
for (c, n), (sid, kw) in m.items():
    p, l = probe[(c, n)], lead[(c, n)]
    cls = 'JSS1' if c == 'jss_1' else 'JSS2'
    text = (p['cover_text_first_lines'] + ' ' + l['subject_lines_p1_8'] + ' ' + l['ocr_cover_lines']).upper()
    ed = re.search(r'(SEPTEMBER|OCTOBER)[ ,]+2025', l['ocr_cover_lines'].upper())
    # Yoruba covers may state the class in Yoruba (ILE-EKO SEKONDIRI KEKERE 1 = JSS 1); only that phrase is accepted.
    cl = re.search(r'JSS ?%s|JUNIOR SECONDARY SCHOOL %s|SEKONDIRI KEKERE ?%s' % ((cls[-1],) * 3), text)
    if not (re.search(kw, text) and ed and cl and p['sha256'] == l['sha256']): bad.append((c, n)); continue
    oid = next((k for k, v in official.items() if v['source_url'] == p['url']), '')
    if oid: assert official[oid]['sha256'] == p['sha256'] and official[oid]['bytes'] == p['bytes'], oid
    rows.append([cls, sid, p['url'], p['bytes'], p['sha256'], p['pdf_pages'], 'September 2025' if 'SEPTEMBER' in ed[0] else ed[0], cl[0], kw, oid,
                 'SHA256_VERIFIED_OFFICIAL_MANIFEST' if oid else 'COVER_IDENTIFIED_FINGERPRINT_RECORDED', 'NO'])
assert not bad, bad
rows.sort(key=lambda r: (r[0], r[1]))
with open(d / 'JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv', 'w', newline='') as h:
    w = csv.writer(h, lineterminator='\n'); w.writerow(cols); w.writerows(rows)
print(len(rows), 'manifest rows')
