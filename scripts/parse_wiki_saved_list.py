#!/usr/bin/env python3
"""バトスピ Wiki の「リスト解析表示」ページ（ブラウザで保存した HTML）を data/staging の形に読む。

2026-12-18 から Wiki が自動の取得に 403 を返すため、ユーザーが保存したページを読む（fetch_wiki_cards.py は
別の表示形式 cmd=listcard を取りに行く道具で、ページの形が違う）。effects は含まない。

使い方:
    # 既に入っているカードと突き合わせて読み手の正しさを確かめる
    python3 scripts/parse_wiki_saved_list.py --verify ~/Downloads/12sin/*リスト解析表示*.html
    # まだ無いカードを弾ごとに data/staging/<番号の頭>.json へ書く（既存のファイルには足す）
    python3 scripts/parse_wiki_saved_list.py --write ~/Downloads/12sin/*リスト解析表示*.html
    「カード検索」の結果を保存したページ（プロモの P16・PX16・SJ16 など）も同じように読める

効果文の書き方は既存のカードデータに合わせる（Lv 行・【キーワード】・メイン：／フラッシュ：・[紫] の色の印・[ソウルコア]）。
"""
import argparse
import glob
import html
import json
import os
import re
import sys
import urllib.parse

COLOR = {"赤": "red", "紫": "purple", "緑": "green", "白": "white", "黄": "yellow", "青": "blue"}
SYMBOL = {**COLOR, "極": "ultimate", "神": "god"}  # 神＝創界神ネクサスのシンボル（どの色にも使える軽減ではなく、神だけを数える別の印）
TYPE = {"スピリット": "spirit", "ネクサス": "nexus", "マジック": "magic", "ブレイヴ": "brave", "アルティメット": "ultimate"}
# 効果文の中の画像の印（span class="Koukatxt A..."）。既存データは [紫] の形
MARK = {"Aaka": "赤", "Amura": "紫", "Amido": "緑", "Ashiro": "白", "Akii": "黄", "Aao": "青", "Agoku": "極", "Akami": "神"}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def text(s):
    """タグを除いてからエンティティを展開する（逆だと <1> が消える）"""
    return html.unescape(re.sub(r"<[^>]+>", "", s)).replace("\xa0", " ").strip()


def alts(s):
    return re.findall(r'<img [^>]*alt="([^"]*)"', s)


def cell(block, label):
    m = re.search(rf"<th>{label}</th><td[^>]*>(.*?)</td>", block, re.S)
    return m.group(1) if m else None


