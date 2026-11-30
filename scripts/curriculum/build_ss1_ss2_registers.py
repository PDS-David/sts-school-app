#!/usr/bin/env python3
"""Deterministically builds SS1/SS2 subject-by-term registers, PDF-needs list, coverage report and
review packets from COMMITTED evidence only. No network, no DB, no production access.
Legacy scheme-of-work packages are never treated as revised-curriculum coverage."""
import csv, json, re, os, collections
OUT = 'docs/curriculum/ss1-ss2-revised'
TERMS = ['T1', 'T2', 'T3']
# Revised NERDC subject catalogue as recorded in docs/curriculum/NERDC_SECONDARY_SOURCE_DISCOVERY.md (portal group pages)
GROUPS = {
 'core': ('CORE_COMPULSORY', ['English Language','General Mathematics','Citizenship and Heritage Studies','Digital Technologies','Trades']),
 'science': ('GROUP_OFFERING_UNCONFIRMED', ['Further Mathematics','Biology','Chemistry','Physics','Agriculture Science','Physical Education','Health Education','Food & Nutrition','Geography','Technical Drawing']),
 'humanities': ('GROUP_OFFERING_UNCONFIRMED', ['Nigerian History','Government','CRS','Islamic Studies','Hausa','Igbo','Yoruba','French','Arabic','Visual Arts','Music','Literature-in-English','Home Management','Catering Craft']),
 'business': ('GROUP_OFFERING_UNCONFIRMED', ['Financial Accounting','Commerce','Marketing','Economics']),
}
PORTAL = {('SS1',g): f'https://lmis.nerdcportals.com.ng/s1_{g}' for g in GROUPS}
PORTAL.update({('SS2',g): f'https://lmis.nerdcportals.com.ng/s2_{g}' for g in GROUPS})
slug = lambda s: re.sub(r'[^a-z0-9]+','-',s.lower().replace('&','and')).strip('-')
# fingerprint-verified revised sources (docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv)
SRC = {('SS1','english-language'):('SS1_ENGLISH','ENGLISH_LANGUAGE'),('SS1','biology'):('SS1_BIOLOGY','BIOLOGY'),
       ('SS1','digital-technologies'):('SS1_DIGITAL_TECHNOLOGIES','DIGITAL_TECHNOLOGIES'),('SS2','visual-arts'):('SS2_VISUAL_ARTS','VISUAL_ARTS')}
# legacy subject-register slug -> revised subject slug. LOOKUP AID ONLY; confers no coverage.
LEGACY_MAP = {'agricultural-science':('agriculture-science','NAME_VARIANT_UNCONFIRMED'),'english':('english-language','NAME_VARIANT_UNCONFIRMED'),
 'literature':('literature-in-english','NAME_VARIANT_UNCONFIRMED'),'mathematics':('general-mathematics','NAME_VARIANT_UNCONFIRMED'),
 'bookkeeping':(None,'NO_CONFIRMED_REVISED_EQUIVALENT'),'civic-education':(None,'NO_CONFIRMED_REVISED_EQUIVALENT'),'data-processing':(None,'NO_CONFIRMED_REVISED_EQUIVALENT')}
LEGACY21 = ["agricultural-science","biology","bookkeeping","catering-craft","chemistry","civic-education","commerce","data-processing","economics","english","financial-accounting","food-and-nutrition","french","further-mathematics","geography","government","literature","mathematics","physics","technical-drawing","yoruba"]
for l in LEGACY21: LEGACY_MAP.setdefault(l,(l,'EXACT_NAME_MATCH_UNCONFIRMED'))
REV2LEG = {v[0]:k for k,v in LEGACY_MAP.items() if v[0]}
# SS2 legacy-archive anomalies, from docs/curriculum/SS23_SOURCE_TO_STUDENT_DELIVERY_GAP_AUDIT.md
SS2_NOTES = {('catering-craft','T1'):'LEGACY_NO_ARCHIVE_MEMBER',('catering-craft','T3'):'LEGACY_NO_ARCHIVE_MEMBER',('technical-drawing','T1'):'LEGACY_NO_ARCHIVE_MEMBER',
 ('food-and-nutrition','T1'):'LEGACY_BYTE_IDENTICAL_TO_T2_AND_HEADER_SAYS_T2',('bookkeeping','T1'):'LEGACY_NEAR_IDENTICAL_TO_T2',('bookkeeping','T2'):'LEGACY_NEAR_IDENTICAL_TO_T1',
 ('geography','T2'):'LEGACY_HEADER_SAYS_SS3',('economics','T2'):'LEGACY_VERSION_DIFFERENCE_UNRESOLVED',('further-mathematics','T3'):'LEGACY_VERSION_DIFFERENCE_UNRESOLVED'}
