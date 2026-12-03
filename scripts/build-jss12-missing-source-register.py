#!/usr/bin/env python3
"""Missing-source register for JSS1/JSS2; distinguishes retrieved candidates from verified sources."""
import csv, pathlib
d = pathlib.Path(__file__).resolve().parent.parent / 'docs/curriculum/jss1-jss2-revised'
reg = list(csv.DictReader(open(d / 'JSS1_JSS2_SUBJECT_REGISTER.csv', newline='')))
probe = list(csv.DictReader(open(d / 'discovery/JSS1_JSS2_PDF_PROBE.csv', newline='')))
extra = d / 'discovery/JSS1_JSS2_EXTENDED_PROBE.csv'
if extra.exists(): probe += [r for r in csv.DictReader(open(extra, newline=''))]
listing_path = d / 'discovery/listing-candidates/LMIS_LISTING_CANDIDATES.csv'
listing = list(csv.DictReader(open(listing_path, newline=''))) if listing_path.exists() else []
trade_slot_ids = {'1':'TRADE_SOLAR_PV','2':'TRADE_FASHION','3':'TRADE_LIVESTOCK','4':'TRADE_BEAUTY','5':'TRADE_HARDWARE_GSM','6':'TRADE_HORTICULTURE'}
trade_candidates = {}
trade_listing_rows = {}
for r in listing:
    if r['listing'] in ('JSS1_TRADES','JSS2_TRADES'):
        cls = r['listing'][:4]
        sid = trade_slot_ids[r['sn']]
        trade_listing_rows[(cls,sid)] = r
        if r['pdf_url'] and r['pdf_http'] == '200':
            trade_candidates[(cls,sid)] = r
miss = [r for r in reg if r['source_status'] == 'NOT_RETRIEVED']
slot_lead = {('JSS2','IGBO'): '4', ('JSS2','ARABIC'): '12', ('JSS2','FRENCH'): '13'}
attempts = [r for r in probe if r['http_status'] != '200' or r['is_pdf'] != 'yes']
with open(d / 'MISSING_SOURCE_ATTEMPTS.csv', 'w', newline='') as h:
    w = csv.writer(h, lineterminator='\n'); w.writerow(['class','n','url','http_status','is_pdf'])
    for r in sorted(attempts, key=lambda r: (r['class'], int(r['n']))): w.writerow([r['class'].replace('jss_','JSS'), r['n'], r['url'], r['http_status'], r['is_pdf']])
cols = ['class','subject_id','subject','requirement','attempted_urls','attempt_count','http_results','slot_lead','status','next_pursuit_action','owner_action_required']
rows = []
for r in miss:
    cls, sid = r['class'], r['subject_id']
    pc = 'jss_1' if cls == 'JSS1' else 'jss_2'
    lead = slot_lead.get((cls, sid), '')
    candidate = trade_candidates.get((cls, sid))
    listing_row = trade_listing_rows.get((cls, sid))
    if candidate:
        rows.append([cls,sid,r['subject'],r['requirement'],candidate['pdf_url'],'1',candidate['pdf_http'],'none',
            'CANDIDATE_FOUND_REVIEW_PENDING',
            'Independent reviewer must confirm cover class/subject/edition; only then fingerprint-promote and extract topics with page references',
            'YES: human reviewer must confirm class, subject and edition; candidate remains NOT_APPROVED'])
        continue
    if listing_row and sid.startswith('TRADE_') and not listing_row['pdf_url']:
        rows.append([cls,sid,r['subject'],r['requirement'],
            f"{listing_row['listing']} slot {listing_row['sn']}: no PDF link on official listing",'1',
            'NO_LINK_ON_OFFICIAL_LISTING','none','OPEN',
            'Obtain an authoritative NERDC PDF location or confirmation; do not substitute another trade or edition',
            'YES: obtain authoritative source location or confirmation from NERDC/curriculum owner'])
        continue
    att = [p for p in probe if p['class'] == pc and p['n'] == lead] if lead else []
    action = 'Slot returned 404; check NERDC/LMIS for a different path or publication; do not substitute JSS1 or another subject'
    codes = sorted({p['http_status'] for p in att})
    rows.append([cls,sid,r['subject'],r['requirement'],
        att[0]['url'] if att else '',len(att),';'.join(codes),
        f'JSS2 slot {lead} (analogy to JSS1 only, not evidence)' if lead else 'none','OPEN',action,
        'YES: obtain official document location or confirmation it is not published'])
with open(d / 'MISSING_SOURCE_REGISTER.csv', 'w', newline='') as h:
    w = csv.writer(h, lineterminator='\n'); w.writerow(cols); w.writerows(rows)
print(len(rows),'missing official-source rows;',len(trade_candidates),'trade candidates awaiting review;',len(attempts),'failed attempts')
