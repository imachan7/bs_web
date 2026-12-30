#!/bin/bash
# docs/WORKER_RULES.md が名指しするファイル・関数・npm のコマンドが今もあるかを確かめる（決まりが古くなって嘘をつくのを防ぐ）
cd "$(dirname "$0")/.." || exit 1
R=docs/WORKER_RULES.md; bad=0
while IFS= read -r t; do
    case "$t" in
        *'<'*|*'*'*|partN*|*N.ts) ;;  # 書き方の例
        npm\ run\ *) ;;
        *)  t=${t%%(*}; [[ "$t" =~ ^[a-z]+[A-Z][A-Za-z]*$ ]] || continue  # 関数名（camelCase）だけ
            grep -rqw "$t" server shared || { echo "❌ $R の $t がコードに無い"; bad=1; } ;;
    esac
done < <(grep -o '`[^`]*`' $R | tr -d '`' | sort -u)
for p in $(grep -oE '(scripts|server|shared|data|docs|public)/[A-Za-z0-9_./-]+\.[a-z]+' $R | grep -v 'partN' | sort -u); do
    [ -e "$p" ] || { echo "❌ $R のファイル $p が無い"; bad=1; }
done
for c in $(grep -o 'npm run [a-z:]*' $R | awk '{print $3}' | sort -u); do
    node -e "process.exit(require('./package.json').scripts['$c']?0:1)" || { echo "❌ $R の npm run $c が package.json に無い"; bad=1; }
done
n=$(wc -l < $R); [ "$n" -gt 100 ] && { echo "❌ $R が $n 行（上限100行）。文書全体を見直して古い行を消す・まとめる。収まらなければ上限を上げるか相談する"; bad=1; }
# 「フラッシュ効果を使えない」は shared/rules/flashUse.ts の入口を通す（直接読むと経路ごとに漏れる。#Q11776）
direct=$(grep -rnw timedAllFlashLocked server/src shared public/src | grep -v '^shared/rules/flashUse\.ts:\|^shared/rules/constraints\.ts:')
[ -n "$direct" ] && { echo "❌ timedAllFlashLocked を直接呼んでいる（flashUseDenial を使う）:"; echo "$direct"; bad=1; }
# 【煌臨中】かどうかは instIsKourin を通す（煌臨元カードが無くても【煌臨中】として扱う効果がある。Q7906）。煌臨元カードそのものを動かす所だけ枚数を見てよい
direct=$(grep -rnE 'kourinOrigins\?\.length \?\? 0\) (>|===) 0' server/src shared public/src | grep -vE '^(shared/rules/(kourin|kourinOrigin)|server/src/logic/(bounce|removal|actions/bounce|actions/returnToTegamoto|keywords/kourinLeaveSummon))\.ts:' || true)
[ -n "$direct" ] && { echo "❌ 【煌臨中】を煌臨元カードの枚数で見ている（instIsKourin を使う）:"; echo "$direct"; bad=1; }
# 効果からフラッシュ効果を使う入口で flashUseDenial/flashEffectDenied を見るなら、chargeEffectFlashUse も通す（G7-3 の抜け防止）
# 許可リスト:
#   - RuleValidator.ts / keywords/awaken.ts / trashSummon.ts: 操作宣言側（declareFlashUse が課金）
#   - magic/effectUse.ts: 共通の可否判定ヘルパのみ（各呼び出し元がカード移動前に chargeEffectFlashUse を呼ぶ）
#   - magic/resolve.ts: magicMirrorRepeat（直前のマジックをもう一度発揮＝読み扱い・非課金）
for f in $(grep -rElw 'flashUseDenial|flashEffectDenied' server/src/logic | grep -vE '^server/src/logic/(RuleValidator|trashSummon|keywords/awaken|magic/effectUse|magic/resolve)\.ts$'); do
    grep -qw chargeEffectFlashUse "$f" || { echo "❌ $f が flashUseDenial/flashEffectDenied を呼ぶのに chargeEffectFlashUse を呼んでいない（G7-3）"; bad=1; }
done
[ $bad = 0 ] && echo "✅ WORKER_RULES.md が名指しするものはすべてある"
exit $bad
