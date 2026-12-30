#!/bin/bash
# 自分が足したカードの効果に、一度も発火していないものが残っていないかを手元で見る（CI の「発火の基準」と同じ記録を使う）。
# 使い方: bash scripts/check-own-coverage.sh data/cards/<自分の JSON> <自分の part 番号>...
# 残っていたら、その効果が動く場面を part に足す。自分の part で足りれば数秒、足りなければ part190（自分のカードだけ発火）・197 も回す（約1分）
set -e
json=$1; shift || true
[ -f "$json" ] || { echo "使い方: bash scripts/check-own-coverage.sh data/cards/<JSON> <part番号>..."; exit 2; }
d=$(mktemp -d); trap 'rm -rf "$d" "$d.left"' EXIT
# BS_DEBUG_CHECKS=1：選択待ちに入った後に盤面が動いていないかも見る（CI と同じ。1本ずつ回すだけでは出ない。2026-12-24 BS42-u16）
run() {
    COV_OUT="$d/$1.txt" BS_DEBUG_CHECKS=1 npx tsx "scripts/smoke/part$1.ts" >"$d/$1.log" 2>&1 && ! grep -q "❌" "$d/$1.log" || { echo "part$1 が落ちた"; grep "❌" "$d/$1.log" | head -5; exit 1; }
}
ids=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).map(c=>c.cardId).join("|"))' "$json")
# CI と同じ「基準より増えた未実行」の行を読む。--all の一覧は場に出たカードしか載らず、マジックや手札・トラッシュの効果が漏れる（BS50-094）
left() {
    npx tsx scripts/coverage-effects.ts --from "$d" --check >"$d.left" 2>&1 || true
    grep -qE "基準より増えた未実行|未実行は基準の範囲内" "$d.left" || { tail -5 "$d.left"; exit 1; }
    rest=$(grep "基準より増えた未実行" "$d.left" | tr ' ' '\n' | grep -E "^($ids)-" || true)
}
rest=未実行
if [ $# -gt 0 ]; then for n in "$@"; do run "$n"; done; left; fi
if [ -n "$rest" ]; then
    unfired=$rest
    FIRE_ONLY="$ids" run 190 & a=$!
    run 197 & b=$!
    wait $a; wait $b; left
fi
if [ -n "$rest" ]; then echo "一度も発火していない効果："; echo "$rest"; exit 1; fi
# part190 は手札をシャッフルで決めるので、自分の part で発火しない効果は CI で未実行になることがある（BS50-085・BS50-094）。
# 手札・トラッシュ・手元・デッキのカードの効果はとくに揺れるので、自分の part に場面が無ければ落とす
if [ $# -gt 0 ] && [ -n "${unfired:-}" ]; then
    flaky=$(node -e '
        const kinds = new Map(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).flatMap((c) => c.effects.map((e) => [e.id, e.kind])))
        for (const l of process.argv[2].split("\n")) if (/hand|trash|mill|opened|tegamoto/i.test(kinds.get(l) ?? "")) console.log(l)
    ' "$json" "$unfired" | sort -u)
    if [ -n "$flaky" ]; then echo "❌ 手札・トラッシュ・デッキのカードの効果が、自分の part で一度も発火していない（CI で落ちる。part に場面を足す）："; echo "$flaky"; exit 1; fi
    echo "⚠️ 自分の part では発火せず、part190・197 で発火したもの："; echo "$unfired"
fi
echo "✅ 自分のカードの効果は全部発火した"
