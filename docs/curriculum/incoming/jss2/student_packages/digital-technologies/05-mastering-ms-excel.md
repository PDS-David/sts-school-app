# JSS 2 Digital Technologies — Mastering MS Excel

**Theme:** Basic Computer Operations  
**Learning outcome:** Use spreadsheet functions and tools to format, calculate and summarise data.  
**Focal competence:** Applying formulas, functions, formatting and PivotTables.  
**Source locator:** NERDC Digital Technologies JSS 2, printed pages 5–6; owner-uploaded PDF pages 18–19.

## Learning objectives

By the end of the lesson, learners should be able to:

1. discuss the meaning and interface of MS Excel;
2. identify toolbar/ribbon icons and their uses;
3. format data;
4. create formulas;
5. identify and fix formula errors;
6. create a simple PivotTable;
7. perform basic mathematical operations in Excel.

## 1. Spreadsheet interface

A workbook contains worksheets. Each worksheet is a grid of cells arranged in columns and rows. A cell reference such as C4 identifies a cell. The Ribbon contains tabs and commands; the formula bar displays the selected cell's content.

## 2. Formatting data

Formatting changes how data appears without necessarily changing its value. Examples include number formats, date formats, currency, decimal places, font, alignment, borders and cell shading. Use formatting consistently so a table is easy to read.

## 3. Formulas and functions

A formula begins with an equals sign (=). It can use cell references, numbers and operators.

Examples:
- **=B2+C2** adds two cells.
- **=B2*C2** multiplies two cells.
- **=SUM(B2:B6)** adds a range.
- **=AVERAGE(B2:B6)** calculates the mean.
- **=MIN(B2:B6)** finds the smallest value.
- **=MAX(B2:B6)** finds the largest value.
- **=COUNT(B2:B6)** counts cells containing numbers.

The order of operations matters. Use brackets when a calculation needs a particular order.

## 4. Common formula errors

- **#DIV/0!**: a formula divides by zero or an empty cell.
- **#VALUE!**: a formula uses an unsuitable value type.
- **#REF!**: a formula refers to a cell or range that no longer exists.
- **#NAME?**: Excel does not recognise a function or name, often because of a spelling error.

Check cell references, spelling, brackets and data types before changing a formula.

## 5. Simple PivotTable

A PivotTable summarises a larger table by grouping and counting or adding values.

1. Ensure the dataset has one clear heading per column and no blank header cells.
2. Select the dataset.
3. Choose Insert → PivotTable.
4. Choose where to place the PivotTable.
5. Drag a category field to Rows and a number field to Values.
6. Check whether the Values field should be Sum, Count or another summary.
7. Add a clear title and interpret the result.

## Learning activities

1. Enter a fictional table of items, quantities and prices.
2. Format the headings and apply suitable number formats.
3. Use SUM, AVERAGE, MIN and MAX on the data.
4. Create one formula using multiplication and one using addition.
5. Correct a deliberately misspelled function and explain the error.
6. Create a simple PivotTable summarising quantities by item category.

## Assessment

1. What is a cell reference?
2. State two formatting options in Excel.
3. Write a formula to add values in cells B2 and C2.
4. Which function calculates the average of B2 to B6?
5. Explain two common formula errors.
6. State the steps for creating a simple PivotTable.

## Model answers

1. The column letter and row number identifying a cell, such as C4.
2. Currency, date, decimal places, font, alignment, borders or shading.
3. =B2+C2.
4. =AVERAGE(B2:B6).
5. #DIV/0! means division by zero/blank; #VALUE! means unsuitable value type; #REF! means invalid reference; #NAME? means unrecognised name/function.
6. Prepare a headed dataset, select it, Insert PivotTable, choose location, place fields in Rows/Values, choose summary and interpret.

**Marking:** Questions 1–5: 1 mark each; Question 6: 3 marks. Total: 8 marks.
