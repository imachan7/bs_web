// smoke パート1501（BSC20_24 u19：BSC22-060〜068 緑9枚の動作・非動作チェック）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const EAGRAS = "BSC22-060" // イーグラス（緑・スピリット・コスト3）
const APEWHIP = "BSC22-061" // エイプウィップ（緑・スピリット・コスト4）
const HUNGRY = "BSC22-062" // ハングリートゥリー（緑・スピリット・コスト4）
const EMERALD = "BSC22-063" // エメラルドシーザー（緑・スピリット・コスト4）
const JIGA = "BSC22-064" // ジガ・ワスプ（緑・スピリット・コスト4）
const KIRIKABUTO = "BSC22-065" // キリカブト（緑・スピリット・コスト4）
const STAGROBE = "BSC22-066" // スタッグローブ（緑・スピリット・コスト4）
const SWALLOW = "BSC22-067" // スワロウアイヴィー（緑・スピリット・コスト5）
const TIGALD = "BSC22-068" // 風虎ティガルド（緑・スピリット・コスト5）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const GREEN_SP = "BS01-053" // リーヴォルフ（緑・スピリット・コスト2）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const GREEN_ULT = "BS24-067" // アルティメット・トレントン（緑・アルティメット・コスト7）
const POISON = "BS01-129" // ポイズンシュート（紫・マジック・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(EAGRAS).name === "イーグラス" && getCard(EAGRAS).type === "spirit" && getCard(EAGRAS).cost === 3, "BSC22-060確認")
    assert(getCard(APEWHIP).name === "エイプウィップ" && getCard(APEWHIP).type === "spirit" && getCard(APEWHIP).cost === 4, "BSC22-061確認")
    assert(getCard(HUNGRY).name === "ハングリートゥリー" && getCard(HUNGRY).type === "spirit" && getCard(HUNGRY).cost === 4, "BSC22-062確認")
    assert(getCard(EMERALD).name === "エメラルドシーザー" && getCard(EMERALD).type === "spirit" && getCard(EMERALD).cost === 4, "BSC22-063確認")
    assert(getCard(JIGA).name === "ジガ・ワスプ" && getCard(JIGA).type === "spirit" && getCard(JIGA).cost === 4, "BSC22-064確認")
    assert(getCard(KIRIKABUTO).name === "キリカブト" && getCard(KIRIKABUTO).type === "spirit" && getCard(KIRIKABUTO).cost === 4, "BSC22-065確認")
    assert(getCard(STAGROBE).name === "スタッグローブ" && getCard(STAGROBE).type === "spirit" && getCard(STAGROBE).cost === 4, "BSC22-066確認")
    assert(getCard(SWALLOW).name === "スワロウアイヴィー" && getCard(SWALLOW).type === "spirit" && getCard(SWALLOW).cost === 5, "BSC22-067確認")
    assert(getCard(TIGALD).name === "風虎ティガルド" && getCard(TIGALD).type === "spirit" && getCard(TIGALD).cost === 5, "BSC22-068確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).colors.includes("red"), "BS01-002確認")
    assert(getCard(GREEN_SP).name === "リーヴォルフ" && getCard(GREEN_SP).colors.includes("green"), "BS01-053確認")
    assert(getCard(RED_NEXUS).name === "燃えさかる戦場" && getCard(RED_NEXUS).type === "nexus", "BS01-098確認")
    assert(getCard(GREEN_ULT).name === "アルティメット・トレントン" && getCard(GREEN_ULT).type === "ultimate", "BS24-067確認")
    assert(getCard(POISON).name === "ポイズンシュート" && getCard(POISON).type === "magic", "BS01-129確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.trashCores = 0
    s.players.p2.trashCores = 0
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BSC22-060 イーグラス ===")
{
    // 動く：Lv2破壊で相手スピリット2体疲労＋味方スピリットすべてBP+5000（破壊後の召喚にも効く）
    const s = game("060-ok")
    const eagras = put(s, "p1", EAGRAS, 2)
    const ally = put(s, "p1", VANILLA, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", GREEN_ULT, 3)
    const bpBefore = effectiveBp(s, "p1", ally)

    destroySpirit(s, "p1", eagras.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(opp1.isRested && opp2.isRested, "060: 相手スピリット2体が疲労する")
    assert(!oppUlt.isRested, "060: 相手アルティメットは疲労しない")
    assert(effectiveBp(s, "p1", ally) === bpBefore + 5000, "060: 味方スピリットがBP+5000される")

    // 破壊後に召喚したスピリットにもBP+5000が効く
    s.players.p1.hand = [VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const summoned = s.players.p1.field.spirits.find((x) => x.instanceId !== ally.instanceId)!
    assert(effectiveBp(s, "p1", summoned) === bpBefore + 5000, "060: 破壊後に召喚した味方にもBP+5000が効く")

    // 動かない：Lv1破壊では発揮しない
    const s2 = game("060-lv1")
    const eagrasLv1 = put(s2, "p1", EAGRAS, 1)
    const ally2 = put(s2, "p1", VANILLA, 1)
    const opp3 = put(s2, "p2", VANILLA, 1)
    const bpBefore2 = effectiveBp(s2, "p1", ally2)
    destroySpirit(s2, "p1", eagrasLv1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!opp3.isRested, "060: Lv1破壊では相手スピリットを疲労させない")
    assert(effectiveBp(s2, "p1", ally2) === bpBefore2, "060: Lv1破壊ではBP+5000しない")
}

console.log("=== 2. BSC22-061 エイプウィップ ===")
{
    // 動く：ソウルコアを召喚コストに使うとリザーブ+1・トラッシュ+2
    const s = game("061-sc")
    s.players.p1.hand = [APEWHIP]
    const resBefore = s.players.p1.reserve
    const trashBefore = s.players.p1.trashCores
    handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    // コスト4（SC1+通常3）＋維持1＝5消費、ボイドからリザーブ+1・トラッシュ+2
    assert(s.players.p1.reserve === resBefore - 5 + 1, `061: SC召喚でリザーブにボイドから1個増える (${s.players.p1.reserve})`)
    assert(s.players.p1.trashCores === trashBefore + 4 + 2, `061: SC召喚でトラッシュにボイドから2個増える (${s.players.p1.trashCores})`)
    assert(s.players.p1.soulCore?.zone === "trash", "061: ソウルコアはトラッシュへ移動している")

    // 動かない：ソウルコアを維持コアに置いただけではトラッシュに2個置かない
    const s2 = game("061-place")
    s2.players.p1.hand = [APEWHIP]
    const resBefore2 = s2.players.p1.reserve
    const trashBefore2 = s2.players.p1.trashCores
    handleAction(s2, "p1", { type: "summon", handIndex: 0, placeSoulCoreFromReserve: true })
    assert(s2.players.p1.reserve === resBefore2 - 5 + 1, `061: SC維持コアのみでもリザーブには1個増える (${s2.players.p1.reserve})`)
    assert(s2.players.p1.trashCores === trashBefore2 + 4, `061: SC維持コアのみではトラッシュに2個増えない (${s2.players.p1.trashCores})`)
}

console.log("=== 3. BSC22-062 ハングリートゥリー ===")
{
    // 動く（相手破壊・相手手札6枚→1枚破棄後5枚以上なので追加2枚＝計3枚破棄）
    const s = game("062-destroy-5plus")
    const hungry = put(s, "p1", HUNGRY, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    destroySpirit(s, "p1", hungry.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p2.hand.length === 3, `062: 相手破壊＋手札6枚で合計3枚破棄される (残${s.players.p2.hand.length})`)

    // 動く（相手による消滅でも発揮）
    const s2 = game("062-vanish")
    const hungry2 = put(s2, "p1", HUNGRY, 1)
    s2.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(s2, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(s2.players.p1.field.spirits.every((x) => x.instanceId !== hungry2.instanceId), "062: 相手コア除去で消滅する")
    assert(s2.players.p2.hand.length === 3, `062: 相手消滅＋手札6枚で合計3枚破棄される (残${s2.players.p2.hand.length})`)

    // 動かない（1枚破棄後4枚なら追加2枚は破棄しない）
    const s3 = game("062-4cards")
    const hungry3 = put(s3, "p1", HUNGRY, 1)
    s3.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    destroySpirit(s3, "p1", hungry3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s3.players.p2.hand.length === 4, `062: 1枚破棄後4枚なら追加破棄なし (残${s3.players.p2.hand.length})`)

    // 動かない（自分の効果による破壊では発揮しない）
    const s4 = game("062-own-destroy")
    const hungry4 = put(s4, "p1", HUNGRY, 1)
    s4.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    destroySpirit(s4, "p1", hungry4.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s4.players.p2.hand.length === 6, "062: 自分の破壊では発揮しない")
}

console.log("=== 4. BSC22-063 エメラルドシーザー ===")
{
    // 動く：召喚時に相手アルティメットを疲労させる
    const s = game("063-summon")
    const oppUlt = put(s, "p2", GREEN_ULT, 3)
    s.players.p1.hand = [EMERALD]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(oppUlt.isRested, "063: 召喚時に相手アルティメットを疲労させる")

    // 動く：Lv2のとき相手の効果でコアを2個以下にされない（3個で止まる・既に2個以下は減らない）
    const s2 = game("063-protect")
    const emerald = put(s2, "p1", EMERALD, 4)
    const green2 = put(s2, "p1", GREEN_SP, 2)
    const ownUlt = put(s2, "p1", GREEN_ULT, 4)
    resolveAction(s2, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 3 })
    assert(emerald.cores === 3, `063: 自身のコアは相手効果で3個で止まる (${emerald.cores})`)
    assert(green2.cores === 2, `063: 既に2個の緑スピリットは相手効果で減らない (${green2.cores})`)

    // 動かない：自分の効果では2個以下に減らせる／自分の緑アルティメットは守られない
    resolveAction(s2, "p1", null, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "all", count: 2 })
    assert(emerald.cores === 1, `063: 自分の効果では2個以下に減らせる (${emerald.cores})`)
    resolveAction(s2, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "all", filter: { kinds: ["ultimate"] }, count: 2 })
    assert(ownUlt.cores === 2, `063: 緑アルティメットは保護されない (${ownUlt.cores})`)

    // 動かない：Lv1では保護しない
    const s3 = game("063-lv1")
    put(s3, "p1", EMERALD, 1)
    const green4 = put(s3, "p1", GREEN_SP, 4)
    resolveAction(s3, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 3 })
    assert(green4.cores === 1, `063: Lv1では保護しない (${green4.cores})`)
}

console.log("=== 5. BSC22-064 ジガ・ワスプ ===")
{
    // 動く：フラッシュ【神速】召喚＆リザーブにSCがあるとBP+8000
    const s = game("064-soku")
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [JIGA]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" }) // p2フラッシュをパスしてp1フラッシュへ
    handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    const jiga = s.players.p1.field.spirits.find((x) => x.cardId === JIGA)
    assert(jiga !== undefined, "064: フラッシュで神速召喚できる")
    // リザーブにSCがある状態にする
    s.players.p1.soulCore = { zone: "reserve" }
    delete jiga!.soulCoreOn
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", jiga!) === 9000, `064: リザーブにSCがあるとBP+8000 (${effectiveBp(s, "p1", jiga!)})`)

    // 動かない：SCがトラッシュにあるとBP+8000されない
    s.players.p1.soulCore = { zone: "trash" }
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", jiga!) === 1000, `064: トラッシュにSCがあるとBP+8000されない (${effectiveBp(s, "p1", jiga!)})`)
}

console.log("=== 6. BSC22-065 キリカブト ===")
{
    // 動く：召喚時に自分の別スピリットにコア+1（アルティメットには置けない）、Lv2アタック時に相手スピリット1体疲労
    const s = game("065-ok", true)
    const ally = put(s, "p1", VANILLA, 1)
    const ownUlt = put(s, "p1", GREEN_ULT, 3)
    const opp = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", GREEN_ULT, 3)
    s.players.p1.hand = [KIRIKABUTO]
    handleAction(s, "p1", { type: "summon", handIndex: 0, level: 2 })
    assert(s.pendingChoice?.kind === "target", "065: 召喚時コア置き先を選ぶ選択待ちになる")
    const candIds = s.pendingChoice!.kind === "target" ? s.pendingChoice!.candidates : []
    assert(candIds.includes(ally.instanceId) && !candIds.includes(ownUlt.instanceId), "065: アルティメットは置き先候補に入らない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(ally.cores === 2, "065: 選んだ別スピリットにコア1個置かれる")

    const kiri = s.players.p1.field.spirits.find((x) => x.cardId === KIRIKABUTO)!
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kiri.instanceId })
    assert(opp.isRested && !oppUlt.isRested, "065: Lv2アタック時に相手スピリットだけ疲労する")

    // 動かない：Lv1アタック時は疲労させない
    const s2 = game("065-lv1")
    const kiriLv1 = put(s2, "p1", KIRIKABUTO, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: kiriLv1.instanceId })
    assert(!opp2.isRested, "065: Lv1アタック時は疲労させない")
}

console.log("=== 7. BSC22-066 スタッグローブ ===")
{
    // 動く：SCを置いたLv2でアタック→別スピリットにコア+1＆SCをリザーブに置いて回復
    const s = game("066-ok")
    const stag = put(s, "p1", STAGROBE, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: stag.instanceId }
    stag.soulCoreOn = true
    const ally = put(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: stag.instanceId })
    assert(ally.cores === 2, "066: 自身以外のスピリットにコア1個置かれる")
    const scAfter = s.players.p1.soulCore as { zone: string } | null
    assert(scAfter?.zone === "reserve", "066: ソウルコアがリザーブへ移る")
    assert(!stag.isRested, "066: 自身が回復する")

    // 動かない：SCが自身に無ければ回復しない
    const s2 = game("066-nosc")
    const stag2 = put(s2, "p1", STAGROBE, 2)
    const ally2 = put(s2, "p1", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: stag2.instanceId })
    assert(ally2.cores === 2, "066: SC無しでも他スピリットへのコア置きは起きる")
    assert(stag2.isRested, "066: SCが自身に無ければ回復しない")

    // 動かない：Lv1アタック時はどちらも起きない
    const s3 = game("066-lv1")
    const stag3 = put(s3, "p1", STAGROBE, 1)
    s3.players.p1.soulCore = { zone: "instance", instanceId: stag3.instanceId }
    stag3.soulCoreOn = true
    const ally3 = put(s3, "p1", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: stag3.instanceId })
    assert(ally3.cores === 1 && stag3.isRested, "066: Lv1アタック時はどちらも発揮しない")
}

