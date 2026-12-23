# SS1 Economics — October 2025 NERDC performance-objective crosswalk

**NERDC source:** `NERDC-ECONOMICS-SS1-curriculum.pdf`  
**PDF SHA-256:** `23d484a7a845bf1185b97fd060ab9501009104a70a06c7020c5df7800fcf7164`  
**Source pages:** PDF 12–26; printed topic footers 1–15.  
**Existing package inspected:** `backend/src/db/ss1/subjects/economics.json` on master `17fcd2d31fc15fe74624a4b0eafaf7692446dce1`.

## 1. Scope and evidence standard

This register transcribes the performance objectives for all 15 NERDC topics and records candidate legacy alignments. The 15 topics contain **63 performance-objective statements**. The objective text is transcribed from the narrow performance-objective column; line wrapping is normalized, and obvious line-break artifacts are not treated as separate objectives. The rendered page images for all 15 topic pages have now been inspected for layout and locator discrepancies. The numbered performance-objective entries were independently counted from the PDF text layer by page, with the page images used to resolve numbering extraction artifacts; all 15 page-level counts match the crosswalk and total 63. This verifies topic-page count structure, not yet every transcribed word or equivalence to legacy lesson text, package coverage, assessments and lesson bodies; those comparisons remain separate work.

A candidate legacy alignment is not proof of equivalence. A lesson title, scheme-of-work heading or lexical match cannot by itself establish that the revised objective is taught and assessed.

**Current package snapshot on master**
- Package status: `PENDING`.
- Two authored lessons: `SUP-SS1-ECONOMICS-T1-W01-WHY-STUDY` and `SUP-SS1-ECONOMICS-T1-W04-OPPORTUNITY-COST-APPLICATIONS`.
- 53 coverage rows: 12 `IMPLEMENTED_EQUIVALENT`, 17 `PARTIAL`, 22 `UNRESOLVED`, 2 `MARKER`.
- 28 open items, 20 delivery-blocking.
- The Week One “Why we study Economics” lesson upgrades only its own narrow coverage row; the other Week One teaching/assessment/reading entries remain partial or unresolved. The Week Two source also remains not deliverable.
- The Week Four opportunity-cost lesson is a focused supplement; it does not prove coverage of the full revised NERDC topic sequence.
- All three term-source alias approvals remain pending. Package verification remains deferred.

## Source-page visual and objective-count check — 2026-12-22

All 15 rendered topic pages (physical PDF pages 12–26; printed footers 1–15) were inspected. The source PDF text layer has numbering extraction artifacts on some pages; the rendered pages were used to confirm the numbered performance-objective entries. The source and crosswalk counts match for every topic.

| Topic | Printed footer / PDF page | Source objectives | Crosswalk objectives |
|---:|---:|---:|---:|
| 1 | 1 / 12 | 5 | 5 |
| 2 | 2 / 13 | 2 | 2 |
| 3 | 3 / 14 | 4 | 4 |
| 4 | 4 / 15 | 4 | 4 |
| 5 | 5 / 16 | 3 | 3 |
| 6 | 6 / 17 | 5 | 5 |
| 7 | 7 / 18 | 4 | 4 |
| 8 | 8 / 19 | 4 | 4 |
| 9 | 9 / 20 | 3 | 3 |
| 10 | 10 / 21 | 4 | 4 |
| 11 | 11 / 22 | 5 | 5 |
| 12 | 12 / 23 | 5 | 5 |
| 13 | 13 / 24 | 5 | 5 |
| 14 | 14 / 25 | 6 | 6 |
| 15 | 15 / 26 | 4 | 4 |
| **Total** | **15 pages** | **63** | **63** |

This check confirms page-level objective counts and source-page locators. It does not replace a word-for-word transcription check or the separate objective-to-legacy-lesson, package-coverage and assessment evidence review.

## Legacy source archive and scheme/body verification — 2026-12-22

The original 61-member legacy archive was inspected. Its SHA-256 is `024487129a86c3a89e55293b3ad71b0dfe8b8969ea55bbc64dbfdc17565c9a3e`. The three Economics source members below were extracted and independently hashed; each hash matches the corresponding `sources[]` record in the current `economics.json` package on `master`.

| Term | Exact archive member | Package source ID | SHA-256 match |
|---|---|---|---|
| First | `SSS 1/1st Term SS1_/1ST TERM S1 ECONOMICS (1) (1).doc` | `SS1-SRC-2ab0c50bcab6` | `8ad05c78b18edee3d6a011391d6ae057af457ab27f68a1ff05381d9c32e962bc` |
| Second | `SSS 1/2nd Term SS1_/ECONOMICS.docx` | `SS1-SRC-03d0cac39679` | `7f353ce448daaeb3de68f9f40fc1deb0694e9a0c998d8ad5759eb0b87927020e` |
| Third | `SSS 1/3rd Term SS1_/3RD TERM S1 ECONOMICS.doc` | `SS1-SRC-6a6ff668d5a9` | `9e257c8b25ec5e7ae0ce8c6f9fa325f82ee3d5d327c587450811b877c5ea185d` |

**Scheme/body findings:**

