# Battle Spirits Wiki（Fandom, CC-BY-SA）の写しから、カードの英語名と英語の効果文を data/i18n/en/cards.json に作る。
# 使い方: python3 -I scripts/import-fandom-en.py <写しのフォルダ（~/.claude/fandom-get.py が作る）>
# 訳は作らない。見つからないカードは最後に一覧で出し、画面では日本語のまま出す。
import collections, glob, html, json, os, re, sys, unicodedata
SRC = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REVIEW = json.load(open(f"{ROOT}/data/i18n/en/fandom-review.json"))

def split_top(s, sep="|"):
    # 入れ子（{{…}}・[[…]]）と <tabber> の中の区切りは数えない
    out, depth, cur, i = [], 0, "", 0
    while i < len(s):
        two = s[i : i + 2]
        if two in ("{{", "[["): depth += 1; cur += two; i += 2; continue
        if two in ("}}", "]]") and depth: depth -= 1; cur += two; i += 2; continue
        if s.startswith("<tabber>", i): depth += 1
        if s.startswith("</tabber>", i): depth = max(0, depth - 1)
        if s[i] == sep and depth == 0: out.append(cur); cur = ""
        else: cur += s[i]
        i += 1
    return out + [cur]

def tables(text):
    # 1ページに、元の版と復刻版の表が並ぶことがある
    out = []
    for m in re.finditer(r"\{\{\s*CardTable[^|{}]*\|", text, re.I):
        depth, i = 1, m.end()
        while i < len(text) and depth:
            if text[i : i + 2] == "{{": depth += 1; i += 2
            elif text[i : i + 2] == "}}": depth -= 1; i += 2
            else: i += 1
        d = {}
        for part in split_top(text[m.end() : i - 2]):
            k, eq, v = part.partition("=")
            if eq and re.fullmatch(r"\s*[A-Za-z]+[0-9]*\s*", k): d[k.strip().lower()] = v.strip()
        out.append(d)
    return out

def norm(s):
    s = re.sub(r"\{\{ruby\|([^|}]*)\|[^}]*\}\}", r"\1", s, flags=re.I)
    s = unicodedata.normalize("NFKC", re.sub(r"<[^>]+>|\[\[|\]\]|''+", "", s))
    return re.sub(r"[\s・･=＝\-‐－―ー~〜「」『』【】\[\]()/／.,、。!！?？★☆]", "", s).lower()

unknown = collections.Counter()

def template(m):
    parts = m[1].split("|")
    name = parts[0].strip().lower()
    args = [a.strip() for a in parts[1:]]
    if name == "!": return "|"
    if name == "ruby": return args[0]
    if name == "tk":
        # 【Uトリガー】の Lv と発揮の時点は札の外に出す（札の中に入れると [LV4] で札が切れて見える）
        if args[0].startswith("Ultimate ") or args[0].endswith("Ultimate Trigger"): return " ".join(["【" + args[0] + "】", *args[1:]])
        form = NAMES["tk"].get(args[0].lower())
        if form: return form.replace("{2}", args[1] if len(args) > 1 else "").replace("{*}", "/".join(args[1:]))
        return "【" + " ".join([args[0].rstrip(":") + (":" if len(args) > 1 else ""), *args[1:]]).strip() + "】"
    # 【バースト】の1つめは種類の略号のことがある
    if name == "burst" and args[0].lower() in ("s", "con", "tribute", "seal"):
        return {"s": "【Soul Burst: ", "con": "【", "tribute": "【Burst Tribute: ", "seal": "【Burst Seal: "}[args[0].lower()] + "/".join(args[1:]) + "】"
    if name == "change" and args[0].lower() == "cos": return "【" + " ".join(args[1:]) + "】"
    if name not in NAMES: unknown[name] += 1
    head = NAMES.get(name, parts[0].strip())
    if len(args) >= 1 and args[0].lower() == head.lower(): args = args[1:]
    return f"【{head}" + (": " + args[0] if args else "") + "】" + " ".join(args[1:])

def tabs(s):
    # 効果文の中の切り替え欄（日本版・英語版・エラッタ前後など）を、見出しと、その版の全文の組に開く
    m = re.search(r"<tabber>(.*?)</tabber>", s, re.S) or re.search(r"\{\{#tag:\s*tabber\s*\|(.*)\}\}", s, re.S)
    if not m: return [("", s)]
    out = []
    for part in re.split(r"\|-\||\{\{!\}\}-\{\{!\}\}", m[1]):
        k, eq, v = part.partition("=")
        if eq: out.append((k.strip().lower(), s[: m.start()] + v + s[m.end() :]))
    return out or [("", s)]

def rank(label):
    # サイトは日本のルールと最新の文で動くので、海外で刷られた版と訂正前の文を後に回す
    return 2 if re.search(r"\beng?\b|english|before", label) else 0

def clean(s):
    # 【Uトリガー】の絵は、後ろの札と同じ意味なので落とす
    s = re.sub(r"\[\[file:\s*[a-z]?ut\.png[^\]]*\]\]", "", s, flags=re.I)
    s = re.sub(r"( reduc)\.png", r"\1tion.png", s)
    s = re.sub(r"\[\[file:\s*([^|\]]*?)[ _]*(?:core|symbol)?\.(?:png|jpg|gif)[^\]]*\]\]", lambda m: "[" + ("Soul Core" if "soul" in m[1].lower() else m[1].replace("_", " ").strip().title()) + "]", s, flags=re.I)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    while re.search(r"\{\{([^{}]*)\}\}", s): s = re.sub(r"\{\{([^{}]*)\}\}", template, s)
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = html.unescape(re.sub(r"</?[a-z][^>]*>", "", re.sub(r"'''''|'''|''", "", s), flags=re.I))
    s = re.sub(r"[ \t]+", " ", s)
    return "\n".join(l.strip() for l in s.split("\n") if l.strip())

