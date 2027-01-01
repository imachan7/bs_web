#!/usr/bin/env python3
"""処理順の表の引用が、効果文と公式 Q&A の原文どおりかを照らす（2026-12-23。段1 の表で「」の中が言い換えになっていた）。

使い方: python3 scripts/check-plan-quotes.py docs/design/BS40_PLAN_*.md
見るもの：①「読み」の列の最初の「」が、そのカードの効果文（data/staging・data/cards）に含まれるか
         ②「Q1234「…」」の中が、docs/design/*_QA.md のその番号の文に含まれるか（写しに無い番号は「写し無し」に出す）
         ③「実装」の列の `名前` が、型・カードデータ・キーワード一覧に実在するか（12-24。後半の表で、無い部品名を「既存」と書いていた）
         ⑤ 効果文の引用が無い行と、どの行にも写っていない節（引用が無い表を「食い違い0」で通していた。12-27 CB05：効果文に無い色・ステップが書かれていた）
         ④ 1行も読めなかったカードが無いか（番号の書き方が違うと、照合せずに通っていた）
"""
import glob, json, re, sys
def norm(s):
    s = re.sub(r"\[?ソウルコア\]?", "ソウルコア", s)
    s = re.sub(r"\s/\s", "", s)  # 改行を「 / 」でつないだ引用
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
names = set()
for f in glob.glob("server/src/types/*.ts") + ["server/src/type.ts", "shared/keywords.ts"] + glob.glob("data/cards/*.json"):
    names |= set(re.findall(r"[A-Za-z][A-Za-z0-9]{3,}", open(f).read()))
bad = none = rows = ghost = noq = lost = 0
for f in sys.argv[1:]:
    card = None; seen = {}; left = {}
    for line in open(f):
        m = re.match(r"## ([A-Z]+\d*-(?:10th)?[A-Z]*\d+[A-Z]?(?:\([AB]\))?)", line)
        if m: card = m[1]; seen.setdefault(card, 0); left.setdefault(card, norm(effect.get(card, ""))); continue
        m = re.match(r"\| ((?:[A-Za-z0-9]+(?:-[A-Za-z0-9]+)?-)?\d+[a-z]?) \| (.*)", line.replace("\\n", ""))
        if not m or card is None: continue
        rows += 1; seen[card] += 1
        cols = m[2].split(" | ")
        impl = cols[2] if len(cols) > 2 else ""
        if "足りない部品：" not in impl and not re.search(r"\*\*[A-Z]+\d*-", impl):
            for w in dict.fromkeys(re.findall(r"[A-Za-z][A-Za-z0-9]{3,}", " ".join(re.findall(r"`([^`]*)`", impl)))):
                if w not in names: ghost += 1; print(f"❌ {m[1]} {card} 実在しない部品名：{w}")
        # 引用の中の「カード名」が…」で切らないよう、読みとの境目（」：）を先に探す
        q = re.match(r"[^「]{0,12}「(.+?)」(?=[：:（(])", cols[0]) or re.match(r"[^「]{0,12}「(.+?)」(?=$|は|が)", cols[0])
        if q:
            text = norm(effect.get(card, ""))
            parts = [p for p in re.split(r"…|〜|\.\.\.", q[1]) if len(norm(p)) > 3]
            if any(norm(p) not in text for p in parts):
                bad += 1; print(f"❌ {m[1]} {card} 効果文と違う：{q[1][:150]}")
            for p in parts: left[card] = left[card].replace(norm(p), "", 1)
        elif effect.get(card): noq += 1; print(f"❌ {m[1]} {card} 効果文の引用が無い（「原文」：読み の形で書く）：{cols[0][:60]}")
        for num, quote in re.findall(r"Q(\d{2,5})「([^」]+)」", line):
            if num not in qa: none += 1; print(f"・ {m[1]} Q{num} の写しが無い（目で確かめる）"); continue
            if norm(quote.rstrip("…")) not in norm(qa[num]): bad += 1; print(f"❌ {m[1]} Q{num} の原文と違う：{quote[:110]}")
    for c, rest in left.items():
        if seen[c] and len(rest) > 8: lost += 1; print(f"❌ {c} どの行にも写っていない節：{rest[:80]}")
    for c in [c for c, k in seen.items() if k == 0]: bad += 1; print(f"❌ {c} の行を1つも読めない（番号の書き方を確かめる）")
print(f"実在しない部品名 {ghost}・行 {rows}・食い違い {bad}・写し無し {none}・引用の無い行 {noq}・写っていない節のあるカード {lost}")
sys.exit(1 if bad or ghost or noq or lost else 0)
