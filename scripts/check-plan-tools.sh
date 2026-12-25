#!/bin/bash
# 新しい弾の計画を確定させたら、割り振る前に回す（2026-12-16）。
# 道具（unit-packet・rules-check）がその弾の単位表と表を読めているかを、単位ごとに確かめる。
# 節番号や単位表の列の形が前の弾と違うと、道具は黙って空の資料を出す（BSC20〜24 で2回起きた）。
# 使い方: scripts/check-plan-tools.sh <弾>   例: scripts/check-plan-tools.sh BSC20_24
set=$1; [ -n "$set" ] || { echo "弾を渡す" >&2; exit 2; }
cd "$(dirname "$0")/.." || exit 1
U=docs/design/${set}_UNITS.md; [ -f "$U" ] || { echo "❌ $U が無い"; exit 1; }
bad=0
for u in $(grep -oE '^\| (u[0-9]+) ' "$U" | awk '{print $2}'); do
    out=$(npx tsx scripts/unit-packet.ts "$set" "$u" 2>&1)
    want=$(grep -E "^\| $u " "$U" | grep -oE '[A-Z]+[0-9]+-(10th)?[A-Z]*[0-9]+[A-Z]?' | grep -vE '^[FN][0-9]' | wc -l | tr -d ' ')
    got=$(printf '%s\n' "$out" | grep -cE '^## [A-Z]+[0-9]+-(10th)?[A-Z]*[0-9]+[A-Z]? ')
    empty=$(printf '%s\n' "$out" | awk '/^### 処理順/{f=1;n=0;next} f&&/^\| /{n++} f&&/^### 同じ文面/{if(n==0)c++;f=0} END{print c+0}')
    if [ "$got" != "$want" ] || [ "$empty" != 0 ]; then echo "❌ ${u}：カード $got/$want 枚・処理順の行が無いカード $empty 枚"; bad=1; fi
done
rows=$(npx tsx scripts/rules-check.ts lint docs/design/${set}_PLAN_*.md 2>&1 | grep -c '^⚠️')
echo "rules-check の候補 ${rows} 件（表の行を読めていれば、規則に当たる行がここに出る）"
# 表の「」の中が、効果文と Q&A の原文どおりか（2026-12-23。BS40 の赤の表の後半が言い換えと作り話の引用だった）
python3 scripts/check-plan-quotes.py docs/design/${set}_PLAN_*.md > /tmp/plan-quotes.$$; [ $? = 0 ] || bad=1; grep -v '写しが無い' /tmp/plan-quotes.$$; rm -f /tmp/plan-quotes.$$
[ $bad = 0 ] && echo "✅ $set の全単位で、カードと処理順の行が資料に出る"
exit $bad