REVIEW = {'biology':'BIOLOGY_SAFETY_REVIEW_PENDING','agriculture-science':'AGRIC_TECHNICAL_VETERINARY_SIGNOFF_PENDING','chemistry':'CHEMISTRY_SAFETY_REVIEW_PENDING'}
fps = {r['source_id']:r for r in csv.DictReader(open('docs/curriculum/NERDC_OFFICIAL_PDF_FINGERPRINTS.csv'))}
def toc(cls, sid, name): return list(csv.DictReader(open(f'docs/curriculum/secondary/{cls.lower()}/NERDC_{cls}_{name}_TOC.csv')))
reg = json.load(open('backend/src/db/ss23/sourceRegistry.json'))
termcode = {'1st Term':'T1','2nd Term':'T2','3rd Term':'T3'}
members = collections.Counter()
for m in reg:
    if m['class_name'].replace(' ','') == 'SS2': members[(m['assigned_subject_slug'], termcode.get(m['term'], m['term']))] += 1
def pkg_state(cls, legacy):
    if not legacy: return 'NONE'
    p = f'backend/src/db/ss1/subjects/{legacy}.json' if cls=='SS1' else f'backend/src/db/ss23/subjects/{legacy}.json'
    return json.load(open(p))['package_status'] if os.path.exists(p) else 'NONE'
rows = {'SS1': [], 'SS2': []}; catalogue = []; needs = []
for cls in ('SS1','SS2'):
    for g,(basis,subs) in GROUPS.items():
        for s in subs:
            sl = slug(s); leg = REV2LEG.get(sl)
            catalogue.append(dict(group=g, subject=s, subject_slug=sl, required_basis=basis, legacy_slug=leg or '', class_=cls))
            sid = SRC.get((cls,sl)); t = toc(cls, *sid) if sid else []
            f = fps[sid[0]] if sid else None
            if not f: needs.append(dict(**{'class':cls,'group':g,'subject':s,'subject_slug':sl,'portal_listing_page':PORTAL[(cls,g)],
                'pdf_url':'UNKNOWN_DISCOVER_FROM_PORTAL','expected_url_pattern':f"https://lmis.nerdcportals.com.ng/sss_{cls[-1]}/necurrdc/<N>.pdf",'covers_terms':'T1;T2;T3 (term allocation unspecified until PDF read)','record_required':'url;edition;bytes;sha256;page count','priority':'CORE' if g=='core' else 'GROUP'}))
            for term in TERMS:
                note = SS2_NOTES.get((leg,term),'') if cls=='SS2' else ''
                rows[cls].append({'class':cls,'group':g,'subject':s,'subject_slug':sl,'term':term,'required_basis':basis,
                  'revised_source_id': sid[0] if sid else '', 'revised_source_state':'FINGERPRINT_VERIFIED' if f else 'NOT_RECOVERED',
                  'revised_sha256': f['sha256'] if f else '', 'edition': t[0]['edition'] if t else '', 'topic_count': len(t) if t else '',
                  'term_allocation_state': (t[0]['term_allocation'] if t else 'NO_SOURCE'),
                  'topics_extracted':'Y' if t else 'N', 'topics_reviewed_approved':'N','lesson_path_verified':'N','assessments_verified':'N','student_access_verified':'N',
                  'legacy_slug': leg or '', 'legacy_mapping_state': LEGACY_MAP[leg][1] if leg else 'NO_LEGACY_COUNTERPART',
                  'legacy_archive_members_this_term': members[(leg,term)] if cls=='SS2' and leg else ('' if cls=='SS2' else 'NOT_REGISTERED'),
                  'legacy_term_note': note, 'legacy_package_state': pkg_state(cls, leg),
                  'review_requirements': REVIEW.get(sl,''),
                  'offering_category': 'COMPULSORY' if g=='core' else 'SCHOOL_SELECTED_OR_OPTIONAL_UNCONFIRMED',
                  'sts_school_offering_state': 'UNCONFIRMED_NOT_OFFERED_UNTIL_CONFIRMED',
                  'student_release_gate': 'BLOCKED_REVISED_GATE_NOT_MET', 'legacy_status_bypasses_gate': 'NO'})