- **First Term:** the scheme covers Economics meaning/scope, Economics as a science, basic concepts, opportunity cost, basic economic problems, economic tools/data, theory of production, land and labour as factors. Corresponding week sections are present in the extracted source body.
- **Second Term:** the scheme covers capital/entrepreneurship, division of labour and specialization, scale of production, firm/industry, business organizations, joint-stock companies, co-operative societies, public enterprises, population, census, population theories and the labour market. The source body contains both co-operative-society and public-enterprise material. The scheme labels both co-operative society and public enterprises as Week 7; preserve this duplicate week number rather than silently renumbering it.
- **Third Term:** the scheme covers distributive trade and middlemen, money, financial institutions, demand, supply, equilibrium price, the Nigerian economy, agriculture and mining. The extracted source body contains corresponding sections.

The three source-alias approval references remain `PENDING-OWNER`. Hash confirmation and scheme/body inspection do not constitute owner approval, teacher approval or revised-curriculum equivalence.

## 2. NERDC topic-by-topic objectives

### 1. Concepts of Economics
- **Locator:** PDF 12; printed footer 1.
- **Theme / outcome:** Basic Principles of Economics; appreciate the knowledge of economics acquired through critical thinking in making rational decisions.
- **Focal competency:** Using basic economic concepts to influence decision-making.
- **Performance objectives:**
  1. Define economics.
  2. Differentiate between microeconomics and macroeconomics.
  3. Explain the basic concepts of Economics.
  4. State the importance of Economics.
  5. Explain why Economics is a science.
- **Legacy candidate:** First Term Week One “Meaning and Scope of Economics” (definitions, scope, branches and importance); Week Two “Economics as a Science, Arts or Social Subject”; Week Three “Basic Concepts of Economics”.
- **Disposition:** **Strong legacy-source overlap across Weeks One–Three; partial package implementation.** The legacy body contains material for all five objectives, but the package currently has only the Week One “Why we study Economics” lesson (objective 4) and a separate Week Four opportunity-cost lesson. Definitions/attributions, the science/social-science classification, Week Three basic-concept gaps and assessments remain unresolved. Do not claim Topic 1 is deliverable from the single Week One lesson.

#### First Term Weeks One–Three objective-to-source/package evidence map

| Revised NERDC objective | Legacy source evidence | Current package evidence | Disposition |
|---|---|---|---|
| Define economics. | Week One prints definitions attributed to Adam Smith, John Stuart Mill, Alfred Marshal, H. J. Daven Port, Edvins Canon, A.I. Pigou and Professor Lionel C. Robins. These printed spellings/attributions are retained as source wording and have not been independently verified. | No dedicated definition lesson is in `lessons[]`; the existing Week One supplement is “Why we study Economics”. | Source content exists, but the seven quotations, names, dates and “most acceptable” claim remain under `ECONOMICS-T1-W01-DEFINITION-ATTRIBUTIONS`; not approved as verified facts. |
| Differentiate between microeconomics and macroeconomics. | Week One “Branches of Economics” defines microeconomics and macroeconomics and gives examples. | No dedicated branches lesson is in `lessons[]`. | Source content exists; package lesson missing. |
| Explain the basic concepts of Economics. | Week Three “Basic Concepts” covers wants, scarcity, choice, scale of preference and opportunity cost. | The package has a separate Week Four opportunity-cost application lesson, but no complete Week Three basic-concepts lesson. | Partial package coverage; Week Three money-cost, economic-goods sequencing and other open items remain. |
| State the importance of Economics. | Week One “Why do we study Economics?” lists seven reasons. | `SUP-SS1-ECONOMICS-T1-W01-WHY-STUDY` is the one existing lesson and maps to this bounded section only. | Covered by that supplement only; Week One as a whole remains blocked by other open items. |
| Explain why Economics is a science. | Week Two discusses scientific method and concludes that Economics is a social science, while also using “science subject” language and offering an “art” option. | No Week Two science lesson is in `lessons[]`. | Source content exists but the classification wording requires teacher decision; no package lesson/approved answer yet. |

**Assessment and package boundary:** Week One contains unanswered general-evaluation questions, duplicate questions, unverified definition attributions and a reading-rights issue. Week Two contains an unresolved “art” classification, contradictory science/social-science wording, unanswered terms and no answer key. Week Three contains an unprovided money-cost definition and economic-goods questions that precede their teaching in Week Eight. These blockers remain in the package open items; the source's presence does not make the lessons or assessments deliverable.

### 2. Basic Economic Problems
- **Locator:** PDF 13; printed footer 2.
- **Theme / outcome:** Basic Principles of Economics; appreciate the knowledge of economics acquired through critical thinking in making rational decisions.
- **Focal competency:** Identifying economic problems and suggesting solutions.
- **Performance objectives:**
  1. Identify the basic economic problems.
  2. Analyze the basic economic problems.
- **Legacy candidate:** First Term Week Three “Basic Concepts of Economics” (wants, scarcity, choice and opportunity cost); Week Four opportunity-cost applications; Week Five “Basic Economic Problems of the Society”.
- **Disposition:** **Strong legacy-source overlap; partial package implementation.** Week Five explicitly teaches the basic economic problems and effective resource use. The package currently has a Week Four opportunity-cost supplement but no authored Week Five basic-economic-problems lesson or aligned assessment key.

#### First Term Weeks Three–Five objective-to-source/package evidence map