console.log("=== 8. BSC22-067 スワロウアイヴィー（対話ありで中断・再開） ===")
{
    // 動く：任意確認にYes→5枚オープン→緑でないネクサスを手札に加え、残りをデッキ下へ
    const s = game("067-interactive", true)
    s.players.p1.deck = [VANILLA, RED_NEXUS, VANILLA, VANILLA, VANILLA, GREEN_SP]
    s.players.p1.hand = [SWALLOW]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice?.kind === "option", "067: 召喚時の任意発動確認が出る")
    const optVal = (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0]) || "発動する"
    handleAction(s, "p1", { type: "resolveChoice", option: optVal })
    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        if (s.pendingChoice.orderPick) {
            // 順番選択（#1784）は order で1回に全部返す（今の順のまま）
            handleAction(s, "p1", { type: "resolveChoice", order: [...s.pendingChoice.orderPick.keys] })
        } else if (s.pendingChoice.kind === "card" && s.pendingChoice.cardIndices && s.pendingChoice.cardIndices.length > 0) {
            handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices[0]! })
        } else if (s.pendingChoice.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.length > 0) {
            handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
        } else {
            break
        }
    }
    assert(!s.pendingChoice, "067: 選択をすべて終えて再開が完了する")
    assert(s.players.p1.hand.includes(RED_NEXUS), `067: 緑でないネクサスカードを手札に加えられる (hand=${JSON.stringify(s.players.p1.hand)})`)
    assert(s.players.p1.deck.length === 5, `067: 残り4枚がデッキ下に戻る (deck=${s.players.p1.deck.length})`)

    // 動かない：任意確認を断るとオープンせずそのまま
    const s2 = game("067-decline", true)
    s2.players.p1.deck = [GREEN_SP, RED_NEXUS, VANILLA, VANILLA, VANILLA]
    s2.players.p1.hand = [SWALLOW]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.pendingChoice?.kind === "option", "067: 任意確認が出る")
    const noVal = (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.[1]) || "発動しない"
    handleAction(s2, "p1", { type: "resolveChoice", option: noVal })
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck[0] === GREEN_SP, "067: 断ったらオープンしない")

    // 動かない：緑でないスピリットカードしか無ければ手札に加えられない
    const s3 = game("067-nomatch")
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s3.players.p1.hand = [SWALLOW]
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.deck.length === 5, "067: 緑でないスピリットは手札に加えられない")
}

