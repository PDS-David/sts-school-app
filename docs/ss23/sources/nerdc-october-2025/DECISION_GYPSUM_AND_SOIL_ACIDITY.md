# SS2 Agricultural Science — gypsum and soil-acidity correction record

**Issue:** The existing T1 W2 school lesson lists gypsum among “liming materials” for correcting acidic soil.

**Status:** technical correction established; subject-lead approval and student-facing package correction remain required. No lesson package or answer key has been changed.

## 1. Evidence from the current school lesson and NERDC

The current master package, `backend/src/db/ss23/subjects/agricultural-science.json`, T1 W2 “Soil pH and the soil profile”, states that liming materials may correct acidity and includes gypsum in the list. The supplied NERDC curriculum page 15 (PDF page 15, printed topic page 2) requires students to explain how soil pH affects crop productivity, but it does not name gypsum or prescribe a liming-material list.

## 2. Technical finding

**Gypsum (calcium sulfate, CaSO₄·2H₂O) is not a general liming material and is not a substitute for agricultural lime when the purpose is to neutralize ordinary soil acidity or raise soil pH.** Calcium alone does not neutralize acidity; the carbonate or other basic anion in agricultural lime is responsible for neutralizing acidity. Gypsum supplies calcium and sulfur but, in ordinary use, has little or no direct effect on soil pH.

Agricultural lime is commonly calcium carbonate (calcitic lime) or calcium-magnesium carbonate (dolomitic lime). A suitable liming material and rate should be based on a soil test and local agronomic advice.

Gypsum does have legitimate, distinct uses, including:
- supplying calcium and sulfur where a soil or crop requires them;
- reclaiming some sodic (high-exchangeable-sodium) soils, where calcium from gypsum can replace sodium on exchange sites and the displaced sodium can then be leached if drainage and suitable low-sodium water are available;
- selected subsoil or other specialist calcium-management situations.

These uses do not make gypsum a general pH-raising material. Gypsum use should be based on diagnosis; indiscriminate application is not recommended. Some very strongly acidic, aluminium-dominated soils may respond to gypsum in specific subsoil contexts, but that is not equivalent to liming the soil surface or neutralizing acidity and requires specialist interpretation.

## 3. Required correction to the school lesson

1. Remove gypsum from the unqualified list of liming materials used to neutralize acidic soil.
2. Teach agricultural lime (calcitic or dolomitic limestone) as the standard liming material for raising the pH of acidic soils, with application rate guided by soil-test results.
3. Add a clearly separated note: gypsum is calcium sulfate, a source of calcium and sulfur; it is used for diagnosed conditions such as sodic-soil reclamation and does not generally raise soil pH.
4. Do not give application rates or recommend gypsum/lime to a learner's household or farm without soil-test interpretation and local technical advice.
5. Review all related practice questions, answer keys, diagrams and source notes. Any question that currently treats gypsum as ordinary lime must be corrected after subject-lead approval.

## 4. Supporting references

- North Carolina Department of Agriculture & Consumer Services, Agronomic Services, *Soil Testing FAQs*: explains why gypsum cannot replace lime and notes potential adverse effects in strongly acid soils. https://www.ncagr.gov/divisions/agronomic-services/soil-testing/instructions-commercial-growers/agronomic-services-soil-testing-faqs
- Oregon State University Extension Service, *Applying Lime to Raise Soil pH for Crop Production*: explains that calcium alone does not increase pH and that gypsum lacks the basic anion needed to neutralize soil acidity. https://extension.oregonstate.edu/sites/extd8/files/documents/em9057.pdf
- USDA/University extension technical sources distinguish gypsum's use in sodic-soil reclamation from lime's acidity-neutralizing role; see University of Utah State Extension, *Managing Soil pH for Crop Production in Calcareous-Alkaline Soil*. https://extension.usu.edu/crops/research/managing-soil-ph-for-crop-production
- Mississippi State University Extension Service, *Calcium and Magnesium in Mississippi Crop Production*: explains gypsum's calcium/sulfur supply and sodium-displacement use in salt-affected soils. https://www.extension.msstate.edu/publications/calcium-and-magnesium-mississippi-crop-production

## 5. Disposition and approval gate

The technical correction is clear: do not teach gypsum as a general liming material for raising soil pH. Subject-lead confirmation and a coordinated lesson/assessment correction remain required. No package JSON, source registry, database, deployment or student-delivery state has changed. Agricultural Science remains PENDING; units remain DRAFT; verification remains DEFERRED; student delivery remains disabled.
