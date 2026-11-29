#!/usr/bin/env python3
"""Read-only: verify committed SS1 archive against SOURCE_ASSIGNMENTS.csv and sourceRegistry.json.
Run from repo root: python3 docs/ss1/audit/REBUILD_20261129/check_archive_registry.py
Writes archive_member_check.csv beside this script. Does not modify any source file."""
import zipfile, hashlib, csv, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
A = 'docs/ss1/sources/SSS1-original.zip'
EXPECTED = '024487129a86c3a89e55293b3ad71b0dfe8b8969ea55bbc64dbfdc17565c9a3e'
arch = hashlib.sha256(open(A, 'rb').read()).hexdigest()
z = zipfile.ZipFile(A)
mem = {i.filename: i for i in z.infolist() if not i.is_dir()}
man = list(csv.DictReader(open('docs/ss1/IMPLEMENTATION_20261026/SOURCE_ASSIGNMENTS.csv', encoding='utf-8')))
reg = json.load(open('backend/src/db/ss1/sourceRegistry.json'))
mk = {r['source_id']: r for r in man}
out = []; bad = 0
for r in reg:
    n = r['archive_member']; ok = n in mem
    h = hashlib.sha256(z.read(n)).hexdigest() if ok else ''
    size = mem[n].file_size if ok else ''
    m = mk.get(r['source_id'])
    row = dict(source_id=r['source_id'], archive_member=n, subject=r['assigned_subject_slug'], term=r['term_from_folder'],
               in_archive=ok, registry_sha256=r['sha256'], actual_sha256=h, sha_match=(h == r['sha256']),
               registry_bytes=r['bytes'], actual_bytes=size, bytes_match=str(size) == str(r['bytes']),
               in_manifest_csv=bool(m), manifest_equals_registry=(m == r) if m else False,
               mapping_status=r['mapping_status'])
    if not (row['in_archive'] and row['sha_match'] and row['bytes_match'] and row['manifest_equals_registry']): bad += 1
    out.append(row)
with open(os.path.join(HERE, 'archive_member_check.csv'), 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
regm = {r['archive_member'] for r in reg}
print('archive_sha256', arch, 'MATCH' if arch == EXPECTED else 'MISMATCH')
print('zip_testzip', z.testzip(), '| file_members', len(mem), '| registry_rows', len(reg), '| manifest_rows', len(man))
print('row_problems', bad, '| unassigned_archive_members', len([n for n in mem if n not in regm]))
