// smoke パート1803（BS39 u11：BS39-041・042・044・045・046 と新部品 N7・F18・F19）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveCost,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { millDeck } from "../../server/src/logic/zones/mill"

const U041 = "BS39-041" // ツインヘッドブルテリア（青・コスト3・異合/剣獣）
const U042 = "BS39-042" // ハンマーヘッドマン（青・コスト3・十冠/異合）
const U044 = "BS39-044" // 癸亥獣ディザスター・ボア（青・コスト5・十冠/爆蒼）
const U045 = "BS39-045" // 持国天将シュトラ（青・コスト5・闘神）
const U046 = "BS39-046" // 壬戌兵ツインヘッドビーグル（青・コスト5・十冠/異合/剣獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GREEN_SP = "BS01-053" // リーヴォルフ（緑・コスト2・剣獣）
const MAGIC_4 = "BS01-118" // コールオブロスト（赤・コスト4・軽減赤2）
const ULT_COST4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・召喚条件：赤スピリット1体以上）
const ULT_COST7 = "BS24-064" // アルティメット・ケツァルカトル（紫・コスト7・召喚条件：紫スピリット1体以上）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(U041).name === "ツインヘッドブルテリア" && getCard(U041).cost === 3, "U041はツインヘッドブルテリア")
    assert(getCard(U042).name === "ハンマーヘッドマン" && getCard(U042).cost === 3, "U042はハンマーヘッドマン")
    assert(getCard(U044).name === "癸亥獣ディザスター・ボア" && getCard(U044).cost === 5, "U044はディザスター・ボア")
    assert(getCard(U045).name === "持国天将シュトラ" && getCard(U045).cost === 5, "U045は持国天将シュトラ")
    assert(getCard(U046).name === "壬戌兵ツインヘッドビーグル" && getCard(U046).cost === 5, "U046はツインヘッドビーグル")
    assert(getCard(ULT_COST4).type === "ultimate" && getCard(ULT_COST4).cost === 4, "ULT_COST4はコスト4のアルティメット")
    assert(getCard(ULT_COST7).type === "ultimate" && getCard(ULT_COST7).cost === 7, "ULT_COST7はコスト7のアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS39-041: 色とシンボルを緑としても扱う・お互いの手札マジックコスト+3・Lv2十冠疲労で残る ===")
{
    const s = game("u11-041")
    const dog = putSpirit(s, "p1", U041, 3) // Lv2 (3コア)
    const jukan = putSpirit(s, "p1", U042, 1) // 十冠持ち
    // 緑としても扱う：リーヴォルフ（コスト2・軽減緑1）が1コストに軽減される
    assert(effectiveCost(s, "p1", getCard(GREEN_SP)) === 1, "041-1: 緑シンボルとしても扱い緑1軽減が効く")
    // お互いの手札マジックコスト+3：コールオブロスト（コスト4・軽減赤2、赤シンボル0）が7になる
    assert(effectiveCost(s, "p1", getCard(MAGIC_4), false, [], false, true) === 7, "041-2: 自分の手札マジックがコスト+3")
    assert(effectiveCost(s, "p2", getCard(MAGIC_4), false, [], false, true) === 7, "041-2: 相手の手札マジックもコスト+3")
    // Lv2 相手による破壊時：十冠を疲労させて疲労状態で残る
    destroySpirit(s, "p1", dog.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === dog.instanceId), "041-3: 十冠疲労で場に残る")
    assert(dog.isRested === true && jukan.isRested === true, "041-3: 自身も十冠も疲労状態")
}
{
    const s = game("u11-041-lv1")
    const dog = putSpirit(s, "p1", U041, 1) // Lv1
    putSpirit(s, "p1", U042, 1)
    destroySpirit(s, "p1", dog.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === dog.instanceId), "041-3: Lv1では残らない")
}