| Revised NERDC objective | Legacy source evidence | Current package evidence | Disposition |
|---|---|---|---|
| Identify the basic economic problems. | Week Five explicitly lists what to produce, how to produce, for whom to produce and how to achieve effective use of resources. | No dedicated Week Five lesson is in `lessons[]`. | Direct source coverage; package lesson missing. |
| Analyze the basic economic problems. | Week Five explains resource scarcity, production choices, labour-intensive/capital-intensive methods, distribution under capitalist/socialist/mixed systems and efficient resource allocation. Weeks Three–Four provide supporting scarcity, choice and opportunity-cost concepts. | The existing Week Four supplement addresses opportunity-cost applications for individuals, firms and government only. | Strong source candidate; package implementation and assessment remain incomplete. |

**Assessment evidence:** Week Five includes evaluation questions on the basic economic problems and the “what to produce” decision in a mixed economy; a second evaluation asks learners to explain the four problems, including effective resource use. The source also includes weekend and general-evaluation questions. No answer key or mark allocation is supplied in the source. The existing Week Four supplement must not be treated as a completed Week Five lesson.

### 3. Economic Systems
- **Locator:** PDF 14; printed footer 3.
- **Theme / outcome:** Basic Principles of Economics; appreciate the knowledge of economics acquired through critical thinking in making rational decisions.
- **Focal competency:** Differentiating the economic systems.
- **Performance objectives:**
  1. Define economic system.
  2. Identify different types of economic systems and their features.
  3. Evaluate the advantages and disadvantages of the different economic systems.
  4. Analyze the features of each economic system and give an example of countries that have practised or are practising each economic system.
- **Legacy candidate:** First Term Week Five “Basic Economic Problems of the Society” (capitalist, socialist and mixed-economy decisions); Third Term Week Ten “Price Determination in a Free Market Economy”.
- **Disposition:** **Partial contextual overlap.** The source uses selected economic-system labels and explains some decision/distribution mechanisms, but does not provide a complete definition, classification, comparative evaluation or country-example treatment.

#### First Term Week Five / Third Term Week Ten objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Define economic system. | The source refers to capitalist, socialist and mixed economies but does not provide a standalone definition of an economic system. | Partial context only. |
| Identify different types of economic systems and their features. | Week Five describes who decides what to produce in capitalist, socialist and mixed systems, and who controls resources/how goods are distributed. Third Term Week Ten describes price determination in a free-market economy. | Partial: selected features only; no full taxonomy or traditional/command comparison. |
| Evaluate the advantages and disadvantages of the different economic systems. | The source describes some decision and distribution mechanisms but does not systematically compare advantages and disadvantages of each system. | Missing / partial context only. |
| Analyze the features of each economic system and give examples of countries that have practised or are practising each system. | Nigeria is described as a mixed economy in Week Five; no systematic country examples or comparative country analysis for the other systems is supplied. | Partial only; country examples and evidence are missing. |

**Assessment evidence:** Week Five asks learners to explain the “what to produce” problem in a mixed economy and the basic economic problems generally. It does not ask for a comparative evaluation of economic systems or country examples. The current Economics package has no dedicated Economic Systems lesson.

### 4. Basic Economic Tools
- **Locator:** PDF 15; printed footer 4.
- **Theme / outcome:** Basic Principles of Economics; appreciate the knowledge of economics acquired through critical thinking in making rational decisions.
- **Focal competency:** Collecting and organizing data; using economic tools to interpret and analyse data for decision-making.
- **Performance objectives:**
  1. Explain data-collection methods.
  2. Describe data using frequency distributions, graphs and tables.
  3. Demonstrate changing raw data into infographics.
  4. Compute the measures of central tendency.
- **Legacy candidate:** First Term Week Six “Tools of Economic Analysis” and Week Seven “Data Collection and Presentation”.
- **Disposition:** **Strong legacy-source overlap; no current package lesson.** The source teaches tables, graphs, bar/pie charts, frequency distributions and mean/median/mode. Data-collection methods and infographic creation are not clearly taught.

#### First Term Weeks Six–Seven objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain data-collection methods. | Week Seven begins with raw-data tabulation and frequency tables but does not explain methods such as observation, interview, questionnaire, sampling or primary/secondary data collection. | Missing / partial only. |
| Describe data using frequency distributions, graphs and tables. | Week Six teaches tables, graphs, bar charts (simple/component/multiple) and pie charts; Week Seven teaches frequency tables for ungrouped data. | Direct content overlap. |
| Demonstrate changing raw data into infographics. | The source teaches tabulation and graphical/chart presentation, but no infographic design or learner-created infographic task. | Partial presentation context; infographic objective missing. |
| Compute the measures of central tendency. | Week Seven defines and calculates mean, median and mode with worked examples and exercises. | Direct content overlap; numerical examples and marking keys still require checking. |

**Assessment evidence:** Week Six has evaluation questions on tables/graphs and weekend/theory tasks involving charts; Week Seven includes worked mean/median/mode examples, evaluation questions, practice calculations and weekend assignments. The source does not provide a marking key. The current Economics package has no dedicated Basic Economic Tools lesson; the Week Four opportunity-cost supplement is unrelated to statistical tools.

### 5. Money
- **Locator:** PDF 16; printed footer 5.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Identifying the features, forms and functions of money.
- **Performance objectives:**
  1. Explain the meaning and evolution of money.
  2. State the classification of money.
  3. Discuss the characteristics and functions of money.
- **Legacy candidate:** Third Term Week Three “Money” (barter, definition/origin, qualities, functions and kinds/types of money).
- **Disposition:** **Strong legacy-source overlap; no current package lesson.** The source covers all three revised objective areas, but its classifications and examples require fact-checking before approval.