def effect_text(cell_html):
    """効果の欄の HTML を既存データと同じ行の並びにする"""
    s = re.sub(r'\sstyle="[^"]*"', "", cell_html)
    s = re.sub(r"<br\s*/?>", "\n", s)
    # 【アクセル】の名前は画像。既存の【強襲：3】の形に合わせ、手札から使える旨の括弧は次の行
    s = re.sub(r'<span class="Ability Accele">(.*?)</span>',
               lambda m: "\x02【アクセル：" + re.sub(r"\s*(\(この効果は手札から使用できる\))\s*$", r"】\n\1", text(m.group(1))), s, flags=re.S)
    s = re.sub(r'<span class="Koukatxt Accele">\s*</span>', "【アクセル】", s)
    s = re.sub(r'<span class="Koukatxt Change"\s*>\s*</span>', "【チェンジ】", s)
    s = re.sub(r'<span class="Kourin"\s*>\s*</span>', "《煌臨》", s)
    # 《神託》も名前は画像（神煌臨編）。後ろの〔対象〕(注釈)は同じ行に続ける
    s = re.sub(r'<span class="Corecharge"\s*>\s*</span>', "《神託》", s)
    s = re.sub(r'<span class="Ability Corecharge">((?:<span[^>]*>[^<]*</span>|.)*?)</span>', lambda m: "\n《神託》" + re.sub(r"\s+", "", text(re.sub(r'<span class="Team">(.*?)</span>', r"【\1】", m.group(1), flags=re.S)).replace("\n", "")) + "\n", s, flags=re.S)
    # 《煌臨》【チェンジ】も名前は画像（2026-12-23。文字だけ読むと「フラッシュ【コスト3以上…】」になっていた）
    s = re.sub(r'<span class="Ability Change">(.*?)</span>(?=\s*(?:\n|$))',
               lambda m: "\x02【チェンジ：" + re.sub(r"\s*(\(この効果は手札から使用できる\))\s*$", r"】\n\1", text(re.sub(r'<span class="Koukatxt (\w+)">\s*</span>', lambda c: f"[{MARK[c.group(1)]}]", m.group(1)))), s, flags=re.S)
    s = re.sub(r'<span class="Koukatxt SCore">\s*</span>', "[ソウルコア]", s)
    for cls, ch in MARK.items():
        s = re.sub(rf'<span class="Koukatxt {cls}">\s*</span>', f"[{ch}]", s)
    s = re.sub(r'<span class="TMain">(.*?)</span>', lambda m: f"\n{text(m.group(1))}：\n", s, flags=re.S)
    # 「フラッシュ【神速】」「フラッシュ『〜』」のように後ろにキーワード・タイミングが続くときは同じ行（既存データ）
    s = re.sub(r'<span class="TFlush">([^<]*)</span>(?=\s*<span class="(?:Ability|Timing))', lambda m: f"\n{text(m.group(1))}\x04", s, flags=re.S)
    s = re.sub(r'<span class="TFlush">(.*?)</span>', lambda m: f"\n{text(m.group(1))}：\n", s, flags=re.S)
    # 《檀黎斗神煌臨》は CB08-045 だけの名前（Q13576：《煌臨》として扱い、《神煌臨》としては扱わない）
    kourin = {"": "煌臨", "Shin": "神煌臨", "Dan": "檀黎斗神煌臨", "Cho": "超煌臨"}
    s = re.sub(r'<span class="Ability (Shin|Dan|Cho|)Kourin">(.*?)<span class="Timing">(.*?)</span>(?:\s|&nbsp;)*</span>',
               lambda m: f"\x02《{kourin[m.group(1)]}：{text(m.group(2))}》\x03{text(m.group(3))}", s, flags=re.S)
    # 《転醒》《零転醒》《六天転醒》も名前は画像（転醒編）。注釈の括弧は、印刷と同じく見出しと同じ行
    rebirth = {"": "転醒", "Zero": "零転醒", "Roku": "六天転醒"}
    s = re.sub(r'<span class="Ability (Zero|Roku|)Rebirth">(.*?)</span>',
               lambda m: f"\x02《{rebirth[m.group(1)]}：" + re.sub(r"\s*(\(転醒は同時に使えない\))\s*$", r"》\1\n", text(m.group(2))), s, flags=re.S)
    # 創界石ネクサスの《解封》も名前は画像。《神託》と同じく〔条件〕は同じ行に続ける
    s = re.sub(r'<span class="Ability Release">(.*?)</span>', lambda m: "\n《解封》" + text(m.group(1)) + "\n", s, flags=re.S)
    s = re.sub(r'<span class="Ability Uhand">(?:\s|&nbsp;)*(\S+?)\s*<span class="Level">(.*?)</span>(?:\s|&nbsp;)*</span>',
               lambda m: f"\n【Uハンド：{text(m.group(1))}】{text(m.group(2))}\n", s, flags=re.S)
    s = re.sub(r'<span class="Level">(.*?)</span>', lambda m: f"\n{text(m.group(1))}\x01", s, flags=re.S)
    s = re.sub(r'<span class="Timing">', "\x03", s)
    s = re.sub(r'<span class="GJoken(?: GNexs)?">(.*?)</span>', lambda m: f"\n{text(m.group(1)).replace(':', '：')}\n", s, flags=re.S)
    s = re.sub(r'<span class="Shokan">(.*?)</span>', lambda m: f"\n【{text(m.group(1))}】\n", s, flags=re.S)
    # 【Uトリガー】は Lv 行を包む形で書かれている。既存データは「【Uトリガー】Lv4･Lv5『…』」
    label = {"Utrigger": "Uトリガー", "WUTrigger": "WUトリガー", "XUTrigger": "XUトリガー", "OUTrigger": "OUトリガー", "TUTrigger": "TUトリガー"}
    s = re.sub(r'<span class="Ability (Utrigger|WUTrigger|XUTrigger|OUTrigger|TUTrigger)">(.*?)</span>(?=\s*\n|\s*<br)',
               lambda m: f"\n【{label[m.group(1)]}】{m.group(2).lstrip()}", s, flags=re.S)
    s = re.sub(r'<span class="Ability (WUTrigger|XUTrigger|OUTrigger|TUTrigger|Utrigger)">(?:\s|&nbsp;)*</span>', lambda m: f"\n【{label[m.group(1)]}】", s)
    s = re.sub(r'<span class="Ability SBurst">(?:\s|&nbsp;)*バースト', '<span class="Ability SBurst">Sバースト', s)
    s = re.sub(r'<span class="Setchu">(.*?)</span>', lambda m: f"\n【{text(m.group(1))}】\n", s, flags=re.S)
    s = re.sub(r'<span class="Setchu Fuuin">(.*?)</span>', lambda m: f"\n【{text(m.group(1))}】\n", s, flags=re.S)
    # キーワード（Ability 系・起導・ダブルヒット・合体時など）は【】。Lv 行の直後なら同じ行に続ける
    s = re.sub(
        r'<span class="(?:Ability[^"]*|Koukatxt(?: Accele| CHit)?|Gattai)">(.*?)</span>',
        lambda m: f"\x02【{text(m.group(1))}】", s, flags=re.S,
    )
    # 「チーム：〜」は1行。文の中のチーム名・歌は文の中のまま
    s = re.sub(r'<span class="Team">((?:\s|&nbsp;)*チーム：.*?)</span>', lambda m: f"\n【{text(m.group(1))}】\n", s, flags=re.S)
    s = re.sub(r'<span class="(?:Team|Type)">(.*?)</span>', lambda m: f"【{text(m.group(1))}】", s, flags=re.S)
    s = text(s).replace("\u2009", "")
    s = re.sub(r"(【[WXOT]?Uトリガー】)\s*\n", r"\1", s)
    s = re.sub(r"(【合体(?:時|中)】)\s*\x02?\s*\n(?=Lv)", r"\1", s)
    s = re.sub(r"\x01\s*(?=[\x03\x02])", "", s)  # Lv 行に『』（タイミング）・【】を続ける
    s = re.sub(r"\x01\s*", "\n", s)  # Lv 行だけの行（そのあとに地の文）
    s = re.sub(r"(^|\n)(Lv[\d･Lv]+)\x02", r"\1\2", s)  # Lv 行の直後のキーワードは同じ行
    s = re.sub(r"\x04\s*", "", s)
    s = re.sub(r"(?<=[。)）』\n])\x02|^\x02", "\n", s)  # 文の切れ目のあとのキーワードは行の頭
    s = s.replace("\x02", "").replace("\x03", "")  # 文の中のキーワードはそのまま
    s = re.sub(r"】\s*\(", "】\n(", s)  # 注釈の括弧は次の行
    s = re.sub(r"\)\s*(\[[^\]]+\])", r")\n\1", s)  # 連鎖の注釈のあとの色の印は次の行
    s = re.sub(r"(\[[^\]]+\])\s+(?=\[)", r"\1", s)  # 続く色の印の間の空白
    s = re.sub(r"(\])\s+：", r"\1：", s)
    s = re.sub(r"(【バースト：[^【】\n]*【[^】\n]*】[^【】\n]*】)(?=[^\n])", r"\1\n", s)  # バースト条件の中に【神技】が入る形（BS47-CP01 など）
    lines = [re.sub(r"[ \t]+", " ", x).strip() for x in s.split("\n")]
    return "\n".join(x for x in lines if x)