console.log("=== 2. BS39-042: 自分のアタックステップで神皇/十冠につきコスト+1・自身のコスト以下の相手はブロック不可 ===")
{
    const s = game("u11-042")
    const hammer = putSpirit(s, "p1", U042, 2) // Lv2・コスト3・十冠
    putSpirit(s, "p1", U044, 1) // 十冠2体目
    const oppUlt4 = putUltimate(s, "p2", ULT_COST4, 1) // コスト4の相手アルティメット
    const oppUlt7 = putUltimate(s, "p2", ULT_COST7, 1) // コスト7の相手アルティメット
    assert((hammer.costDeltaContinuous ?? 0) === 0, "042-1: メインステップではコスト+0")
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    refreshLevelAsOverrides(s)
    // 十冠が自身含め2体 → コスト3+2=5
    assert((hammer.costDeltaContinuous ?? 0) === 2, "042-1: 自分のアタックステップで十冠2体ぶんコスト+2")
    handleAction(s, "p1", { type: "attack", instanceId: hammer.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const err4 = declareBlock(s, "p2", oppUlt4.instanceId)
    assert(err4 !== null, "042-2: コスト5以下の相手アルティメット(コスト4)はブロックできない")
    const err7 = declareBlock(s, "p2", oppUlt7.instanceId)
    assert(err7 === null, "042-2: コスト5より大きい相手アルティメット(コスト7)はブロックできる")
}

console.log("=== 3. BS39-044 (F18 repeatPerN): 爆蒼効果で相手デッキ破棄3枚につきコア+1（6枚→+2、2枚→+0、非爆蒼→+0） ===")
{
    // 動く場面1：アタック時3枚破棄で自身にコア+1
    const s = game("u11-044-attack")
    const boar = putSpirit(s, "p1", U044, 3) // Lv2 (3コア・爆蒼)
    assert(spiritHasFamily(s, "p1", boar, "爆蒼"), "044は爆蒼を持つ")
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId })
    assert(deckBefore - s.players.p2.deck.length === 3, "044-2: Lv2アタック時で相手デッキ3枚破棄")
    assert(boar.cores === 4, `044-1 (F18): 3枚破棄でボイドからコア1個置かれる（実際: ${boar.cores}）`)
}
{
    // 動く場面2：爆蒼スピリットの効果で6枚破棄 → コア2個置かれる
    const s = game("u11-044-six")
    const boar = putSpirit(s, "p1", U044, 1) // Lv1 (1コア・爆蒼)
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    millDeck(s, "p2", 6, "p1", { sourceInstanceId: boar.instanceId, sourceType: "spirit" })
    assert(boar.cores === 3, `044-1 (F18): 6枚破棄でボイドからコア2個置かれる（1→3、実際: ${boar.cores}）`)
}
{
    // 動かない場面1：2枚破棄（3枚未満）ではコアを置かない
    const s = game("u11-044-two")
    const boar = putSpirit(s, "p1", U044, 1)
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    millDeck(s, "p2", 2, "p1", { sourceInstanceId: boar.instanceId, sourceType: "spirit" })
    assert(boar.cores === 1, `044-1 (F18): 2枚破棄ではコアが置かれない（実際: ${boar.cores}）`)
}
{
    // 動かない場面2：爆蒼を持たないスピリットの効果で3枚破棄しても置かない
    const s = game("u11-044-non-bakuso")
    const boar = putSpirit(s, "p1", U044, 1)
    const other = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    millDeck(s, "p2", 3, "p1", { sourceInstanceId: other.instanceId, sourceType: "spirit" })
    assert(boar.cores === 1, `044-1: 爆蒼以外の効果では発火しない（実際: ${boar.cores}）`)
}