#### Third Term Week Three objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Current package evidence | Disposition |
|---|---|---|---|
| Explain the meaning and evolution of money. | The source defines money as a generally acceptable medium of exchange, traces its origin to the problems of barter, and describes commodity money, precious metals, goldsmith receipts, paper money and recent forms. | No Money lesson is in `lessons[]`. | Direct source content; package lesson missing. |
| State the classification of money. | The source lists commodity money, metal coin, bank deposits, representative money, paper money, legal tender, token money, fiat money, fiduciary notes and plastic money. | No Money lesson is in `lessons[]`. | Direct source content; the classification and examples need technical review before teaching. |
| Discuss the characteristics and functions of money. | The source lists qualities (acceptability, homogeneity, recognizability, divisibility, portability, scarcity, durability, stability, storability and controllable supply) and functions (medium of exchange, unit of account, measure of value, store of value and standard for deferred payment). | No Money lesson is in `lessons[]`. | Direct source content; package lesson missing. |

**Assessment evidence:** the source includes evaluation questions on barter, origin, characteristics, functions and types of money; weekend multiple-choice items; and theory questions on barter and money functions. No answer key or mark allocation is supplied. The source's classification of bank deposits, representative money, legal tender, fiat/fiduciary and plastic money should be reviewed for accuracy and overlap before an authored lesson adopts it.

### 6. Savings
- **Locator:** PDF 17; printed footer 6.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Analyzing the necessity of savings to make informed decisions.
- **Performance objectives:**
  1. Explain the meaning of savings.
  2. Discuss the different types of savings.
  3. State and explain the components of savings.
  4. Discuss the determinants of savings.
  5. Explain the importance of savings.
- **Legacy candidate:** Second Term “Underdevelopment and Economic Development” includes low savings/government savings as macroeconomic factors; Third Term “Money” explains store of value.
- **Disposition:** **No substantive savings lesson identified.** The source mentions savings in macroeconomic context but does not teach the five revised savings objectives.

#### Legacy-source evidence check

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain the meaning of savings. | The source mentions low savings and government savings in discussions of underdevelopment/economic development, but gives no standalone definition of savings. | Missing / context only. |
| Discuss the different types of savings. | No classification of household, personal, business, public or other savings is taught. | Missing. |
| State and explain the components of savings. | No components or structured savings framework is presented. | Missing. |
| Discuss the determinants of savings. | Low savings is named as a macroeconomic condition, but no determinants of household/personal savings are explained. | Missing / context only. |
| Explain the importance of savings. | The source links low savings to underdevelopment and mentions government savings as a source of capital; the Money lesson explains store of value. It does not systematically teach the importance of savings to an individual or household. | Partial context only. |

**Assessment evidence:** the legacy source assesses underdevelopment and economic-development factors and the functions of money; it contains no savings-specific assessment, savings plan or learner task. The current Economics package has no dedicated Savings lesson. Do not treat a macroeconomic mention of low savings as coverage of the five objectives.

### 7. Business Organization
- **Locator:** PDF 18; printed footer 7.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Identifying business ideas to carry out business activities in real life.
- **Performance objectives:**
  1. Explain the meaning of business organization.
  2. Outline the different forms of business organization.
  3. State the merits and demerits of each form of business organization.
  4. Outline the steps involved in registering business organizations in Nigeria.
- **Legacy candidate:** Second Term Weeks Four–Seven “Firm and Industry”, “Business Organization”, “Joint Stock Companies”, “Co-operative Society” and “Public Enterprises”; Third Term sole proprietorship and partnership.
- **Disposition:** **Strong legacy-source overlap for forms and merits/demerits; registration objective missing.** The source body covers several business forms but does not teach current Nigerian registration steps.

#### Second Term / Third Term objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain the meaning of business organization. | Second Term Week Five introduces business organization and forms; Third Term defines sole proprietorship and partnership. | Direct content overlap. |
| Outline the different forms of business organization. | The source covers sole proprietorship, partnership, joint-stock companies, co-operative societies and public enterprises. | Direct content overlap for the forms listed. |
| State the merits and demerits of each form of business organization. | The source gives advantages/disadvantages of sole proprietorship and partnership and discusses merits/demerits of joint-stock, co-operative and public-enterprise forms. | Strong content overlap; verify completeness across every form before assessment approval. |
| Outline the steps involved in registering business organizations in Nigeria. | The source mentions that limited partnerships are formed/registered under a Limited Partnership Act, but does not provide a current step-by-step Nigerian business-name/company registration process or identify the relevant current agency procedure. | Missing; requires current official Nigerian legal/agency sources and subject-lead approval. |

**Assessment evidence:** the source includes questions on forms, characteristics, merits/demerits, ownership and partner rights. It does not assess the current registration process. The current Economics package has no dedicated Business Organization lesson; the presence of several legacy business-form topics does not establish registration coverage.

### 8. Population I
- **Locator:** PDF 19; printed footer 8.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Identifying factors affecting population growth and distribution.
- **Performance objectives:**
  1. Define population and population growth.
  2. Explain the classifications of population.
  3. State the merits and demerits of population growth.
  4. Identify the factors affecting population growth and distribution.
