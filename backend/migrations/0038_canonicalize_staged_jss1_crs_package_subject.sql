-- The JSS1 CRS source bundle is titled "CRS" while the canonical
-- secondary subject catalogue uses "CRS/IRS". Reconcile only a staged row;
-- never rename an already-active package or alter canonical topic rows.
UPDATE nerdc_curriculum_packages
   SET subject_name='CRS/IRS', updated_at=now()
 WHERE source_id='JSS1_CRS'
   AND subject_name='CRS'
   AND status='STAGED';
