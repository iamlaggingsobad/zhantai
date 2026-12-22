"""Turn the textbook and workbook PDFs into page images for the app's Book pages (plan/BOOKS.md, step 0).

  python scripts/books/pages.py "<folder with the PDFs>" [out folder] [book ...]

Needs pymupdf and pillow (in a venv). Out (default plan/books, git-ignored: book pages never enter the public repo):
  pages/b1t/051.webp   book 1, textbook, PDF page 51 (w: workbook), 1400 px wide
  books.json           each volume's sections (lessons, contents, word index) with their first and last page
Pages already made are kept; delete a folder to make it again. Upload: node scripts/books/upload.mjs"""
import glob
import json
import os
import re
import sys
from concurrent.futures import ProcessPoolExecutor

import pymupdf
from PIL import Image

WIDTH = 1400
QUALITY = 70
# file names under the PDF folder, per volume
FILES = {
    "b1t": "*1/A Course in Contemporary Chinese-1 *.pdf",
    "b1w": "*1/Workbook 1.pdf",
    "b2t": "*2/A Course in Contemporary Chinese-2 *.pdf",
    "b2w": "*2/Workbook-2.pdf",
    "b3t": "*3/A Course in Contemporary Chinese-3 *.pdf",
    "b3w": "*3/Workbook 3.pdf",
    "b4t": "*4/A Course in Contemporary Chinese-4 (1000w).pdf",
    "b4w": "*4/*作業本*.pdf",
    "b5t": "*5/A Course in Contemporary Chinese-5 *.pdf",
    "b5w": "*5/*作業本*.pdf",
    "b6t": "*6/A Course in Contemporary Chinese-6 *.pdf",
    "b6w": "*6/Workbook 6.pdf",
}
# sections that are not lessons, by their bookmark: (Chinese, English)
EXTRA = [
    (r"目次|目錄|contents", "目次", "Contents"),
    (r"texts in english", "課文英譯", "Texts in English"),
    (r"C-E", "生詞索引", "Words, Chinese to English"),
    (r"E-C", "生詞索引", "Words, English to Chinese"),
    (r"聽力文本", "聽力文本", "Listening scripts"),
]


def sections(vol, doc):
    """the bookmarks as [{n?, zh?, en?, from, to}], pages counted from 1"""
    toc = [(t.strip(), p) for _, t, p in doc.get_toc()]
    out = []
    for i, (t, p) in enumerate(toc):
        to = toc[i + 1][1] - 1 if i + 1 < len(toc) else len(doc)
        m = re.match(r"(?:Lesson )?(\d+)", t)
        if m:
            out.append({"n": int(m[1]), "from": p, "to": to})
            continue
        x = next((e for e in EXTRA if re.search(e[0], t, re.I)), None)
        if not x:
            raise SystemExit(f"{vol}: unknown bookmark {t!r}")
        out.append({"zh": x[1], "en": x[2], "from": p, "to": to})
    ns = [s["n"] for s in out if "n" in s]
    if ns != list(range(1, len(ns) + 1)):
        raise SystemExit(f"{vol}: lessons out of order: {ns}")
    return out


def make(job):
    """the pages of one slice of a volume"""
    path, out, pages = job
    doc = pymupdf.open(path)
    for i in pages:
        to = os.path.join(out, f"{i + 1:03}.webp")
        if os.path.exists(to):
            continue
        k = WIDTH / doc[i].rect.width
        px = doc[i].get_pixmap(matrix=pymupdf.Matrix(k, k), alpha=False)
        # written under another name first: a stopped run leaves no half page behind
        Image.frombytes("RGB", (px.width, px.height), px.samples).save(to + ".tmp", "WEBP", quality=QUALITY, method=4)
        os.replace(to + ".tmp", to)
    return len(pages)


def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join("plan", "books")
    only = sys.argv[3:]
    jobs = []
    vols = {}
    for vol, pat in FILES.items():
        hit = glob.glob(os.path.join(src, *pat.split("/")))
        if len(hit) != 1:
            raise SystemExit(f"{vol}: expected one file for {pat}, found {len(hit)}")
        doc = pymupdf.open(hit[0])
        vols[vol] = {"pages": len(doc), "sections": sections(vol, doc)}
        if only and vol not in only:
            continue
        to = os.path.join(out, "pages", vol)
        os.makedirs(to, exist_ok=True)
        jobs += [(hit[0], to, range(a, min(a + 20, len(doc)))) for a in range(0, len(doc), 20)]
    with open(os.path.join(out, "books.json"), "w", encoding="utf8", newline="\n") as f:
        json.dump({"v": 1, "vols": vols}, f, ensure_ascii=False, separators=(",", ":"))
    # half the processors: the PC stays usable
    with ProcessPoolExecutor(max(1, (os.cpu_count() or 2) // 2)) as ex:
        n = sum(ex.map(make, jobs))
    print(f"{n} pages in {len({j[1] for j in jobs})} volumes")


if __name__ == "__main__":
    main()