- **Legacy candidate:** Second Term Week Eight “Population” and Week Ten “Theories of Population” / population distribution.
- **Disposition:** **Strong legacy-source overlap; no current package lesson.** The source covers definition, growth, classifications, merits/demerits and factors, but several examples/data are dated or require sensitive/factual review.

#### Second Term Weeks Eight and Ten objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Define population and population growth. | Week Eight defines population and explains population growth using birth rate, death rate and net migration. | Direct content overlap. |
| Explain the classifications of population. | Week Ten explains age, sex, occupational and geographical distribution; Week Eight discusses increasing, ageing and declining populations. | Direct content overlap. |
| State the merits and demerits of population growth. | Week Eight describes consequences of rapid growth and advantages/disadvantages of declining population; Week Ten explains under-, optimum- and over-population. | Direct content overlap, subject to current data/fact review. |
| Identify the factors affecting population growth and distribution. | Week Eight covers birth rate, death rate and migration and lists determinants; Week Ten covers age/sex/occupational/geographical distribution and related factors. | Direct content overlap; the source's examples and generalizations require careful review. |

**Assessment and source-quality evidence:** the source includes population-growth calculations using historical 1980/1996 data, questions on migration and population implications, and exercises on age/sex/occupational/geographical distribution. The data and age bands are dated and should not be presented as current. A religious-belief example in the birth-rate section is generalized and requires review; do not reproduce it as a universal claim. No marking key is supplied, and the current Economics package has no Population I lesson.

### 9. Population II
- **Locator:** PDF 20; printed footer 9.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Identifying factors affecting population growth and distribution.
- **Performance objectives:**
  1. Explain the meaning of population census.
  2. Discuss the reasons for conducting population census.
  3. Identify the challenges of conducting population census.
- **Legacy candidate:** Second Term Week Nine “Population Census”; Week Ten distribution/theory material provides related demographic context.
- **Disposition:** **Strong legacy-source overlap; no current package lesson.** The source defines census, explains its types, purposes and challenges, but the package has no authored lesson or marking key.

#### Second Term Week Nine objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain the meaning of population census. | Week Nine defines a population census as a head-count of people and describes de facto and de jure methods. | Direct content overlap. |
| Discuss the reasons for conducting population census. | Week Nine explains population-size measurement, forecasting future needs, resource distribution and economic planning. | Direct content overlap. |
| Identify the challenges of conducting population census. | Week Nine lists cost, shortage of trained personnel, illiteracy, customary/religious barriers, inadequate transport and communication. | Direct content overlap; the examples require current, non-stereotyping review. |

**Assessment evidence:** the source includes review questions on the meaning, importance and problems of census and links census to population distribution. The current Economics package has no Population II lesson and no answer key. The source's historical examples and generalized statements about religious/customary barriers must be checked before reuse.

### 10. Structure of the Nigerian Economy
- **Locator:** PDF 21; printed footer 10.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Analyzing the challenges of the different economic sectors and proposing possible solutions.
- **Performance objectives:**
  1. Explain the structure of the Nigerian economy.
  2. Describe the sectors of the Nigerian economy.
  3. Identify the contributions of the Nigerian economic sectors.
  4. Discuss the challenges facing each economic sector and suggest possible solutions.
- **Legacy candidate:** Third Term Week Eight “The Nature of the Nigerian Economy” (structure, industries, sector contributions and six geo-political zones); related underdevelopment/development material in Second Term.
- **Disposition:** **Strong legacy-source overlap; no current package lesson.** The source explicitly defines the structure, identifies sectors and describes contributions, but sector-by-sector challenges/solutions and current Nigerian data require substantial review.

#### Third Term Week Eight objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain the structure of the Nigerian economy. | Week Eight defines economic structure and outlines production, general commerce, services, financial institutions, government and miscellaneous activities. | Direct content overlap. |
| Describe the sectors of the Nigerian economy. | The source describes primary, secondary and tertiary sectors and gives industry types (processing, manufacturing, craft, mining and services). | Direct content overlap. |
| Identify the contributions of the Nigerian economic sectors. | The source explains primary-sector raw materials/food/employment/income, secondary-sector processing/value addition/employment and tertiary-sector distribution/services/employment. | Direct content overlap. |
| Discuss the challenges facing each economic sector and suggest possible solutions. | The source describes structural imbalance, oil dependence, underdeveloped industry, import dependence, unemployment/inflation and the 1986 Structural Adjustment Programme. It does not systematically identify current challenges and practical solutions for each sector. | Partial. |

**Additional source material:** the same week describes economic activities in Nigeria's six geo-political zones. This may support enrichment but is not a substitute for the four revised objectives.

**Assessment and source-quality evidence:** Week Eight includes evaluation questions on the structure, industrialization, sector contributions and geo-political zones; weekend/theory questions ask about Nigeria's economic structure and sector activities. No answer key is supplied. Claims about pre-oil dependence, the 1970/1981/1986 timeline, the 1986 SAP and the origin/status of the six geo-political zones are historical source claims, not verified current facts; check them against reliable sources before teaching. The current Economics package has no dedicated Structure of the Nigerian Economy lesson.

### 11. Agriculture
- **Locator:** PDF 22; printed footer 11.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Analyzing the contributions of the agricultural sector to national development.
- **Performance objectives:**
  1. Define agriculture.
  2. Identify the components of agriculture.
  3. Explain the methods of agricultural practices.
  4. State the importance of agriculture.
  5. Discuss the contributions and challenges confronting agriculture in Nigeria.
