import { nexusInstances } from "../../shared/rules/grandwalker"
import type { GameState, PlayerId } from "../../server/src/type"

// カードは増えも減りもしない：デッキ・手札・トラッシュ・手元・フィールド・公開ゾーンの
// 総数は1回の handleAction をまたいで変わらない。
// **固定のベースラインとは比べない**：smoke はテスト準備で createInstance を直接フィールドへ
// 積むため総数が動く。エンジンの責任範囲は「1アクションの前後で変わらないこと」なので差分で見る。
//
// 実績：実対戦で出た deckReveal のデッキ流出（選ぶたびにデッキ上から count 枚が消えていた）は
// 手順書では防げず、この検査でしか捕まらない種類のバグ（HANDOFF §5.1）。
//
// コアは保存則が成り立たない（ボイドは無尽蔵の供給源で、出入りが正当）ため総数は見ない。
// 代わりに負値・非整数だけを弾く。
export function countCards(state: GameState): number {
    let total = 0
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        total +=
            p.deck.length +
            p.hand.length +
            p.trashCards.length +
            // 《継召》(exTrashReduction)で除外されたカードも盤上のカードの一部なので保存則に数える
            p.excludedCards.length +
            p.tegamoto.length +
            p.tegamotoFaceDown.length +
            p.kimeraCards.length +
            p.field.spirits.length +
            p.field.ultimates.length +
            // スピリットの下に裏向きで置いたカード（BS19-X02）。フィールド走査の対象ではないが
            // カードとしては場に存在するので保存則には数える
            p.field.spirits.reduce((n, s) => n + (s.underCards?.length ?? 0), 0) +
            p.field.ultimates.reduce((n, s) => n + (s.underCards?.length ?? 0), 0) +
            // 《煌臨》で重ねられた煌臨元カード（BS39-XX01）
            [...p.field.spirits, ...p.field.ultimates].reduce((n, s) => n + (s.kourinOrigins?.length ?? 0), 0) +
            // 分身の上に重ねられた分身（BS25-023）。フィールド走査の対象ではないがカードとしては場に存在する
            p.field.spirits.reduce((n, s) => n + (s.stackedBunshin !== undefined ? 1 : 0), 0) +
            nexusInstances(p).length +
            // ネクサスの下に裏向きで置いたカード（BS25-069）
            nexusInstances(p).reduce((n, x) => n + (x.underCards?.length ?? 0), 0) +
            // 合体中のブレイヴ（docs/design/BRAVE.md §2.3）。**フィールド走査の対象ではないが、
            // カードとしては場に存在する**ので保存則には数える。数え忘れると
            // 「合体するたびに1枚消えた」と誤検出される（2026-08-25 に実際に出た）
            p.field.combinedBraves.length +
            // 場に残るマジック（BS19-099 等）。フィールド走査の対象ではないがカードとしては場に存在する
            p.field.magics.length +
            // バーストエリアに伏せている1枚（2026-09-16。数え忘れると、バーストから
            // 自身を召喚する効果で「カードが1枚増えた」と誤検出される）
            (p.burst === null ? 0 : 1) +
            // 手札・オープンしたバーストの発動中に、よけてあるセット中の札（burstSlot.ts）
            (p.burstAside?.length ?? 0)
    }
    // 公開ゾーンは解決中だけ存在する一時領域。ここに滞留したぶんも数に入れる
    total += state.revealedCards?.cardIds.length ?? 0
    // 召喚の途中（【転召】の対象選択で中断中）は、召喚するカードが手札から出ていて
    // フィールドにもまだ無い。この1枚も数に入れる（RESUME_STACK.md §6 の手順どおりに
    // 「コストを支払う → 転召 → 維持コアを置く → 召喚完了」と進めるため。2026-08-20）
    total += state.summoningInstanceId !== undefined ? 1 : 0
    // 場を離れた合体スピリットから外されて、残すかの確認を待っているブレイヴ（BRAVE.md §6.3）。
    // 「コアを乗せずに分けて置いてある」状態で場のどのゾーンにも属さないので、ここで数える
    total += state.pendingBraveKeeps?.length ?? 0
    // 使用中のマジック（解決し終えるまで手札にもトラッシュにも無い。magic/inUse.ts）
    total += (state.magicsInUse ?? []).filter((e) => e.dest !== "field" && e.dest !== "tegamoto" && e.dest !== "summoned" && e.dest !== "burstSet" && e.dest !== "excluded").length
    // 宣言済みで適用待ちの【Uハンド】バースト（宣言の時点で手札から抜かれている。
    // セット済みのバーストはスロットに残るので declaredBursts には数えない＝重複させない）
    total += (state.declaredBursts ?? []).filter((d) => d.origin === "uHand" || d.origin === "hand" || d.origin === "tegamotoFaceDown" || (d.origin === "trash" && !d.stayInTrash)).length
    // 適用中の非セット由来バースト（維持コアの選択待ち等で burstFinish フレームに滞留している間、
    // まだ場・トラッシュ等へ移っていないカードはどのゾーンにも無い。宣言済み列からは抜けているので重複しない）
    total += (state.resumeStack ?? []).filter((f) => {
        if (f.kind !== "burstFinish" || f.trashReturnOnly || f.stayInTrash) return false
        const o = (f as { origin?: { route?: string; origin?: string } }).origin
        if (o?.route !== "declared") return false
        if (o.origin !== "uHand" && o.origin !== "hand" && o.origin !== "tegamotoFaceDown" && o.origin !== "trash") return false
        if (f.stage === "notify" || f.stage === "handFollow") return false
        const pl = state.players[f.pid]
        const before = f.before ?? []
        const onField = [...pl.field.spirits, ...pl.field.ultimates, ...nexusInstances(pl), ...pl.field.combinedBraves, ...pl.field.magics].some((s) => s.cardId === f.cardId && !before.includes(s.instanceId))
        return !onField
    }).length
    // openBothCompareCost（BS29-081）が開いた2枚：then の対象選択で中断している間、カードは
    // どのゾーンにも無く再開フレーム（returnOpenedToDeckBottom）の action が持つ。フレームが
    // 積まれている間だけ2枚を数える（積んだまま＝まだデッキに戻っていない、と同値。同期戻しで
    // フレームを外した後は数えないので重複しない）
    total += (state.resumeStack ?? []).filter((f) => f.kind === "action" && f.action.type === "returnOpenedToDeckBottom").length * 2
    // reviveOnDestroy.revived:"handOrDeckTop" の行き先確認待ち。どのゾーンにも入れず保留している1枚（待ち行列と、いま聞いている1件）
    total += (state.pendingReviveDestinations?.length ?? 0) + (state.pendingChoice?.reviveDestination ? 1 : 0)
    // コストを支払わないネクサスの配置で、置くコアの数を聞いている間の1枚（選択待ちの action が持つ）
    const asked = state.pendingChoice?.action
    total += asked?.type === "revealApplyOne" && asked.dest === "placeNexus" && !asked.fromRevealed && !asked.fromDeck ? 1 : 0
    // 【根幻回帰】の配置待ち（元のスピリットを抜いてから表ネクサスを配置するまでの間、braveKeep 待ちの resumeStack または支払い待ちの pendingChoice.action に1枚保持）
    total += (state.resumeStack ?? []).filter((f) => f.kind === "action" && f.action.type === "kongenKaikiInternal" && f.action.stage === "deploy").length
    total += asked?.type === "kongenKaikiInternal" && asked.stage === "deploy" ? 1 : 0
    return total
}
