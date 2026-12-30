"""Find where the lines of text are on each page of the books, so the marker in Book pages follows them (src/mark-tools.ts).

  python scripts/books/lines.py "<folder with the PDFs>" [out folder] [book ...]

Reads the text layer the PDFs have, but keeps only positions, no text. Needs pymupdf, like pages.py, and the same PDFs. Out (default
plan/books, git-ignored):
  pages/b1l/001.json   book 1's textbook, 002.json its workbook: {"12": [[left, top, width, height, column], ...]} by page, in ten
                       thousandths of the page, from top to bottom within a column
  lines.json           how many of these each book has, for upload.mjs
A page without a text layer has none: the marker draws straight strokes there. Upload: node scripts/books/upload.mjs b1l b2l ..."""
import glob
import json
import os
import sys

import pymupdf

from pages import FILES

# the same pages with a text layer, where the file the pages were made from has none
TEXT = {"b4t": "*4/A Course in Contemporary Chinese-4 (1000w) OCR.pdf"}


def lines(page):
    """the page's lines, in columns from left to right"""
    w, h = page.rect.width, page.rect.height
    found = []
    for b in page.get_text("dict")["blocks"]:
        for ln in b.get("lines", []):
            # only text that reads across, not dots and rules
            spans = [s for s in ln["spans"] if any(c.isalnum() for c in s["text"])]
            if not spans or abs(ln["dir"][1]) > 0.05:
                continue
            # up and down from the baseline by the size of the letters: the box of the fonts in these files is up to six times as high
            x0, y0 = min(s["bbox"][0] for s in spans), min(s["origin"][1] - 0.9 * s["size"] for s in spans)
            x1, y1 = max(s["bbox"][2] for s in spans), max(s["origin"][1] + 0.2 * s["size"] for s in spans)
            if x1 - x0 < w * 0.01 or not 0.004 * h < y1 - y0 < 0.08 * h:
                continue
            found.append([x0, y0, x1, y1])
    # pieces of one printed line: the same height on the page, and close together
    found.sort(key=lambda b: (b[1] + b[3], b[0]))
    out = []
    for b in found:
        for o in out:
            over = min(b[3], o[3]) - max(b[1], o[1])
            gap = max(b[0] - o[2], o[0] - b[2])
            if over > 0.6 * min(b[3] - b[1], o[3] - o[1]) and gap < 0.03 * w:
                o[:] = [min(o[0], b[0]), min(o[1], b[1]), max(o[2], b[2]), max(o[3], b[3])]
                break
        else:
            out.append(list(b))
    # columns: lines that share most of their width belong together, whatever is beside them
    cols = []
    for b in sorted(out, key=lambda b: b[1]):
        for c in cols:
            share = min(b[2], c["x"][1]) - max(b[0], c["x"][0])
            if share > 0.5 * min(b[2] - b[0], c["x"][1] - c["x"][0]):
                c["x"] = [min(c["x"][0], b[0]), max(c["x"][1], b[2])]
                c["l"].append(b)
                break
        else:
            cols.append({"x": [b[0], b[2]], "l": [b]})
    cols.sort(key=lambda c: c["x"][0])
    r = lambda n, of: max(0, min(10000, round(n / of * 10000)))
    return [[r(b[0], w), r(b[1], h), r(b[2] - b[0], w), r(b[3] - b[1], h), i] for i, c in enumerate(cols) for b in c["l"]]


def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join("plan", "books")
    only = sys.argv[3:]
    index = os.path.join(out, "lines.json")
    vols = {}
    if os.path.exists(index):
        with open(index, encoding="utf8") as f:
            vols = json.load(f)["vols"]
    for n in range(1, 7):
        vol = f"b{n}l"
        if only and vol not in only and str(n) not in only:
            continue
        to = os.path.join(out, "pages", vol)
        os.makedirs(to, exist_ok=True)
        said = []
        for i, kind in enumerate("tw", 1):
            hit = glob.glob(os.path.join(src, *(FILES | TEXT)[f"b{n}{kind}"].split("/")))
            if len(hit) != 1:
                raise SystemExit(f"b{n}{kind}: expected one file, found {len(hit)}")
            doc = pymupdf.open(hit[0])
            got = {str(p + 1): ls for p in range(len(doc)) if (ls := lines(doc[p]))}
            with open(os.path.join(to, f"{i:03}.json"), "w", encoding="utf8", newline="\n") as f:
                json.dump(got, f, separators=(",", ":"))
            said.append(f"b{n}{kind}: {sum(map(len, got.values()))} lines on {len(got)} of {len(doc)} pages")
        vols[vol] = {"pages": 2, "sections": []}
        print("; ".join(said))
    with open(index, "w", encoding="utf8", newline="\n") as f:
        json.dump({"v": 1, "vols": vols}, f, separators=(",", ":"))


if __name__ == "__main__":
    main()
