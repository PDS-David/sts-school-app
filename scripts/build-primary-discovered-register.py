#!/usr/bin/env python3
"""Derive docs/curriculum/primary1-6/NERDC_PRIMARY1_6_DISCOVERED_SOURCES.csv from the discovery CSV and PDF cover text.
Only facts printed on the PDF cover are recorded. Nothing is inferred from the slot number."""
import csv, re, sys, pathlib, unicodedata
D = pathlib.Path('docs/curriculum/primary1-6/discovery')
rows = list(csv.DictReader(open(D / 'NERDC_LMIS_PRIMARY_DISCOVERY.csv')))
ALLOWED = {x.lower() for x in ['English Studies','Mathematics','Hausa Language','Igbo Language','Yoruba Language','Basic Science','Basic Science & Technology','Basic Science And Technology','Physical And Health Education','Christian Religious Studies','Islamic Studies','Nigerian History','Social And Citizenship Studies','Cultural And Creative Arts','Arabic Language','French','Basic Digital Literacy','Pre-Vocational Studies']}
out = []
for r in rows:
    if r['http_status'] != '200':
        continue
    cls = r['class']; n = cls.split()[1]; k = r['slot_number']
    txt = (D / 'toc-text' / f'P{n}_{k}_first12pages.txt').read_text(errors='replace')
    lines = [l.strip() for l in txt.splitlines() if l.strip() and l.strip() != '\f']
    title = edition = ''
    head = ' '.join(lines[:60])
    em = re.search(r'©\s*([A-Za-z]+\s+20\d\d)', head)
    edition = em.group(1) if em else ''
    plain = ''.join(c for c in unicodedata.normalize('NFD', head) if unicodedata.category(c) != 'Mn')
    body = re.sub(r'YORU\s*BA', 'YORUBA', plain, flags=re.I)
    body = re.sub(r'FEDERAL MINISTRY OF EDUCATION|NEW REVISED BASIC EDUCATION CURRICULUM', ' ', body, flags=re.I)
    m = re.search(r"((?:(?:[A-ZÀ-Ý][A-ZÀ-Ý'\-]*|&)\s+){1,7}?)(?:FOR\s+)?PRIMARY\s+(\d)\b", re.sub(r'\s+', ' ', body))
    title = (m.group(0).strip() if m else '')
    subject = re.sub(r'\s+FOR\s*$', '', m.group(1).strip(), flags=re.I).title() if m else ''
    printed_class = m.group(2) if m else ''
    status = 'COVER_VERIFIED' if (m and printed_class == n and subject.lower() in ALLOWED) else 'COVER_NOT_VERIFIED'
    edition = edition or 'NOT_EXTRACTED_FROM_TEXT'
    out.append(dict(**{'class': cls}, slot_number=k, subject_on_cover=subject, cover_title=title,
                    edition=edition.replace('©', '').strip(), class_on_cover=f'Primary {printed_class}' if printed_class else '',
                    source_url=r['source_url'], bytes=r['bytes'], sha256=r['sha256'], pdf_pages=r['pdf_pages'],
                    cover_status=status))
f = pathlib.Path('docs/curriculum/primary1-6/NERDC_PRIMARY1_6_DISCOVERED_SOURCES.csv')
with open(f, 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
print(len(out), 'rows;', sum(o['cover_status'] != 'COVER_VERIFIED' for o in out), 'not cover-verified')
