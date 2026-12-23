#!/usr/bin/env python3
"""処理順の表の引用が、効果文と公式 Q&A の原文どおりかを照らす（2026-12-23。段1 の表で「」の中が言い換えになっていた）。

使い方: python3 scripts/check-plan-quotes.py docs/design/BS40_PLAN_*.md
見るもの：①「読み」の列の最初の「」が、そのカードの効果文（data/staging・data/cards）に含まれるか
         ②「Q1234「…」」の中が、docs/design/*_QA.md のその番号の文に含まれるか（写しに無い番号は「写し無し」に出す）
"""
import glob, json, re, sys
def norm(s):
    s = re.sub(r"\[?ソウルコア\]?", "ソウルコア", s)
    return re.sub(r"[\s　【】《》\[\]（）()：:、。・･]", "", s.replace("／", "/"))
effect = {}
for f in glob.glob("data/staging/*.json") + glob.glob("data/cards/*.json"):
    d = json.load(open(f))
    for c in d if isinstance(d, list) else d.get("cards", []):
        if isinstance(c, dict) and c.get("cardId"): effect.setdefault(c["cardId"], c.get("effect") or "")
qa = {}
for f in glob.glob("docs/design/*_QA.md"):
    cur = None
    for line in open(f):
        for part in re.split(r"(?=Q\d{2,5}[\.\s])", line):
            m = re.match(r"Q(\d{2,5})[\.\s]", part)
            if m: cur = m[1]
            elif line.startswith("## "): cur = None
            if cur: qa[cur] = qa.get(cur, "") + part
bad = none = rows = 0
for f in sys.argv[1:]:
    card = None
    for line in open(f):
        m = re.match(r"## ([A-Z]+\d*-[A-Z]*\d+[A-Z]?)", line)
        if m: card = m[1]; continue
        m = re.match(r"\| ([A-Za-z0-9]+(?:-[A-Za-z0-9]+)?-\d+[a-z]?) \| (.*)", line)
        if not m or card is None: continue
        rows += 1
        cols = m[2].split(" | ")
        q = re.match(r"[^「]{0,12}「(.+?)」(?=[：:（(]|$|は|が)", cols[0])
        if q:
            text = norm(effect.get(card, ""))
            parts = [p for p in re.split(r"…|〜|\.\.\.", q[1]) if len(norm(p)) > 3]
            if any(norm(p) not in text for p in parts):
                bad += 1; print(f"❌ {m[1]} {card} 効果文と違う：{q[1][:150]}")
        for num, quote in re.findall(r"Q(\d{2,5})「([^」]+)」", line):
            if num not in qa: none += 1; print(f"・ {m[1]} Q{num} の写しが無い（目で確かめる）"); continue
            if norm(quote.rstrip("…")) not in norm(qa[num]): bad += 1; print(f"❌ {m[1]} Q{num} の原文と違う：{quote[:110]}")
print(f"行 {rows}・食い違い {bad}・写し無し {none}")
sys.exit(1 if bad else 0)