# legacy subjects with no revised counterpart: recorded so nothing is silently dropped
unmapped = [l for l in LEGACY21 if not LEGACY_MAP[l][0]]
os.makedirs(f'{OUT}/registers', exist_ok=True)
def wcsv(p, rs):
    with open(p,'w',newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=list(rs[0].keys())); w.writeheader(); w.writerows(rs)
for c in rows: wcsv(f'{OUT}/registers/{c}_SUBJECT_TERM_REGISTER.csv', rows[c])
wcsv(f'{OUT}/registers/LEGACY_CROSSWALK.csv', [dict(legacy_slug=l, revised_slug=LEGACY_MAP[l][0] or '', mapping_state=LEGACY_MAP[l][1],
     note='Lookup aid only. Legacy scheme-of-work content is NOT revised-curriculum coverage.') for l in LEGACY21])
wcsv(f'{OUT}/PDFS_STILL_NEEDED.csv', needs)
# ---------- coverage report ----------
def summ(c):
    rs = rows[c]; subs = {r['subject_slug'] for r in rs}
    ver = {r['subject_slug'] for r in rs if r['revised_source_state']=='FINGERPRINT_VERIFIED'}
    return len(subs), len(ver), len(rs), sum(1 for r in rs if r['revised_source_state']=='FINGERPRINT_VERIFIED')
L = ['# SS1/SS2 revised NERDC coverage report (2026-11-30)','',
 'Generated by `scripts/curriculum/build_ss1_ss2_registers.py` from committed evidence only. Registers: `registers/SS1_SUBJECT_TERM_REGISTER.csv`, `registers/SS2_SUBJECT_TERM_REGISTER.csv`.','',
 '**Verified** = official revised PDF fingerprint committed (`NERDC_OFFICIAL_PDF_FINGERPRINTS.csv`) with TOC rows. **Unverified candidates** = legacy scheme-of-work archives, legacy packages and candidate topic rows; they are listed for traceability but are never counted as revised coverage.','']
for c in ('SS1','SS2'):
    ns,nv,nr,nvr = summ(c)
    L += [f'## {c}', f'- Revised catalogue subjects: {ns}; with fingerprint-verified revised source: {nv}; subject-term rows verified-source: {nvr} of {nr} (term allocation is `NOT_SPECIFIED` in every verified source, so terms are not yet resolved).',
          '- Reviewed/approved: 0. Lesson path verified: 0. Assessments verified: 0. Student access verified: 0.','',
          '| Subject | Group | Revised source | Topics | Legacy counterpart / package | Review requirement |','|---|---|---|---|---|---|']
    seen=set()
    for r in rows[c]:
        if r['subject_slug'] in seen: continue
        seen.add(r['subject_slug'])
        L.append(f"| {r['subject']} | {r['group']} | {r['revised_source_state']} | {r['topic_count'] or '-'} | {r['legacy_slug'] or '-'} / {r['legacy_package_state']} | {r['review_requirements'] or '-'} |")
    L.append('')
L += ['## Legacy subjects with no confirmed revised counterpart','', ', '.join(unmapped)+' - owner decision needed on whether these are in scope; they must not be relabelled to revised subjects without confirmation.','',
 '## SS2 legacy-archive anomalies (not revised sources)','']
