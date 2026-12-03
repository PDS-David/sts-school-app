#!/usr/bin/env python3
"""Generate JSS1/JSS2 revised-NERDC subject register and class-subject-term coverage report.
The official register only promotes fingerprint-manifest sources. The coverage report separately
records retrieved trade PDFs as candidates pending human class/subject/edition review."""
import csv, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
cur = root / 'docs/curriculum'
out = cur / 'jss1-jss2-revised'
fp = {r['source_id']: r for r in csv.DictReader(open(cur / 'NERDC_OFFICIAL_PDF_FINGERPRINTS.csv', newline=''))}
cand = {(r['class'], r['subject_id']): r for r in csv.DictReader(open(out / 'JSS1_JSS2_CANDIDATE_SOURCE_MANIFEST.csv', newline=''))}
listing_path = out / 'discovery/listing-candidates/LMIS_LISTING_CANDIDATES.csv'
trade_slot_ids = {'1':'TRADE_SOLAR_PV','2':'TRADE_FASHION','3':'TRADE_LIVESTOCK','4':'TRADE_BEAUTY','5':'TRADE_HARDWARE_GSM','6':'TRADE_HORTICULTURE'}
trade_candidates = {}
if listing_path.exists():
    for r in csv.DictReader(open(listing_path, newline='')):
        if r['listing'] in ('JSS1_TRADES','JSS2_TRADES') and r['pdf_url'] and r['pdf_http'] == '200':
            trade_candidates[(r['listing'][:4], trade_slot_ids[r['sn']])] = r
toc = {
 'JSS1_ENGLISH': 'secondary/jss1/NERDC_JSS1_ENGLISH_STUDIES_TOC.csv',
 'JSS1_PHE': 'secondary/jss1/NERDC_JSS1_PHE_TOC.csv',
 'JSS1_CRS': 'secondary/jss1/NERDC_JSS1_CRS_TOC.csv',
 'JSS1_SOCIAL_CITIZENSHIP': 'secondary/jss1/NERDC_JSS1_SOCIAL_AND_CITIZENSHIP_STUDIES_TOC.csv',
 'JSS2_ENGLISH': 'secondary/jss2/NERDC_JSS2_ENGLISH_STUDIES_TOC.csv',
 'JSS2_NIGERIAN_HISTORY': 'secondary/jss2/NERDC_JSS2_NIGERIAN_HISTORY_TOC.csv',
}
subjects = [
 ('ENGLISH','English Studies','REQUIRED','','ENGLISH'),
 ('MATHEMATICS','Mathematics','REQUIRED','',None),
 ('HAUSA','Hausa','ONE_OF','NIGERIAN_LANGUAGE',None),
 ('IGBO','Igbo','ONE_OF','NIGERIAN_LANGUAGE',None),
 ('YORUBA','Yoruba','ONE_OF','NIGERIAN_LANGUAGE',None),
 ('INTERMEDIATE_SCIENCE','Intermediate Science','REQUIRED','',None),
 ('PHE','Physical & Health Education','REQUIRED','','PHE'),
 ('DIGITAL_TECHNOLOGIES','Digital Technologies','REQUIRED','',None),
 ('CRS','CRS','ONE_OF','RELIGION','CRS'),
 ('ISLAMIC_STUDIES','Islamic Studies','ONE_OF','RELIGION',None),
 ('NIGERIAN_HISTORY','Nigerian History','REQUIRED','','NIGERIAN_HISTORY'),
 ('SOCIAL_CITIZENSHIP','Social and Citizenship Studies','REQUIRED','','SOCIAL_CITIZENSHIP'),
 ('CCA','Cultural & Creative Arts','REQUIRED','',None),
 ('BUSINESS_STUDIES','Business Studies','REQUIRED','',None),
 ('TRADE_SOLAR_PV','Solar Photovoltaic Installation and Maintenance','ONE_OF','TRADE',None),
 ('TRADE_FASHION','Fashion Design and Garment Making','ONE_OF','TRADE',None),
 ('TRADE_LIVESTOCK','Livestock Farming','ONE_OF','TRADE',None),
 ('TRADE_BEAUTY','Beauty and Cosmetology','ONE_OF','TRADE',None),
 ('TRADE_HARDWARE_GSM','Computer Hardware and GSM Repairs','ONE_OF','TRADE',None),
 ('TRADE_HORTICULTURE','Horticulture and Crop Production','ONE_OF','TRADE',None),
 ('FRENCH','French','OPTIONAL','',None),
 ('ARABIC','Arabic Language','OPTIONAL','',None),
]
def topic_count(path):
    return sum(1 for _ in csv.DictReader(open(cur / path, newline='')))
reg_cols = ['class','subject_id','subject','requirement','choice_group','source_status','source_id','source_url','edition','bytes','sha256','toc_topic_count','topic_approval','legacy_archive_disposition']
cov_cols = ['class','subject_id','subject','requirement','term','term_allocation_status','source_status','coverage_status','student_route_tested']
reg, cov = [], []
for cls in ('JSS1','JSS2'):
    for sid, name, req, grp, suffix in subjects:
        key = f'{cls}_{suffix}' if suffix else None
        f = fp.get(key) if key else None
        if f:
            row = [cls,sid,name,req,grp,'SHA256_VERIFIED_TOC_ONLY',key,f['source_url'],'September 2025',f['bytes'],f['sha256'],topic_count(toc[key]),'NOT_APPROVED','NOT_REVIEWED']
        elif (cls, sid) in cand:
            c = cand[(cls, sid)]
            row = [cls,sid,name,req,grp,'COVER_IDENTIFIED_FINGERPRINT_RECORDED','',c['source_url'],c['edition_evidence'],c['bytes'],c['sha256'],'0','NOT_APPROVED','NOT_REVIEWED']
        else:
            row = [cls,sid,name,req,grp,'NOT_RETRIEVED','','','','','','0','NOT_APPROVED','NOT_REVIEWED']
        reg.append(row)
        trade_candidate = (cls, sid) in trade_candidates
        for term in ('First Term','Second Term','Third Term'):
            if trade_candidate:
                cov.append([cls,sid,name,req,term,'UNVERIFIED','CANDIDATE_RETRIEVED_UNVERIFIED','BLOCKED_CANDIDATE_REVIEW_AND_EDITION_UNVERIFIED','NO'])
            else:
                cov.append([cls,sid,name,req,term,'UNVERIFIED',row[5],
                    'BLOCKED_TERM_ALLOCATION_NOT_VERIFIED' if f else ('BLOCKED_TOPICS_NOT_EXTRACTED' if row[5].startswith('COVER') else 'BLOCKED_SOURCE_NOT_RETRIEVED'),'NO'])
for fname, cols, rows in (('JSS1_JSS2_SUBJECT_REGISTER.csv',reg_cols,reg),('JSS1_JSS2_COVERAGE_REPORT.csv',cov_cols,cov)):
    with open(out / fname, 'w', newline='') as h:
        w = csv.writer(h, lineterminator='\n'); w.writerow(cols); w.writerows(rows)
print(len(reg),'register rows;',len(cov),'coverage rows;',len(trade_candidates),'trade candidates explicitly marked unverified')