console.log("=== 9. BSC22-068 風虎ティガルド ===")
{
    // 動く：SCを召喚コストに含めてフラッシュ【神速】召喚→相手スピリット2体疲労
    const s = game("068-soku-sc")
    const attacker = put(s, "p1", VANILLA, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", GREEN_ULT, 3)
    s.players.p1.hand = [TIGALD]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, paySoulCoreFromReserve: true })
    assert(opp1.isRested && opp2.isRested, "068: SC神速召喚で相手スピリット2体が疲労する")
    assert(!oppUlt.isRested, "068: 相手アルティメットは疲労しない")

    // 動かない：フィールドのコアから払う通常召喚ではSCをコストに使っても疲労させない
    const s2 = game("068-normal")
    const payer = put(s2, "p1", VANILLA, 2)
    const opp3 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [TIGALD]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, paySources: [{ instanceId: payer.instanceId, count: 1 }], paySoulCoreFromReserve: true })
    assert(!opp3.isRested, "068: 通常召喚ではSCを使っても疲労させない")

    // 動かない：神速召喚でもSCを維持コアに置いただけでは疲労させない
    const s3 = game("068-place-only")
    const attacker3 = put(s3, "p1", VANILLA, 1)
    const opp4 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [TIGALD]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, placeSoulCoreFromReserve: true })
    assert(!opp4.isRested, "068: 神速でSCを維持コアに置いただけでは疲労させない")
}

console.log("すべてのチェックに合格しました 🎉（part1501）")