console.log("=== 4. BS39-045 (N7 effectUltimateSummonToll): 効果アルティメット召喚の追加コスト＆手元破棄で残る ===")
{
    // 動かない場面：コスト6以下の自分のアルティメットが場にいない（コスト7のみ）→ 効果でアルティメットを召喚できない
    const s = game("u11-045-blocked")
    putSpirit(s, "p2", U045, 1) // 相手の場にシュトラ
    putSpirit(s, "p1", VANILLA, 1) // 赤スピリット（ULT_COST4 の召喚条件用）
    putUltimate(s, "p1", ULT_COST7, 1) // コスト7のアルティメット（コスト6以下ではない）
    s.players.p1.hand = [ULT_COST4]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "ultimate" } })
    assert(s.players.p1.field.ultimates.length === 1 && s.players.p1.field.ultimates[0]!.cardId === ULT_COST7, "N7: コスト6以下のアルティメットがいなければ効果召喚不可")
    assert(s.players.p1.hand.includes(ULT_COST4), "N7: 召喚できなかったアルティメットは手札に残る")

    // 通常召喚は止めない：メインステップの通常召喚はできる
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `N7: 通常召喚は止めない（err=${err}）`)
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === ULT_COST4), "N7: 通常召喚でアルティメットが場に出る")
}
{
    // 動く場面（非対話）：コスト6以下の自分のアルティメット1体をデッキ下に戻して効果召喚する
    const s = game("u11-045-ok")
    putSpirit(s, "p2", U045, 1)
    putSpirit(s, "p1", VANILLA, 1)
    const oldUlt = putUltimate(s, "p1", ULT_COST4, 2)
    s.players.p1.hand = [ULT_COST4]
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "ultimate" } })
    assert(!s.players.p1.field.ultimates.some((u) => u.instanceId === oldUlt.instanceId), "N7: 元のコスト6以下アルティメットは場を離れた")
    assert(s.players.p1.field.ultimates.length === 1 && s.players.p1.field.ultimates[0]!.cardId === ULT_COST4, "N7: 新しいアルティメットが効果召喚された")
    assert(s.players.p1.deck.length === deckBefore + 1 && s.players.p1.deck[s.players.p1.deck.length - 1] === ULT_COST4, "N7: 元のアルティメットがデッキの一番下に戻った")
}
{
    // 動く場面（対話あり interactiveTargets: true）：コスト6以下の自分のアルティメットが2体 → 選択待ちで止まり、2体目を選んで再開できる
    const s = game("u11-045-interactive", true)
    putSpirit(s, "p2", U045, 1)
    putSpirit(s, "p1", VANILLA, 1)
    const ultA = putUltimate(s, "p1", ULT_COST4, 1)
    const ultB = putUltimate(s, "p1", ULT_COST4, 2)
    s.players.p1.hand = [ULT_COST4]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "ultimate" } })
    assert(s.pendingChoice?.kind === "target", "N7(対話): 戻すアルティメットの選択待ちが出る")
    assert(
        Boolean(s.pendingChoice?.candidates.includes(ultA.instanceId) && s.pendingChoice?.candidates.includes(ultB.instanceId)),
        "N7(対話): 2体とも候補に含まれる",
    )
    // 2体目（ultB）を選んで再開
    const errPick = handleAction(s, "p1", { type: "resolveChoice", instanceId: ultB.instanceId })
    assert(errPick === null, `N7(対話): 戻すアルティメット選択成功（err=${errPick}）`)
    // 置くコア選択待ちが出たら答える
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0]) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
    }
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === ultA.instanceId), "N7(対話): 選ばなかった ultA は場に残る")
    assert(!s.players.p1.field.ultimates.some((u) => u.instanceId === ultB.instanceId), "N7(対話): 選んだ ultB はデッキ下に戻った")
    assert(s.players.p1.field.ultimates.length === 2, "N7(対話): ultA + 新召喚の計2体が場にいる")
}
{
    // 045-2：手元のスピリット1枚破棄で疲労状態で残る／手元無しでは残らない
    const s = game("u11-045-e2")
    const shutora = putSpirit(s, "p1", U045, 1)
    s.players.p1.tegamoto.push(VANILLA)
    destroySpirit(s, "p1", shutora.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === shutora.instanceId) && shutora.isRested, "045-2: 手元スピリット破棄で疲労状態で残る")
    assert(s.players.p1.tegamoto.length === 0 && s.players.p1.trashCards.includes(VANILLA), "045-2: 手元のスピリットがトラッシュへ")

    const s2 = game("u11-045-e2-none")
    const shutora2 = putSpirit(s2, "p1", U045, 1)
    destroySpirit(s2, "p1", shutora2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === shutora2.instanceId), "045-2: 手元にスピリットが無ければ残らない")
}