def parse_card(block):
    # 「BS38-RV X01」のように番号に空白が入るものは詰める（ID に空白を入れない）
    card_id = re.sub(r"\s+", "", text(cell(block, "カード番号")))
    name_html = cell(block, "カード名")
    limit_m = re.search(r'<span class="LimitCnt">(.*?)</span>', name_html, re.S)
    name_html = re.sub(r'<span class="LimitCnt">.*?</span>', "", name_html, flags=re.S)
    name = text(re.sub(r"<rt>.*?</rt>", "", name_html, flags=re.S))
    # 名前に「/」があると Wiki は後ろを英語名の欄に分けてしまう（SD58 の「Vo/Gt」）。リンク先のページ名から戻す
    link = re.search(r'index\.php\?([^"&]+)"', name_html)
    if link and name.count("「") != name.count("」"):
        name = urllib.parse.unquote(link.group(1))
    category = text(cell(block, "カテゴリ"))
    card_type = TYPE.get(category)
    if card_type is None:
        raise ValueError(f"{card_id}: カテゴリを読めない {category!r}")
    colors = [COLOR[a] for a in alts(cell(block, "属性")) if a in COLOR]
    cost_m = re.match(r"\s*(\d+)", text(cell(block, "コスト")))
    red_html = cell(block, "軽減コスト")
    reduction = []
    for a in alts(red_html):
        if a not in SYMBOL:
            raise ValueError(f"{card_id}: 軽減の印を読めない {a!r}")
        reduction.append(SYMBOL[a])
    red_n = re.match(r"\s*(\d+)", text(red_html))
    if red_n and int(red_n.group(1)) != len(reduction):
        raise ValueError(f"{card_id}: 軽減の数 {red_n.group(1)} と印 {len(reduction)} が合わない")
    sym_html = cell(block, "シンボル") or ""
    symbol = [SYMBOL[a] for a in alts(sym_html) if a in SYMBOL]
    family_html = cell(block, "系統")
    family = [f for f in re.split(r"[･・]", text(family_html)) if f] if family_html else []
    levels, brave_levels = [], []
    for lv, cores, bp in re.findall(r"<th>Lv(\d+)</th><td>&lt;(\d+)&gt;\s*(\d*)", block):
        levels.append({"level": int(lv), "cores": int(cores), "bp": int(bp) if bp else 0})
    for cores, bp in re.findall(r"<th>合体</th><td>&lt;(\d+)&gt;\s*\+(\d+)", block):
        brave_levels.append({"level": len(brave_levels) + 1, "cores": int(cores), "bp": int(bp)})
    # 召喚条件・合体条件・チームは Lv の表の後ろに付く
    cells = re.findall(r'<td class="text">(.*?)</td>', block, re.S)
    cells = [c for c in cells if "公式サイトでカードを検索" not in c]  # 検索ページだけにある欄
    # 最後の text 欄はフレーバー（効果の印を1つも持たない）。効果だけのカードは text 欄が1つ
    effect_cells = cells
    if cells and not re.search(r'class="(Level|Timing|TMain|TFlush|Ability|Koukatxt|Setchu|GJoken|Shokan|Gattai|Team)', cells[-1]):
        effect_cells = cells[:-1] if len(cells) > 1 else []
    effect = "\n".join(effect_text(c) for c in effect_cells)
    lines = effect.split("\n")
    # 異魔神ブレイヴは「右合体条件」「左合体条件」の2行
    gattai = next((l for l in lines if re.match(r"[右左]?合体条件：", l)), "")
    limit_txt = text(limit_m.group(1)) if limit_m else ""
    card = {
        "cardId": card_id,
        "name": name,
        "type": card_type,
        "colors": colors,
        "cost": int(cost_m.group(1)) if cost_m else 0,
        "reduction": reduction,
        "family": family,
        "levels": levels,
        "symbol": symbol,
        "flash": "フラッシュ：" in effect,
        "rarity": text(cell(block, "レア度") or ""),
        "limited": "禁止" in limit_txt,
        "effect": effect,
    }
    if brave_levels:
        card["braveLevels"] = brave_levels
        if gattai:
            card["braveConditionText"] = gattai.split("：", 1)[1]
        # 神話ブレイヴは合体条件が2行あり、2行目が創界神ネクサスとの合体条件（印の class は付いていないカードがある）
        if "神話" in family:
            card["nexusBraveConditionText"] = [l for l in lines if l.startswith("合体条件：")][1].split("：", 1)[1]
    if card_type == "ultimate":
        cond = [l for l in lines if l.startswith("【召喚条件：")]
        if cond:
            card["summonConditionText"] = cond[0][len("【召喚条件："):].rstrip("】")
    lm = re.search(r"制限カード<(\d+)>", limit_txt)
    if lm:
        card["limitCount"] = int(lm.group(1))
    return card