- **Legacy candidate:** Third Term Week Nine “Agriculture”; Third Term Week Eight also discusses agriculture as part of the primary sector and regional economic activity.
- **Disposition:** **Strong legacy-source overlap; no current Economics package lesson.** The Economics source directly covers agriculture's meaning, components, systems, importance, problems and solutions. Nigeria-specific contribution/challenge claims and dated statistics require review.

#### Third Term Weeks Eight–Nine objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Define agriculture. | Week Nine defines agriculture as production of crops, animals, fish and forest resources for human consumption/benefit. | Direct content overlap. |
| Identify the components of agriculture. | Week Nine lists livestock, fishing, crop production and forestry and explains each. | Direct content overlap. |
| Explain the methods of agricultural practices. | Week Nine describes plantation, peasant/subsistence, cooperative and mechanized farming. | Direct content overlap. |
| State the importance of agriculture. | Week Nine lists raw materials, food, employment, markets for industrial products, income and labour for industries; Week Eight describes primary-sector contributions. | Direct content overlap. |
| Discuss the contributions and challenges confronting agriculture in Nigeria. | Week Nine lists agricultural problems (illiteracy/ignorance, lack of facilities/credit/storage, crude implements, poverty, transport, land tenure, pests/diseases and natural disasters) and proposed solutions; Week Eight links primary production to food, raw materials, employment and government income. | Strong content overlap, but the source often frames the discussion as West Africa rather than Nigeria specifically; update the geographical scope and evidence before approval. |

**Assessment and source-quality evidence:** Week Nine includes evaluation questions on the definition/components, mechanized farming, problems and solutions; weekend multiple-choice items and theory questions on agriculture and its importance. No answer key is supplied. The source's “65–70%” employment figure and statements about mechanization in West Africa are historical claims, not current statistics; verify them before reuse. The current Economics package has no authored Agriculture lesson. The Agricultural Science package remains a separate discipline and is not the evidence source for this Economics mapping.

### 12. Theory of Production
- **Locator:** PDF 23; printed footer 12.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Analyzing the efficiency of the factors of production within real-life economic contexts.
- **Performance objectives:**
  1. Define production and explain the types of production.
  2. Identify the factors of production and their characteristics.
  3. Explain the difference between division of labour and specialization.
  4. Identify the merits and demerits of division of labour.
  5. Differentiate between small- and large-scale production.
- **Legacy candidate:** First Term Weeks Eight–Ten “Production”, “Land as a Factor of Production” and “Labour as a Factor of Production”; Second Term Weeks One–Three “Capital”, “Division of Labour and Specialization”, and “Scale of Production”.
- **Disposition:** **Strong legacy-source overlap across terms; no current package lesson.** The source covers production/types, factors/rewards, division of labour/specialization and scale. Some factor characteristics and current examples need review.

#### First Term Weeks Eight–Ten / Second Term Weeks One–Three objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Define production and explain the types of production. | First Term Week Eight defines production as creation of goods/services and utility, distinguishes direct/indirect production, and classifies primary, secondary and tertiary production. | Direct content overlap. |
| Identify the factors of production and their characteristics. | Week Eight identifies land, labour, capital and entrepreneurship and their rewards; Weeks Nine–Ten explain land/labour characteristics; Second Term Week One covers capital/entrepreneurship context. | Strong content overlap; check that characteristics for all four factors are taught consistently. |
| Explain the difference between division of labour and specialization. | Second Term Week Two defines division of labour and specialization and explains their relationship. | Direct content overlap. |
| Identify the merits and demerits of division of labour. | Second Term Week Two lists advantages and disadvantages of division of labour/specialization. | Direct content overlap. |
| Differentiate between small- and large-scale production. | Second Term Week Three explains scale of production and economies/diseconomies of scale, with small/large-scale distinctions. | Direct content overlap; verify examples and numerical/terminology accuracy. |

**Assessment evidence:** First Term Week Eight includes evaluation questions on production, factors and rewards, plus weekend/theory questions; Weeks Nine–Ten assess factor characteristics and rewards. Second Term Week Two assesses division of labour/specialization and merits/demerits; Week Three assesses scale/economies of scale. No marking keys are supplied. The current Economics package has no Theory of Production lesson; the two existing lessons cover Week One importance and Week Four opportunity-cost applications only.

### 13. Theory of Demand and Supply
- **Locator:** PDF 24; printed footer 13.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Using the dynamics of the forces of demand and supply to analyze real-life market situations.
- **Performance objectives:**
  1. Define demand and supply.
  2. Construct and interpret demand and supply schedules.
  3. Draw and label demand and supply curves, showing the relationship between price and quantity.
  4. State the laws of demand and supply with the aid of diagrams and explain factors that affect demand and supply.
  5. Using a given set of data, determine the equilibrium price and quantity of a given product.
- **Legacy candidate:** Third Term Weeks Five–Seven “Concept of Demand”, “Concept of Supply” and “Equilibrium Price/Price Determination”.
- **Disposition:** **Strong legacy-source overlap; no current package lesson.** The source includes definitions, laws, schedules, curves, factors, abnormal cases and equilibrium calculations. Worked examples and assessment keys need numerical review.