console.log("=== 5. BS39-046 (F19 rensaSnapshot / Q6267): 連鎖1段目のコア置きでLv2になっても2段目に割り込まない ===")
{
    // 動かない場面（Q6267）：Lv1(1コア)＋緑シンボル1つで召喚 → 破壊 → [緑]でコア+1(Lv2になり緑としても扱う) → しかし [緑][緑] は発揮しない
    const s = game("u11-046-q6267")
    putSpirit(s, "p1", GREEN_SP, 1) // 緑シンボル1つ
    const beagle = putSpirit(s, "p1", U046, 1) // Lv1 (1コア、Lv2必要コア=2)
    const oppLow = putSpirit(s, "p2", VANILLA, 1, false) // コスト1（破壊対象）
    const oppRested = putSpirit(s, "p2", U045, 1, true) // コスト5・疲労状態（2段目がもし出たら戻る対象。破壊対象は1体のみなので残すためコスト6以上にする）
    s.players.p2.field.spirits = [oppLow]
    const oppRestedBig = putSpirit(s, "p2", "BS24-056", 1, true) // ガレオン・ゴレム（コスト8・疲労）
    fireSummonTrigger(s, "p1", beagle)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "046-1: コスト5以下1体を破壊")
    assert(beagle.cores === 2, `046-1: [緑] でコア+1されてLv2になる（実際: ${beagle.cores}）`)
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRestedBig.instanceId), "046-1 (F19/Q6267): 1段目でLv2になっても2段目[緑][緑]は発揮しない")
    void oppRested
}
{
    // 動く場面（召喚時・Lv2スタート＋緑シンボル1＝計緑2）：破壊 → [緑]コア+1 → [緑][緑]疲労相手をデッキ下に戻す
    const s = game("u11-046-lv2-summon")
    putSpirit(s, "p1", GREEN_SP, 1) // 緑シンボル1つ
    const beagle = putSpirit(s, "p1", U046, 2) // Lv2 (2コア → 046-2で緑シンボルとしても扱い、計緑2)
    const oppLow = putSpirit(s, "p2", VANILLA, 1, false)
    const oppRestedBig = putSpirit(s, "p2", "BS24-056", 1, true) // コスト8・疲労
    const deckBefore = s.players.p2.deck.length
    fireSummonTrigger(s, "p1", beagle)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "046-1: コスト5以下1体を破壊")
    assert(beagle.cores === 3, `046-1: [緑] でコア+1（実際: ${beagle.cores}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRestedBig.instanceId), "046-1 (F19): 開始時に緑2なので2段目[緑][緑]も発揮し疲労相手がデッキ下へ")
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === "BS24-056", "046-1: デッキの一番下に戻った")
}
{
    // 動く場面（アタック時・Lv2＋緑シンボル1＝計緑2）：046-e2 も発火させる
    const s = game("u11-046-lv2-attack")
    putSpirit(s, "p1", GREEN_SP, 1)
    const beagle = putSpirit(s, "p1", U046, 2)
    const oppLow = putSpirit(s, "p2", VANILLA, 1, false)
    const oppRestedBig = putSpirit(s, "p2", "BS24-056", 1, true)
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: beagle.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "046-1(アタック時): コスト5以下1体を破壊")
    assert(beagle.cores === 3, `046-1(アタック時): [緑] でコア+1（実際: ${beagle.cores}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRestedBig.instanceId), "046-1(アタック時): 2段目[緑][緑]で疲労相手をデッキ下に戻す")
}

console.log("すべてのチェックに合格しました 🎉（part1803）")