def parse_file(path):
    s = open(path, encoding="utf-8", errors="replace").read()
    s = re.sub(r">\s*\n\s*<", "><", s)  # 検索ページはタグの間に改行と字下げがある
    parts = re.split(r'<table class="waku">', s)[1:]
    return [parse_card(p) for p in parts if cell(p, "カード番号") is not None]  # 検索ページの検索欄にも同じ見出しがある


def load_existing():
    have = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "data/cards/*.json"))) + sorted(glob.glob(os.path.join(ROOT, "data/staging/*.json"))):
        x = json.load(open(f))
        x = x if isinstance(x, list) else x.get("cards", [])
        for c in x:
            have.setdefault(c["cardId"], c)
    return have


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--verify", action="store_true")
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    cards = {}
    for p in args.files:
        for c in parse_file(p):
            cards.setdefault(c["cardId"], c)
    have = load_existing()
    print(f"読めたカード {len(cards)}枚（既存 {sum(1 for i in cards if i in have)}枚）")
    if args.verify:
        keys = ("name", "type", "colors", "cost", "reduction", "family", "levels", "symbol", "effect")
        diff = {k: 0 for k in keys}
        shown = 0
        for i, c in cards.items():
            o = have.get(i)
            if not o:
                continue
            for k in keys:
                a, b = c[k], o.get(k)
                if k == "reduction":
                    a, b = sorted(a), sorted(b or [])
                if k == "effect":
                    a, b = re.sub(r"\s", "", a), re.sub(r"\s", "", b or "")
                if a != b:
                    diff[k] += 1
                    if shown < 25:
                        shown += 1
                        print(f"  {i} {k}\n    新: {str(c[k])[:300]!r}\n    旧: {str(o.get(k))[:300]!r}")
        print("欄ごとの食い違い:", diff)
    if args.write:
        by = {}
        for i, c in cards.items():
            if i in have:
                continue
            by.setdefault(re.match(r"[A-Z]+\d*", i).group(0), []).append(c)
        for pre, cs in sorted(by.items()):
            out = os.path.join(ROOT, "data/staging", f"{pre}.json")
            old = json.load(open(out)) if os.path.exists(out) else []
            old.extend(sorted(cs, key=lambda c: c["cardId"]))
            with open(out, "w", encoding="utf-8") as f:
                json.dump(old, f, ensure_ascii=False, indent=1)
                f.write("\n")
            print(f"  {out}: +{len(cs)}枚")
    return 0


if __name__ == "__main__":
    sys.exit(main())