NAMES = json.load(open(f"{ROOT}/data/i18n/en/fandom-templates.json"))
pages, names, numbers = {}, collections.defaultdict(dict), collections.defaultdict(set)
for f in glob.glob(SRC + "/CardTable*.jsonl"):
    for line in open(f):
        p = json.loads(line)
        pages[p["title"]] = tables(p["text"])
for title, ts in pages.items():
    for t in ts:
        for k in ("kanji", "jpname"):
            n = norm(t.get(k, ""))
            if n: names[n][title] = 1
for text in json.load(open(SRC + "/sets.json")).values():
    for m in re.finditer(r"\|\s*([A-Z0-9]+-[A-Z0-9]+)\s*\n\|\s*\[\[([^\]|]+)", text): numbers[m[1]].add(m[2])

def alike(a, b):
    # 語順まで見る必要は無い。2文字ずつの重なりで十分に見分けがつく（全カードで数秒）
    a, b = (collections.Counter(x[i : i + 2] for i in range(len(x) - 1)) for x in (a, b))
    return 2 * sum((a & b).values()) / max(1, sum(a.values()) + sum(b.values()))

out, none, low, noeffect, nojp = {}, [], [], [], []
families = collections.defaultdict(collections.Counter)
for f in sorted(glob.glob(ROOT + "/data/cards/*.json")):
    for c in json.load(open(f)):
        cid, jp = c["cardId"], norm(c.get("effect") or "")
        titles = list(dict.fromkeys(list(names.get(norm(c["name"]), {})) + [t for t in numbers.get(cid, []) if t in pages]))
        if not titles: none.append(f"{cid} {c['name']}"); continue
        best = None
        for title in titles:
            for t in pages[title]:
                jps = [norm(x) for _, x in tabs(t.get("jpeffect", ""))]
                for label, en in tabs(t.get("effect", "")):
                    # 日本語の文が載っていないページは比べられないので、別の版（似ていない）よりは上に置く
                    score = max(alike(jp, x) if x else 0.65 for x in jps) if jp else 1
                    # 同じくらい似ていれば、番号の一致 → 日本版 → 「(番号)」「LT」の付かないページ
                    key = (round(score, 1), title in numbers.get(cid, []), -rank(label), not re.search(r" (LT|XV)$| \([^)]*\)$", title), score)
                    if best is None or key > best[0]: best = (key, title, en, any(jps), t)
        key, title, en, hasjp, table = best
        # 系統は並び順が同じなので、数が合うカードの組を数えて一番多い訳を取る
        fam = [clean(x).strip() for k in ("family", *(f"family{i}" for i in range(2, 7))) for x in re.split(r",|<br\s*/?>", table.get(k, "")) if clean(x).strip()]
        if len(fam) == len(c["family"]):
            for a, b in zip(c["family"], fam): families[a][b] += 1
        effect = clean(en) if jp else ""
        if cid in REVIEW["typo"]:
            wrong, right = REVIEW["typo"][cid]
            if wrong not in effect: sys.exit(f"{cid}: 直す文字「{wrong}」が見つからない（Fandom 側で直ったら fandom-review.json から消す）")
            effect = effect.replace(wrong, right)
        # 別の版しか載っていないカードは、違う効果の英文を出さない（画面では日本語のまま）
        if cid in REVIEW["otherText"]: effect = ""
        elif hasjp and key[4] < 0.75 and cid not in REVIEW["sameText"]: low.append((round(key[4], 2), f"{cid} {c['name']}: {title}")); effect = ""
        name = re.sub(r" (LT|XV)$| \([^)]*\)$", "", title)
        out[cid] = {"name": name, "effect": effect}
        if jp and not effect and cid not in REVIEW["otherText"] and key[4] >= 0.75: noeffect.append(f"{cid} {c['name']}: {title}")
        elif effect and not hasjp: nojp.append(f"{cid} {c['name']}: {title}")
        
json.dump(out, open(ROOT + "/data/i18n/en/cards.json", "w"), ensure_ascii=False, indent=0)
fam_out = {jp: c.most_common(1)[0][0] for jp, c in sorted(families.items())}
json.dump(fam_out, open(ROOT + "/data/i18n/en/families.json", "w"), ensure_ascii=False, indent=1)
print(f"英語にした {len(out)} 枚・系統 {len(fam_out)} 種")
print("--- 系統の訳が割れた", [(jp, c.most_common(3)) for jp, c in families.items() if c.most_common(1)[0][1] < 0.8 * sum(c.values())])
allfam = {f for x in glob.glob(ROOT + "/data/cards/*.json") for c in json.load(open(x)) for f in c["family"]}
print("--- 訳の無い系統", sorted(allfam - set(fam_out)))
for label, xs in (("見つからない", none), ("別の版らしい（見比べて fandom-review.json に書く。それまで効果文は日本語のまま）", sorted(low)), ("日本語の効果文がページに無く、比べられない", nojp), ("効果文が無い", noeffect), ("知らないひな形", list(unknown.items())), ("消し残し", [f"{k} {v['effect'][:0]}{re.findall(r'.{0,20}(?:{{|}}|<|>|\[\[|tabber).{0,20}', v['effect'])[:2]}" for k, v in out.items() if re.search(r"\{\{|\}\}|\[\[|\]\]|tabber|<[a-z/]", v["effect"])])):
    print(f"--- {label} {len(xs)}"); [print(x) for x in xs[:40]]
