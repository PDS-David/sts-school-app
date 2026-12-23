# JSS 2 Digital Technologies — Data Representation

**Theme:** Basics of Computing  
**Learning outcome:** Explain how computers represent text, images, sound and files.  
**Focal competence:** Representing different forms of data and estimating file sizes.  
**Source locator:** NERDC Digital Technologies JSS 2, printed page 2; owner-uploaded PDF page 15.

## Learning objectives

By the end of the lesson, learners should be able to:

1. explain the meaning of data representation;
2. discuss its importance;
3. describe how images, sound, text and files are stored in a computer;
4. create a pixel-art image and explain colour depth;
5. determine the approximate size of a simple file.

## 1. Meaning of data representation

**Data representation** is the way information is encoded so a computer can store, process and transmit it. Computers use binary digits (bits), represented as 0 and 1.

- 1 bit is one binary digit.
- 8 bits make 1 byte.
- A kilobyte (KB), megabyte (MB) and gigabyte (GB) describe increasingly larger amounts of data. In everyday computing, 1 KB is often treated as 1,024 bytes.

## 2. Representing text

Letters, numbers and symbols are represented by numeric codes. ASCII represents a basic set of characters; Unicode supports characters from many languages and symbol systems. The code allows a computer to store and display text consistently.

## 3. Representing images

A digital image is often made from tiny picture elements called **pixels**. Each pixel stores a colour value.

**Colour depth** is the number of bits used to represent the colour of each pixel. More bits allow more possible colours.

For an uncompressed image:

(	ext{file size in bits}=	ext{width}\times	ext{height}\times	ext{bits per pixel}).

Example: A 10 × 10 image with 8 bits per pixel has (10\times10\times8=800) bits, or 100 bytes, before file headers and other metadata.

## 4. Representing sound

A computer can store sound by taking samples of a sound wave at regular intervals. The sampling rate tells how many samples are taken each second; bit depth tells how precisely each sample is represented. Stereo audio has two channels; mono has one.

A simplified uncompressed audio-size estimate is:

(	ext{bits}=	ext{sample rate}\times	ext{bit depth}\times	ext{channels}\times	ext{duration}).

Example: 8,000 samples/second × 8 bits × 1 channel × 1 second = 64,000 bits, or 8,000 bytes (about 8 KB), before file overhead.

## 5. Files and compression

A file stores data in a format understood by suitable software. Compression reduces file size:
- **Lossless compression** allows the original data to be recovered exactly.
- **Lossy compression** removes some information to make a smaller file, often used for photographs, audio and video.

## Learning activities

1. Convert a small binary number to a decimal number using place values.
2. Create a 10 × 10 pixel-art image on graph paper and use a colour key.
3. Compare images with different pixel dimensions and colour depths.
4. Calculate the approximate size of a small uncompressed image or audio clip.

## Assessment

1. Define data representation.
2. What is a bit? How many bits are in a byte?
3. Explain the meaning of a pixel and colour depth.
4. Calculate the size in bytes of a 10 × 10 image using 8 bits per pixel.
5. State one difference between lossless and lossy compression.
6. Name two factors that affect the size of an uncompressed audio file.

## Model answers

1. Encoding information in a form a computer can store, process and transmit.
2. A bit is a binary digit (0 or 1); 8 bits make a byte.
3. A pixel is a picture element; colour depth is the number of bits used to represent each pixel's colour.
4. (10\times10\times8=800) bits; (800\div8=100) bytes.
5. Lossless compression preserves all original data; lossy compression discards some information.
6. Sampling rate, bit depth, number of channels and duration.

**Marking:** Questions 1–3: 1 mark each; Questions 4–6: 2 marks each. Total: 9 marks.
