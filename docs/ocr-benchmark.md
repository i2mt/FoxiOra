# OCR accuracy benchmark

This benchmark evaluates manually verified **shift cells**, not staff names or photographs. Keep the dataset local and exclude names, dates, image paths, patient data, and workplace identifiers.

Run:

\`\`\`bash
node tools/ocr-benchmark.cjs path/to/verified-cells.json
\`\`\`

Each JSON array item represents one cell:

\`\`\`json
[
  {
    "expected": "D",
    "predicted": "D",
    "confidence": 93,
    "uncertain": false,
    "evidence": [
      {"variant": "primary", "psm": "7", "text": "D", "confidence": 93, "valid": true}
    ]
  }
]
\`\`\`

- \`expected\`: the human-verified canonical shift code.
- \`predicted\`: the app's final canonical code; use an empty string when it abstained.
- \`confidence\`: app-reported confidence from 0 to 100.
- \`uncertain\`: whether the app sent the result to review.
- \`evidence\`: optional per-pass evidence returned by the general OCR reader.

The report includes exact accuracy, accepted-result coverage, selective accuracy, false-certainty rate, confidence bins, expected calibration error, Brier score, a confusion matrix, and per-variant results. A variant's coverage is measured against all cells, so a high accuracy with low coverage is not mistaken for a universally better pass.

Do not tune thresholds from the same cells used for the final report. Split verified examples by **photo**, not by cell, into a development set and a held-out test set; neighboring cells from one photograph are correlated. Preserve custom workplace code definitions and include blanks/off marks only when their ground truth is unambiguous.

No benchmark dataset or personal roster content is committed to this repository.

## Joining real scan exports to verified cells

The review export now includes anonymous `pageIndex`, `rowIndex`, and `cellIndex` coordinates. Scan each staff row from the same source roster and combine the downloaded JSON arrays into one predictions file. The coordinates are 1-based for rows and 0-based for day cells; no names or photos are exported.

Join the predictions to a verified transcription by coordinate:

```bash
node tools/merge-ocr-benchmark.cjs verified-ground-truth.json predictions.json
```

For multiple ground-truth photo groups, include an explicit group label on prediction rows or pass `--group photo-a` when the prediction file belongs to exactly that group. Missing predictions count as abstentions; duplicate coordinates are rejected; predictions outside the verified set are reported separately.

The ground-truth `photoGroup` must identify the same source photo used for the scan. Never assume that two photos are the same merely because their roster layouts look alike.
