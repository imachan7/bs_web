#!/usr/bin/env python3
"""ユーザーが保存した Wiki の「禁止・制限カードリスト/第N回改定」のページを、data/banHistory.json の1回分の形に読む（docs/design/BANLIST_ERA.md）。

使い方:
    python3 scripts/parse_wiki_banlist.py --verify <html>...   # 今あるデータと照らす
    python3 scripts/parse_wiki_banlist.py --write <html>...    # data/banHistory.json に足す（今ある回は変えない）

区分は節の見出しで決める。カード名の横の「禁止カード」の表示は今の状態なので使わない。
"""
import argparse
import html
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
KINDS = {"スピリット", "ブレイヴ", "ネクサス", "マジック", "アルティメット"}
HISTORY = os.path.join(ROOT, "data/banHistory.json")


def plain(s):
    s = re.sub(r"<r[tp][^>]*>.*?</r[tp]>", "", s, flags=re.S)  # ふりがな
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s))).strip()


def section_of(heading):
    h = unicodedata.normalize("NFKC", heading)
    if "ペア" in h:
        return "pair"
    if "禁止" in h or "伝説" in h:
        return "banned"
    m = re.search(r"<\s*(\d+)\s*>", h)
    if ("制限" in h or "究極" in h) and m:
        return f"limit{m.group(1)}"
    return None


def parse(path):
    s = open(path, encoding="utf-8", errors="replace").read()
    s = re.sub(r"<(script|style)\b.*?</\1>", "", s, flags=re.S)
    title = re.search(r"第(\d+)回改定", plain(re.search(r"<title>(.*?)</title>", s, re.S).group(1)))
    period = re.search(r"適用[：:]\s*([\d/]+)\s*[～〜~-]\s*([\d/]*)", plain(s))
    out = {"rev": int(title.group(1)), "from": period.group(1).replace("/", "-"), "to": period.group(2).replace("/", "-")}
    found, section, unknown = {}, None, []
    s = re.sub(r'<span class="LimitCnt">.*?</span>', "", s, flags=re.S)
    # 行の形は2つ：第19回までは「カード番号｜カード名」の表の行、第20回からは「<th>カード名</th><td>」
    row = r'<th[^>]*>\s*カード名\s*</th>\s*<td[^>]*>(.*?)</td>|<tr[^>]*>\s*<td class="style_td">[A-Z][^<]*</td>\s*<td class="style_td">(.*?)</td>'
    for m in re.finditer(r"<h([1-6])[^>]*>(.*?)</h\1>|" + row, s, re.S):
        if m.group(1):
            name = plain(m.group(2)).rstrip("† ")
            if name in KINDS:
                continue
            section = None if "改定" in name or "解除" in name else section_of(name)
            if section is None and re.search("禁止|制限", name) and not re.search("改定|解除", name):
                unknown.append(name)
        elif section:
            name = re.sub(r"\s*[（(]追加[)）].*$", "", plain(m.group(3) or m.group(4)))  # 後ろの注記
            if name not in found.setdefault(section, []):
                found[section].append(name)
    out["_sections"] = found
    out["_unknown"] = unknown
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--verify", action="store_true")
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args()
    hist = json.load(open(HISTORY, encoding="utf-8"))
    have = {r["rev"]: r for r in hist["revisions"]}
    bad = 0
    for r in sorted((parse(p) for p in a.files), key=lambda r: r["rev"]):
        sec = r["_sections"]
        print(r["rev"], r["from"], r["to"], {k: len(v) for k, v in sec.items()}, r["_unknown"] or "")
        extra = set(sec) - {"banned", "limit1", "limit20"}
        if extra or r["_unknown"]:
            print("   判定の無い区分:", {k: sec.get(k) for k in extra}, r["_unknown"])
        row = {k: r[k] for k in ("rev", "from", "to")} | {k: sec.get(k, []) for k in ("banned", "limit1", "limit20")}
        old = have.get(r["rev"])
        if a.verify and old:
            for k in ("banned", "limit1", "limit20"):
                x, y = set(row[k]), set(old.get(k, []))
                if x != y:
                    bad += 1
                    print("   違い", k, "ページだけ", x - y, "データだけ", y - x)
        if a.write and not old and not extra and not r["_unknown"]:
            hist["revisions"].append(row)
    if a.write:
        hist["revisions"].sort(key=lambda r: r["rev"])
        json.dump(hist, open(HISTORY, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    sys.exit(1 if bad else 0)