L += [f'- {k[0]} {k[1]}: {v}' for k,v in sorted(SS2_NOTES.items())]
L += ['','## SS2 packages','','Agricultural Science, Biology, Chemistry, Civic Education, Government, Mathematics and Physics remain `PENDING` and must stay so. They are legacy-derived and not independently verified against the revised curriculum.','',
 '## Release gate (owner decision, 2026-11-30)','','SS1 and SS2 student delivery requires: revised source verified, topics reviewed and approved, lesson-generation route validated. A legacy `package_status` (including `IMPLEMENTED`) never satisfies this gate. Existing records are preserved, not deleted or overwritten. Every register row carries `student_release_gate=BLOCKED_REVISED_GATE_NOT_MET`.','',
 'Several SS1 legacy packages report `package_status: IMPLEMENTED` (see `legacy_package_state`). They derive from legacy scheme-of-work sources, not the revised curriculum. Before this PR the SS1 delivery code had no revised-source check: a probe showed 364 legacy lessons across seven subjects (biology 48, bookkeeping 32, catering-craft 38, english 152, french 40, literature 27, mathematics 27) were deliverable to students once the existing route gates passed. This PR adds a fail-closed gate (`backend/src/db/ss1/revisedCurriculumGate.ts` plus an empty `revisedCurriculumGate.json`); with it the same probe returns 0. SS2 is already closed because all seven packages are PENDING. Re-opening any subject needs a reviewed data change with complete evidence.','',
 '## Offering categories','','Core subjects are `COMPULSORY` per the revised catalogue. All others are `SCHOOL_SELECTED_OR_OPTIONAL_UNCONFIRMED`. No subject is recorded as offered at any STS school (`sts_school_offering_state=UNCONFIRMED_NOT_OFFERED_UNTIL_CONFIRMED`); the split between school-selected and optional needs the owner.','',
 '## Candidate audits','','SS1: the 463 candidate rows are audited in `audits/SS1_CANDIDATE_AUDIT_SUMMARY.md` (only Biology is assessable; 370 rows have no verified revised source). SS2: the 523 legacy candidates and 58 files are not yet audited.','']