#### Third Term Weeks Five–Seven objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Define demand and supply. | Week Five defines demand/effective demand; Week Six defines supply/effective supply and distinguishes supply from total stock. | Direct content overlap. |
| Construct and interpret demand and supply schedules. | Weeks Five–Six include individual and market schedules/tables and exercises. | Direct content overlap. |
| Draw and label demand and supply curves, showing the relationship between price and quantity. | Weeks Five–Six explain demand/supply curves, axis placement, slopes and diagrams based on schedules. | Direct content overlap; verify the numerical tables/plots before reuse. |
| State the laws of demand and supply with diagrams and explain factors that affect them. | Weeks Five–Six state the laws, provide curves, list factors affecting demand/supply and discuss exceptional/abnormal cases. | Direct content overlap. |
| Determine equilibrium price and quantity from a given data set. | Week Seven covers equilibrium price, hypothetical schedules/graphs and calculations using demand and supply equations where (Q_d=Q_s). | Direct content overlap; worked calculations require independent checking. |

**Assessment evidence:** Weeks Five–Seven include evaluation questions, weekend assignments and theory tasks on definitions, schedules, curves, laws, factors and equilibrium calculations. No answer key or mark allocation is supplied. The current Economics package has no dedicated Theory of Demand and Supply lesson; the two existing lessons cover Week One importance and Week Four opportunity-cost applications only.

### 14. Distributive Trade
- **Locator:** PDF 25; printed footer 14.
- **Theme / outcome:** Business Organization; apply the knowledge acquired to carry out business in real-life situations.
- **Focal competency:** Analyzing the dynamics and effectiveness of the distribution channel of goods and services in real life.
- **Performance objectives:**
  1. Explain the meaning of trade and its types.
  2. Discuss the importance (merits and demerits) of domestic and foreign trade to the economy.
  3. Explain the differences between domestic and foreign trade.
  4. Discuss the distribution channels in trade.
  5. Demonstrate how buying and selling (trade activities) are conducted.
  6. Draw and discuss the distribution channels in trade.
- **Legacy candidate:** Third Term Week One “Distributive Trade” and Week Two “Middlemen”.
- **Disposition:** **Strong source overlap for distribution channels and intermediaries; partial for the broader trade objectives.** The source explains the distribution chain, wholesaler/retailer functions and middlemen, but does not fully teach domestic/foreign trade differences or practical buying/selling.

#### Third Term Weeks One–Two objective-to-legacy evidence map

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain the meaning of trade and its types. | Week One defines distributive trade as the chain through which finished goods move from producers to consumers. It does not provide a full classification of trade into domestic and foreign forms. | Partial. |
| Discuss the importance (merits and demerits) of domestic and foreign trade to the economy. | Week One explains functions of wholesalers/retailers and the distribution process; Week Two discusses the survival/elimination/bypassing of middlemen and distribution problems. It does not compare domestic and foreign trade merits/demerits. | Partial context only. |
| Explain the differences between domestic and foreign trade. | No structured domestic/foreign trade comparison appears in these weeks. | Missing. |
| Discuss the distribution channels in trade. | Week One shows producer–wholesaler–retailer–consumer and explains middlemen, transport, advertising and warehousing; Week Two discusses bypassing middlemen and distribution channels. | Direct content overlap. |
| Demonstrate how buying and selling (trade activities) are conducted. | The source describes the chain and intermediary functions but contains no learner role-play, supervised buying/selling transaction or transaction record. | Missing practical. |
| Draw and discuss the distribution channels in trade. | Week One presents a channel diagram and identifies common routes; the weekend assignment asks learners to identify the normal channel. | Partial-to-direct knowledge overlap; no clear learner-drawn channel assessment is supplied. |

**Assessment evidence:** Week One includes evaluation questions on distributive trade, the process of distribution and wholesaler/retailer roles, plus weekend and theory questions. Week Two assesses middlemen, elimination/bypassing and distribution problems. No answer key or practical buying/selling performance record is supplied. The current Economics package has no dedicated Distributive Trade lesson.

### 15. Introduction to the Use of Information and Communication Technology (ICT)
- **Locator:** PDF 26; printed footer 15.
- **Theme / outcome:** Introduction to the use of ICT; use ICT facilities to collect and organize various economic data obtained from real-life situations.
- **Focal competency:** Utilizing ICT to enhance learning.
- **Performance objectives:**
  1. Explain the meaning of ICT.
  2. Identify the role of ICT in economic activities.
  3. Discuss the merits and demerits of ICT in economic activities.
  4. Interpret the behaviour of a given set of data.
- **Legacy candidate:** First Term Weeks Six–Seven “Tools of Economic Analysis” and “Data Collection and Presentation” provide manual statistical/data-interpretation context only.
- **Disposition:** **No substantive ICT coverage; partial data-interpretation context.** The legacy Economics sources do not teach ICT, digital data collection or digital analysis.

#### Legacy-source evidence check

| Revised NERDC objective | Legacy source evidence | Disposition |
|---|---|---|
| Explain the meaning of ICT. | No definition of information and communication technology appears. | Missing. |
| Identify the role of ICT in economic activities. | No role of ICT in production, trade, finance, services or economic decision-making is taught. | Missing. |
| Discuss the merits and demerits of ICT in economic activities. | No benefits, risks or limitations of ICT in economic activity are discussed. | Missing. |
| Interpret the behaviour of a given set of data. | First Term Weeks Six–Seven teach manual tables, graphs, charts, frequency distributions and measures of central tendency. | Partial context: data interpretation is present, but no ICT use is involved. |

