# Lesson 10 — Units of Computer Storage

**Class:** JSS 2 · **Term:** First Term · **Source week:** 10  
**Status:** Authored equivalent lesson — draft for subject-lead review  
**Original source:** `E- note Jss 2.pptx`, slides 85–94.

## Learning outcomes (authored)

Learners should be able to:
1. define a bit, nibble and byte;
2. distinguish decimal storage units from binary storage units;
3. convert simple quantities between bytes, kilobytes and kibibytes;
4. explain the difference between RAM and long-term storage.

## Key ideas

Digital information is represented using bits.

- **Bit:** one binary digit, either 0 or 1.
- **Nibble:** four bits.
- **Byte:** eight bits.

Storage capacity may be expressed using decimal or binary prefixes. The source uses both conventions without distinguishing them; this lesson makes the distinction explicit:

| Decimal unit | Number of bytes | Binary unit | Number of bytes |
|---|---:|---|---:|
| 1 kilobyte (kB) | 1,000 | 1 kibibyte (KiB) | 1,024 |
| 1 megabyte (MB) | 1,000,000 | 1 mebibyte (MiB) | 1,048,576 |
| 1 gigabyte (GB) | 1,000,000,000 | 1 gibibyte (GiB) | 1,073,741,824 |

The terms kB/MB/GB use powers of 1,000. The terms KiB/MiB/GiB use powers of 1,024. This explains why the source's “1,000 bytes = 1 kilobyte” and “1,024 bytes = 1 kilobyte” statements cannot both use the same precise definition. NIST and the IEC distinguish these decimal and binary prefixes.

A **word** is a processor's natural unit of data handled at one time. Its size depends on the processor architecture; it is not always two bytes. A double word is commonly twice the size of a word, but learners should check the architecture being discussed.

RAM is working memory used while programs run. Storage devices such as SSDs, hard drives and flash drives retain files when power is off.

## Teaching and learning sequence

1. Count the bits in a short binary pattern and group them into nibbles and bytes.
2. Explain decimal prefixes (powers of 1,000) and binary prefixes (powers of 1,024).
3. Use the table to compare 1 kB with 1 KiB and 1 MB with 1 MiB.
4. Discuss the difference between RAM and an SSD using a school assignment as an example.
5. Learners solve conversion questions and state which convention they used.

## Learner activity

1. How many bits are in 3 bytes?
2. How many bytes are in 2 KiB?
3. How many bytes are in 2 kB?
4. Explain why a storage device advertised in GB may show a different numerical capacity when viewed by software using binary units.

**Answers:** 24 bits; 2,048 bytes; 2,000 bytes; decimal and binary units use different multipliers.

## Assessment

1. Define bit, nibble and byte.
2. How many bits make one byte?
3. State the difference between kB and KiB.
4. Calculate the number of bytes in 3 KiB.
5. Explain why the word size is not a universal fixed value.

**Marking guide:** 1 byte = 8 bits; 1 kB = 1,000 bytes; 1 KiB = 1,024 bytes; 3 KiB = 3,072 bytes. Word size depends on the processor architecture.

## Source-fidelity and review notes

Slides 85–94 cover storage, RAM/ROM, bits, nibbles, bytes, kilobytes and word/double-word/quad-word. The source gives both 1,000 and 1,024 bytes for a kilobyte and assumes a 16-bit word. These are corrected/qualified here using NIST and IEC terminology. See the package README for the official references.