open(f'{OUT}/COVERAGE_STATUS.md','w').write('\n'.join(L)+'\n')
# ---------- review packets ----------
def packets():
    kwb = r'safety|hazard|dissect|specimen|culture|bunsen|flame|acid|alcohol|ethanol|iodine|reagent|chemical|blood|bacteri|pathogen|toxic|poison|sterili|glove|waste|burn|first aid|microscope|glass'
    kwa = r'veterinar|pesticide|herbicid|insecticid|drug|vaccin|dose|dosage|withdrawal|castrat|dehorn|slaughter|zoono|agrochemical|tractor|machinery|fertili[sz]er|disease|parasite|antibiotic|hormone|sharp|poison|toxic|protective'
    def sec(title, path, kw):
        d = json.load(open(path)); out = [f'### {title}', f'`{path}` - package_status: **{d["package_status"]}**', '']
        oi = [i for i in d['open_items'] if re.search(kw, json.dumps(i), re.I) and i.get('kind') in ('FACT','VERIFICATION','PERMISSION','CONTENT','OWNER_ACTION','VISUAL')]
        out.append(f'Open items matching safety/technical keywords: {len(oi)} of {len(d["open_items"])}. (Keyword match is a triage aid, not a complete safety audit; reviewers must also read the full package.)'); out.append('')
        out += ['| Item id | Kind | Blocks delivery |','|---|---|---|'] + [f"| {i['id']} | {i.get('kind')} | {i.get('blocks_delivery','n/a')} |" for i in oi]
        ls = d.get('lessons') or d.get('units') or []
        hit = [u for u in ls if re.search(kw, json.dumps({k:u.get(k) for k in ('title','objectives')}), re.I)]
        out += ['', f'Lessons/units whose title or objectives match: {len(hit)} of {len(ls)}.', ''] + [f"- `{u['id']}` - {u.get('title')}" for u in hit] + ['']
        return out
    sign = ['## Sign-off (to be completed by a qualified human reviewer; do not pre-fill)','','- Reviewer name:','- Qualification / registration:','- Date:','- Decision (APPROVED / APPROVED WITH CHANGES / REJECTED):','- Conditions:','','Until this block is completed by the reviewer, status stays **PENDING**.','']
    gen = ['## Reviewer prompts','','These are questions for the reviewer, not curriculum content:','']
    b = ['# Biology safety review packet (SS1 and SS2)','','Status: **PENDING - unsigned.** Prepared from committed repository data only. No safety facts have been added by the preparer.','',
         '## Revised SS1 Biology topics in scope (official PDF, fingerprint verified)','','Source: `https://lmis.nerdcportals.com.ng/sss_1/necurrdc/6.pdf`, October 2025, SHA-256 `'+fps['SS1_BIOLOGY']['sha256']+'`.','',
         '| Topic | Official page | Learning outcome |','|---|---|---|']
    safe_topics = {'Laboratory Safety Rules','Safety Procedures in the Laboratory','Laboratory Equipment','Basic Agricultural Practices','Organic Manure Production','Pollution','Micro-organisms Around Us','Common diseases and mode of transmission'}
    for r in toc('SS1','SS1_BIOLOGY','BIOLOGY'):
        if r['topic'] in safe_topics: b.append(f"| {r['topic']} | {r['official_page']} | {r['learning_outcome']} |")
    b += ['','Revised SS2 Biology source: **not recovered**. SS2 review of revised content cannot start until it is.','','## Existing repository material to review','']
    b += sec('SS1 Biology package (legacy-derived)','backend/src/db/ss1/subjects/biology.json',kwb) + sec('SS2 Biology package (legacy-derived, PENDING)','backend/src/db/ss23/subjects/biology.json',kwb)
    b += ['Existing fact-review notes under `docs/ss1/work/microtasks/biology/` (BIO-FACT-*) should be read with the package.','']
    b += gen + ['- Does each laboratory-safety statement match the revised outcomes and current school-laboratory practice?','- Are any practical, specimen, microbe-culture or chemical-reagent instructions unsafe for students without supervision?','- Are disease and transmission statements accurate and age-appropriate?','- Are any items missing that the revised outcomes require?',''] + sign
    a = ['# Agricultural Science technical and veterinary sign-off packet (SS1 and SS2)','','Status: **PENDING - unsigned.** Prepared from committed repository data only. No technical or veterinary facts have been added by the preparer.','',
         '## Revised source status','','Revised SS1/SS2 Agriculture Science PDFs: **not recovered** (see `PDFS_STILL_NEEDED.csv`). Learning outcomes cannot be checked against the revised curriculum yet; this packet covers the existing legacy-derived packages only.','','## Existing repository material to review','']
    a += sec('SS1 Agricultural Science package (legacy-derived)','backend/src/db/ss1/subjects/agricultural-science.json',kwa) + sec('SS2 Agricultural Science package (legacy-derived, PENDING)','backend/src/db/ss23/subjects/agricultural-science.json',kwa)
    a += ['Existing fact-review notes under `docs/ss1/work/microtasks/agricultural-science/` (AG-*) should be read with the package.','']
    a += gen + ['- Are crop, soil, machinery and power-source statements technically correct?','- Are livestock health, disease, drug, hormone, dosage or treatment statements correct and safe? (veterinary reviewer)','- Are agrochemical (pesticide/herbicide/fertiliser) handling statements safe?','- Do figures and timings match accepted Nigerian practice?',''] + sign
    open(f'{OUT}/review-packets/BIOLOGY_SAFETY_REVIEW_PACKET.md','w').write('\n'.join(b)+'\n')
    open(f'{OUT}/review-packets/AGRIC_TECHNICAL_VETERINARY_SIGNOFF_PACKET.md','w').write('\n'.join(a)+'\n')
packets()
print({c: summ(c) for c in rows}, len(needs), unmapped)