**Source-use caution:** the word “computer” appears only as an example of a durable consumer good, not as instruction in ICT. No spreadsheet, database, software, online source or digital data-collection tool is taught or assessed. The current Economics package has no ICT lesson.

## 3. Consolidated objective-to-legacy mapping status — 2026-12-22

| NERDC topic | Verified legacy candidate(s) | Current disposition |
|---|---|---|
| 1 Concepts of Economics | T1 W1–3 definitions/branches, science and basic concepts | Strong source overlap; only importance and opportunity-cost portions are implemented in the two current lessons; fact/assessment gates remain |
| 2 Basic Economic Problems | T1 W3–5 scarcity, choice, opportunity cost and basic economic problems | Strong source overlap; Week Five lesson/assessment not in package |
| 3 Economic Systems | T1 W5 capitalist/socialist/mixed decisions; T3 W10 free-market price | Partial context; no complete system comparison/country examples |
| 4 Basic Economic Tools | T1 W6–7 statistical tools/data presentation | Strong source overlap; no current package lesson; data-collection methods/infographics missing |
| 5 Money | T3 W3 Money | Strong source overlap; no current package lesson; classification requires review |
| 6 Savings | T2 underdevelopment references; T3 money/store-of-value context | No substantive savings lesson |
| 7 Business Organization | T2 W4–7 business forms; T3 sole proprietorship/partnership | Strong source overlap; current Nigerian registration steps missing |
| 8 Population I | T2 W8 population; W10 distribution/theories | Strong source overlap; no current package lesson; dated data/examples need review |
| 9 Population II | T2 W9 census; W10 demographic distribution | Strong source overlap; no current package lesson; examples need review |
| 10 Structure of Nigerian Economy | T3 W8 nature/structure and sector contributions | Strong source overlap; current sector challenges/solutions and data need review |
| 11 Agriculture | T3 W9 agriculture | Strong source overlap; Nigeria-specific scope and statistics need review |
| 12 Theory of Production | T1 W8–10 production/factors; T2 W1–3 capital/division of labour/scale | Strong source overlap; no current package lesson |
| 13 Theory of Demand and Supply | T3 W5–7 demand/supply/equilibrium | Strong source overlap; numerical examples need checking |
| 14 Distributive Trade | T3 W1–2 distributive trade/middlemen | Strong distribution-channel overlap; domestic/foreign trade and practical buying/selling gaps |
| 15 Introduction to ICT | T1 W6–7 manual statistical/data presentation | No substantive ICT coverage; partial data-interpretation context only |

The current package still has only two authored lessons. This crosswalk now maps all 15 revised topics to the available legacy source and assessment evidence, but the mapping does not establish that all 63 objectives are deliverable, approved or fully assessed.

## 4. Source/package discrepancies and blockers retained

1. **Week One definitions and attributions:** the legacy source prints seven economist definitions/attributions, names with spelling variants and dated claims. These remain unverified in `ECONOMICS-T1-W01-DEFINITION-ATTRIBUTIONS`. Do not silently correct names, dates or quotations.
2. **Week One unanswered questions:** several assessment questions require classical/neoclassical schools or producer goods not taught in the same week. Preserve the question and the teaching gap; do not invent answers.
3. **Economic-activity enumeration:** the legacy source gives a four-item list in one section while assessment prompts assume a three-item list. Teacher decision remains required.
4. **Assessment keys:** original source assessment blocks have no answer key or marking scheme. Authored keys must be clearly labelled and approved.
5. **Reading rights:** textbook reading assignments do not establish permission to reproduce or summarise cited pages. Keep pointers only until the edition and rights are confirmed.
6. **Week Two classification wording:** the source calls Economics a social science and also says it is a science subject; it contrasts deductive/inductive methods and contains other unresolved wording. Preserve both statements and record the approved teaching explanation.
7. **Money cost and nominal/real cost:** Week Three/Four assessment questions invoke terms not explained in the source. The current blocker requires sourced definitions before teaching or marking.
8. **Week Four scope:** the printed topic line refers to the individual while the contents/body cover individuals, firms and government. The existing authored opportunity-cost lesson addresses all three, but source wording and scope must remain visible.
9. **Term-source aliases:** First-, Second- and Third-Term headings have pending owner alias approvals. Do not fabricate approval references.
10. **Verification:** package verification remains deferred; no importer or plan run is claimed.

## 5. Required next steps

- Visually verify all 15 topic-page objective columns and the associated content, competency, activity, resource and evaluation columns.
- For each of the 63 NERDC objectives, record the exact legacy source member/term/week/line locator, package coverage ID, lesson objective/body locator, assessment locator and disposition: verified / partial / missing / conflicting / unresolved.
- Complete the objective-by-objective mapping from the now hash-verified First-, Second- and Third-Term source bodies to exact NERDC objectives, package coverage IDs, lesson sections and assessment evidence; distinguish scheme headings from taught content and assessment.
- Resolve the 20 delivery-blocking open items, the source-alias approvals and assessment/reading/definition issues through the established queue.
- Keep package status PENDING and student delivery disabled until the source-fidelity, assessment, rights, approval and verification gates pass.

**Current decision:** this crosswalk is an audit aid only. It does not approve or create lessons, establish term/week placement, clear package blockers, alter package JSON, import database rows or authorize student delivery.
