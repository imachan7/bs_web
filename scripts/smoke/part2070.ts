// smoke パート2070（BS47 u12 の14枚：012/035/038/040/044/046/051/075/076/077/078/080/081/X01）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    effectiveCost,
    endTurn,
    fireStepTriggers,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canKourinOnto } from "../../shared/rules/kourin"
import { summonDenial } from "../../server/src/logic/summonGate"
import { summonConditionMet } from "../../shared/rules/summonGate"
import { instBaseCost } from "../../shared/rules/level"
import { instanceSymbolMarks } from "../../shared/rules/symbols"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import type { Color, CardType } from "../../server/src/type"

const C012 = "BS47-012" // 翼竜ブレイブラスター
const C035 = "BS47-035" // 英雄獣キャプテン・イアソーン
const C038 = "BS47-038" // 聖刻兵シールダー・ジェネス
const C040 = "BS47-040" // 聖刻兵トルーパー・アージュ
const C044 = "BS47-044" // 聖刻兵エアマン・ジェイアス
const C046 = "BS47-046" // 天星12宮 水星機アクエリーズナー
const C051 = "BS47-051" // 聖刻兵フォートレス・ネセニ
const C075 = "BS47-075" // 神海賊船カリュブデス号
const C076 = "BS47-076" // 天空勇士セメン・バード
const C077 = "BS47-077" // 天空勇士ジェト・イーグル
const C078 = "BS47-078" // 天空の双璧イネブ・ヴァルチャー
const C080 = "BS47-080" // 聖刻騎兵キャバルリー・アーネジェウ
const C081 = "BS47-081" // 聖刻騎兵エース・アークイブ
const CX01 = "BS47-X01" // 皇獣王Z

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BLADRA = "BS47-001" // ブレイドラX（赤・コスト0）
const SEIKOKU = "BS47-039" // 聖刻兵ガンナー・イウアート（白・武装・聖刻）
const LOLO = "BS44-XX02" // 創界神ロロ（界渡の神託持ち）
const KODO = "BS47-027" // 天星12宮 樹星獣セフィロ・シープ（緑・光導）
const KODO2 = "BS47-008" // 天星12宮 炎星竜サジタリアス・ドラゴン（赤・光導）
const TSUME = "BS47-026" // 天空鳥ナイルバード（緑・爪鳥）
const KOJU = "BS47-002" // サンダー・Z・ウルヴァリン（赤・皇獣）
const NEXUS = "BS01-098" // 通常ネクサス
const PURPLE_SP = "BS47-015" // さまよう骨蛇（紫・スピリット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C012).name === "翼竜ブレイブラスター" && getCard(C012).type === "spirit", "BS47-012")
    assert(getCard(C035).name === "英雄獣キャプテン・イアソーン" && getCard(C035).cost === 5, "BS47-035")
    assert(getCard(C038).name === "聖刻兵シールダー・ジェネス" && getCard(C038).type === "spirit", "BS47-038")
    assert(getCard(C040).name === "聖刻兵トルーパー・アージュ" && getCard(C040).type === "spirit", "BS47-040")
    assert(getCard(C044).name === "聖刻兵エアマン・ジェイアス" && getCard(C044).type === "spirit", "BS47-044")
    assert(getCard(C046).name === "天星12宮 水星機アクエリーズナー" && getCard(C046).cost === 5, "BS47-046")
    assert(getCard(C051).name === "聖刻兵フォートレス・ネセニ" && getCard(C051).type === "spirit", "BS47-051")
    assert(getCard(C075).name === "神海賊船カリュブデス号" && getCard(C075).type === "spirit", "BS47-075")
    assert(getCard(C076).name === "天空勇士セメン・バード" && getCard(C076).type === "ultimate", "BS47-076")
    assert(getCard(C077).name === "天空勇士ジェト・イーグル" && getCard(C077).type === "ultimate", "BS47-077")
    assert(getCard(C078).name === "天空の双璧イネブ・ヴァルチャー" && getCard(C078).type === "ultimate", "BS47-078")
    assert(getCard(C080).name === "聖刻騎兵キャバルリー・アーネジェウ" && getCard(C080).type === "ultimate", "BS47-080")
    assert(getCard(C081).name === "聖刻騎兵エース・アークイブ" && getCard(C081).type === "ultimate", "BS47-081")
    assert(getCard(CX01).name === "皇獣王Z" && getCard(CX01).type === "spirit", "BS47-X01")
    assert(getCard(BLADRA).name.includes("ブレイドラ") && getCard(BLADRA).cost === 0, "BLADRA")
    assert(getCard(SEIKOKU).name.includes("聖刻") && getCard(SEIKOKU).family.includes("武装"), "SEIKOKU")
    assert(getCard(LOLO).nexusKind === "grandwalker", "LOLO")
    assert(getCard(KODO).family.includes("光導") && getCard(KODO2).family.includes("光導"), "KODO")
    assert(getCard(TSUME).family.includes("爪鳥") && getCard(KOJU).family.includes("皇獣"), "TSUME/KOJU")
    assert(getCard(PURPLE_SP).colors.includes("purple"), "PURPLE_SP")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (c.type === "nexus" && c.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && s.battle && guard < 10) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
        guard++
    }
}

function canSummon(s: GameState, pid: PlayerId, cardId: string, from: "hand" | "burst" | "revealed" = "hand", paid = true): boolean {
    const cause = from === "hand" && paid ? "normal" : "effect"
    return summonDenial(s, paid ? { pid, cardId, from, cause, paid: true } : { pid, cardId, from, cause }) === null
}

function isImmune(s: GameState, targetOwnerPid: PlayerId, target: ReturnType<typeof createInstance>, actorPid: PlayerId, sourceType: CardType, sourceColors: Color[]): boolean {
    return boardResistanceAgainst(s, targetOwnerPid, target, { actorPid, sourceType, sourceColors, op: "destroy", scope: "targeted" }) !== null
}

console.log("=== 1. BS47-012-e1: 煌臨と「ブレイドラ」条件無視（F47-1） ===")
{
    const s = game("s1-kourin")
    s.phase = "attack"
    const redCost6 = put(s, "p1", CX01, 1) // 赤・コスト6
    const bladra = put(s, "p1", BLADRA, 1) // コスト0・「ブレイドラ」を含む
    const smallRed = put(s, "p1", VANILLA, 1) // コスト1・非ブレイドラ
    const kourinEntry = getCard(C012).effects.find((e) => e.id === "BS47-012-e1")!
    assert(kourinEntry.kind === "kourin", "012-e1はkourin")
    if (kourinEntry.kind === "kourin") {
        const mode = { from: "hand" as const, timing: "asPrinted" as const, soul: "asPrinted" as const, condition: "asPrinted" as const }
        assert(canKourinOnto(s, "p1", C012, kourinEntry, mode, redCost6), "赤・コスト6以上に煌臨できる")
        assert(canKourinOnto(s, "p1", C012, kourinEntry, mode, bladra), "コスト0のブレイドラXに条件無視で煌臨できる")
        assert(!canKourinOnto(s, "p1", C012, kourinEntry, mode, smallRed), "非ブレイドラのコスト1には煌臨できない")
    }
    // 実際にフラッシュタイミングでブレイドラXへ煌臨
    s.players.p1.hand.push(C012)
    const atk = put(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: bladra.instanceId })
    assert(err === null, `ブレイドラXへの煌臨が成功する: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C012 && (sp.kourinOrigins?.includes(BLADRA) ?? false)), "ブレイドラXの上に重なった")
}

console.log("=== 2. BS47-012-e2 / e3: アタック時のBP以下破壊・Lv2 BP+10000＆1ドロー ===")
{
    // Lv1（BP7000）
    const s1 = game("s2-lv1")
    s1.phase = "attack"
    const me1 = put(s1, "p1", C012, 1)
    const foeLow = put(s1, "p2", C035, 1) // BP4000（赤耐性なし）
    const foeHigh = put(s1, "p2", C075, 4) // Lv2 BP11000
    const handBefore1 = s1.players.p1.hand.length
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    assert(!s1.players.p2.field.spirits.includes(foeLow), "Lv1: BP4000の相手を破壊")
    assert(s1.players.p2.field.spirits.includes(foeHigh), "Lv1: BP11000の相手は残る")
    assert(s1.players.p1.hand.length === handBefore1, "Lv1: Lv2のドローは起きない")
    assert(effectiveBp(s1, "p1", me1) === 7000, "Lv1: BP+10000は起きない")

    // Lv2（BP10000 → +10000 で 20000）
    const s2 = game("s2-lv2")
    s2.phase = "attack"
    const me2 = put(s2, "p1", C012, 3)
    const foeMid = put(s2, "p2", C035, 2) // Lv1 BP4000 -> 3 cores for Lv2 BP7000
    foeMid.cores = 3
    refreshLevelAsOverrides(s2)
    const handBefore2 = s2.players.p1.hand.length
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(effectiveBp(s2, "p1", me2) === 20000, "Lv2: バトル中BP+10000で20000")
    assert(s2.players.p1.hand.length === handBefore2 + 1, "Lv2: 1枚ドロー")
    assert(!s2.players.p2.field.spirits.includes(foeMid), "Lv2: BP7000を破壊")
}

console.log("=== 3. BS47-035-e1: 手札にあるこのカードは相手の効果を受けない ===")
{
    const s = game("s3-hand-immune")
    s.players.p1.hand = [C035, VANILLA]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 2 }, undefined, ["red"], "magic")
    assert(s.players.p1.hand.includes(C035), "BS47-035は相手の手札破棄を受けない")
    assert(!s.players.p1.hand.includes(VANILLA), "耐性のない手札は破棄される")
}

console.log("=== 4. BS47-035-e2a / e2b: 召喚/アタック時に相手手札1枚手元＆疲労スピリットデッキ下 ===")
{
    const s = game("s4-035-triggers")
    s.players.p2.hand = [VANILLA, C044]
    const restedFoe = put(s, "p2", VANILLA, 1)
    restedFoe.isRested = true
    const refreshedFoe = put(s, "p2", C044, 1)
    const me = put(s, "p1", C035, 1)
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.players.p2.tegamoto.length === 1 && s.players.p2.hand.length === 1, "召喚時: 相手手札1枚を手元に置く")
    assert(!s.players.p2.field.spirits.includes(restedFoe), "召喚時: 疲労スピリットをデッキ下に戻す")
    assert(s.players.p2.field.spirits.includes(refreshedFoe), "召喚時: 回復スピリットは残る")

    // アタック時
    const restedFoe2 = put(s, "p2", VANILLA, 1)
    restedFoe2.isRested = true
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.tegamoto.length === 2 && s.players.p2.hand.length === 0, "アタック時: もう1枚手元に置く")
    assert(!s.players.p2.field.spirits.includes(restedFoe2), "アタック時: 疲労スピリットをデッキ下に戻す")
}

console.log("=== 5. BS47-035-e3: 相手のネクサス/紫のスピリットの効果を受けない（F47-5） ===")
{
    const s = game("s5-035-resist")
    const me = put(s, "p1", C035, 1)
    assert(isImmune(s, "p1", me, "p2", "nexus", ["red"]), "相手ネクサスの効果を受けない")
    assert(isImmune(s, "p1", me, "p2", "spirit", ["purple"]), "相手紫スピリットの効果を受けない")
    assert(!isImmune(s, "p1", me, "p2", "spirit", ["red"]), "相手赤スピリットの効果は受ける")
    assert(!isImmune(s, "p1", me, "p2", "magic", ["purple"]), "相手紫マジックの効果は受ける")
}

console.log("=== 6. BS47-035-e4: Lv2アタック時に相手のバースト発動不可 ===")
{
    // Lv2: バースト発動不可
    const s1 = game("s6-lv2")
    s1.phase = "attack"
    const me1 = put(s1, "p1", C035, 3)
    placeBurst(s1, "p2", C051)
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    assert(s1.players.p2.burst !== null && !s1.players.p2.field.spirits.some((sp) => sp.cardId === C051), "Lv2: 相手のバーストは発動できない")

    // Lv1: バースト発動可
    const s2 = game("s6-lv1")
    s2.phase = "attack"
    const me2 = put(s2, "p1", C035, 1)
    placeBurst(s2, "p2", C051)
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === C051), "Lv1: 相手のバーストは発動できる")
}

console.log("=== 7. BS47-038-e1: 聖刻の消滅/破壊時にリザーブから好きなだけコアを置いて疲労残存（F47-7） ===")
{
    // 対話ありで承諾してコアを1個置いて残す
    const s1 = game("s7-accept", true)
    const gen = put(s1, "p1", C038, 1)
    const ally = put(s1, "p1", SEIKOKU, 1)
    s1.players.p1.reserve = 3
    destroyTargetsBatch(s1, "p2", [{ pid: "p1", instanceId: ally.instanceId }], { sourcePid: "p2", sourceType: "magic", sourceColors: ["red"] })
    assert(s1.pendingChoice !== null, "対話ありで残す確認が出る")
    // 1個置く（「1個置く」または対象選択）
    let guard = 0
    while (s1.pendingChoice && guard < 10) {
        if (s1.pendingChoice.kind === "option") {
            const opts = s1.pendingChoice.options ?? []
            const yes = opts.find((o) => !o.includes("残さない") && !o.includes("やめる") && !o.includes("置かない") && !o.includes("終わる")) ?? opts[0]!
            handleAction(s1, "p1", { type: "resolveChoice", option: yes })
        } else {
            // 1体選んで1個置き、次は終わる
            const finish = s1.pendingChoice.candidates.length > 0 && s1.players.p1.reserve === 2 ? null : s1.pendingChoice.candidates[0]
            if (finish) handleAction(s1, "p1", { type: "resolveChoice", instanceId: finish })
            else handleAction(s1, "p1", { type: "resolveChoice" })
        }
        guard++
    }
    assert(s1.players.p1.field.spirits.includes(ally), "聖刻スピリットがフィールドに残る")
    assert(ally.isRested, "疲労状態で残る")
    assert(s1.players.p1.field.spirits.includes(gen), "発生源も場にいる")

    // 対話ありで断る
    const s2 = game("s7-decline", true)
    put(s2, "p1", C038, 1)
    const ally2 = put(s2, "p1", SEIKOKU, 1)
    s2.players.p1.reserve = 3
    destroyTargetsBatch(s2, "p2", [{ pid: "p1", instanceId: ally2.instanceId }], { sourcePid: "p2", sourceType: "magic", sourceColors: ["red"] })
    assert(s2.pendingChoice !== null, "断るテストで選択待ちが出る")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(!s2.players.p1.field.spirits.includes(ally2), "断るとフィールドを離れる")
    assert(s2.players.p1.reserve === 4, "断るとリザーブのコアは置かれず破壊コアが戻る")

    // 非「聖刻」スピリットでは発動しない
    const s3 = game("s7-non-seikoku", true)
    put(s3, "p1", C038, 1)
    const other = put(s3, "p1", VANILLA, 1)
    destroyTargetsBatch(s3, "p2", [{ pid: "p1", instanceId: other.instanceId }], { sourcePid: "p2", sourceType: "magic", sourceColors: ["red"] })
    assert(s3.pendingChoice === null && !s3.players.p1.field.spirits.includes(other), "非聖刻スピリットでは残せない")
}

console.log("=== 8. BS47-038-e2: 自分のドローステップ終了後、全員「聖刻」なら追加ドローステップ1回（F47-8） ===")
{
    // Lv2・全員聖刻（ネクサスが混ざっても可）・2体いても追加は1回だけ（Q7587）
    const s1 = game("s8-ok")
    put(s1, "p1", C038, 2)
    put(s1, "p1", C038, 2)
    put(s1, "p1", NEXUS, 0)
    s1.turnPlayer = "p2"
    endTurn(s1) // p1のターン開始→スタート・コア・ドロー(+1)＋追加ドロー(+1)
    assert(s1.players.p1.hand.length === 2, `全員聖刻・2体いても合計2枚ドロー: ${s1.players.p1.hand.length}`)

    // 非聖刻スピリットが1体混ざる → 通常1枚だけ
    const s2 = game("s8-mixed")
    put(s2, "p1", C038, 2)
    put(s2, "p1", VANILLA, 1)
    s2.turnPlayer = "p2"
    endTurn(s2)
    assert(s2.players.p1.hand.length === 1, `非聖刻スピリット混在なら1枚だけ: ${s2.players.p1.hand.length}`)

    // Lv1 → 通常1枚だけ
    const s3 = game("s8-lv1")
    put(s3, "p1", C038, 1)
    s3.turnPlayer = "p2"
    endTurn(s3)
    assert(s3.players.p1.hand.length === 1, `Lv1なら1枚だけ: ${s3.players.p1.hand.length}`)
}

console.log("=== 9. BS47-040-e1: 相手効果ライフ減少時に手札破棄で0にし1コスト召喚・神託不発（G47-8） ===")
{
    // 承諾→破棄→1コスト召喚承諾（創界神ロロの神託は発揮されない）
    const s1 = game("s9-accept-summon", true)
    s1.players.p1.hand = [C040]
    const lolo = put(s1, "p1", LOLO, 0)
    const oppSp1 = put(s1, "p2", VANILLA, 1)
    const lifeBefore = s1.players.p1.life
    resolveAction(s1, "p2", oppSp1, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s1.pendingChoice !== null, "破棄確認で止まる")
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    assert(s1.players.p1.life === lifeBefore, "破棄でライフは減らない")
    assert(s1.pendingChoice !== null, "1コスト召喚の確認が出る")
    // 承諾（支払い以降は自動進行で1コスト＋維持コア支払いを確認）
    const summonOpt = s1.pendingChoice!.options![0]!
    s1.interactiveTargets = false
    handleAction(s1, "p1", { type: "resolveChoice", option: summonOpt })
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === C040), "破棄後に1コスト支払って召喚された")
    assert(lolo.cores === 0, `この効果で《神託》は発揮されない（ロロのコア=${lolo.cores}）`)

    // 破棄承諾→1コスト召喚を断る
    const s2 = game("s9-decline-summon", true)
    s2.players.p1.hand = [C040]
    const oppSp2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSp2, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === C040), "召喚を断れば場に出ない")
    assert(s2.players.p1.trashCards.includes(C040), "破棄されたままトラッシュに残る")

    // 破棄自体を断る
    const s3 = game("s9-decline-discard", true)
    s3.players.p1.hand = [C040]
    const oppSp3 = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", oppSp3, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![s3.pendingChoice!.options!.length - 1]! })
    assert(s3.players.p1.hand.includes(C040), "破棄を断れば手札に残る")
    assert(s3.players.p1.life === 4, "破棄を断るとライフが1減る")

    // アタックによるライフ減少では発動しない
    const s4 = game("s9-attack-no", true)
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    s4.players.p1.hand = [C040]
    const oppAtk = put(s4, "p2", VANILLA, 1)
    handleAction(s4, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    closeFlash(s4)
    takeLifeAndResolve(s4, "p1")
    assert(s4.pendingChoice === null && s4.players.p1.life === 4 && s4.players.p1.hand.includes(C040), "アタック減少では発動しない")
}

console.log("=== 10. BS47-040-e2a / e2b: 召喚/ブロック時にボイドから1コアをトラッシュへ ===")
{
    const s = game("s10-040-triggers")
    const me = put(s, "p1", C040, 1)
    const t0 = s.players.p1.trashCores
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.players.p1.trashCores === t0 + 1, "召喚時: トラッシュにコア+1")
    fireTrigger(s, "p1", me, "onBlock")
    assert(s.players.p1.trashCores === t0 + 2, "ブロック時: トラッシュにコア+1")
}

console.log("=== 11. BS47-044-e1: 重装甲：赤/紫/白 ===")
{
    const s = game("s11-044-armor")
    const me = put(s, "p1", C044, 1)
    assert(isImmune(s, "p1", me, "p2", "spirit", ["red"]), "赤への重装甲")
    assert(isImmune(s, "p1", me, "p2", "magic", ["purple"]), "紫への重装甲")
    assert(isImmune(s, "p1", me, "p2", "nexus", ["white"]), "白への重装甲")
    assert(!isImmune(s, "p1", me, "p2", "spirit", ["green"]), "緑は通る")
    assert(!isImmune(s, "p1", me, "p2", "magic", ["blue"]), "青は通る")
}

console.log("=== 12. BS47-044-e2a / e2b: アタック/ブロック時ターン1回回復（共有） ===")
{
    const s = game("s12-044-refresh")
    const me = put(s, "p1", C044, 1)
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack")
    assert(!me.isRested, "1回目のアタック時で回復")
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack")
    assert(me.isRested, "同ターン2回目は回復しない")
    fireTrigger(s, "p1", me, "onBlock")
    assert(me.isRested, "同ターンのブロック時も共有ターン1回で回復しない")

    // 次のターンはブロック時で回復
    endTurn(s)
    me.isRested = true
    fireTrigger(s, "p1", me, "onBlock")
    assert(!me.isRested, "次ターンのブロック時で回復")
}

console.log("=== 13. BS47-044-e3: コアステップに全員「武装」なら+2コア・重複しない（F47-9） ===")
{
    // Lv2・2体並べて重複しない（合計+2）・ネクサスは無視
    const s1 = game("s13-ok")
    const a1 = put(s1, "p1", C044, 2)
    const a2 = put(s1, "p1", C044, 2)
    put(s1, "p1", NEXUS, 0)
    fireStepTriggers(s1, "core")
    assert(a1.cores + a2.cores === 6, `2体いても重複せず合計+2コア（現在${a1.cores + a2.cores}）`)

    // 非武装スピリット混在 → 不発
    const s2 = game("s13-mixed")
    const b1 = put(s2, "p1", C044, 2)
    put(s2, "p1", VANILLA, 1)
    fireStepTriggers(s2, "core")
    assert(b1.cores === 2, "非武装スピリット混在で不発")

    // Lv1 → 不発
    const s3 = game("s13-lv1")
    const c1 = put(s3, "p1", C044, 1)
    fireStepTriggers(s3, "core")
    assert(c1.cores === 1, "Lv1で不発")
}

console.log("=== 14. BS47-046-e1: 軽減シンボルを6色としても扱う ===")
{
    const s = game("s14-046-red")
    put(s, "p1", VANILLA, 1) // 赤1
    put(s, "p1", KODO, 1) // 緑1
    put(s, "p1", PURPLE_SP, 1) // 紫1
    assert(effectiveCost(s, "p1", getCard(C046)) === 2, `神軽減3つが赤/緑/紫で軽減されてコスト2（現在${effectiveCost(s, "p1", getCard(C046))}）`)
}

console.log("=== 15. BS47-046-e2: 召喚時に光導2体につき1体デッキ下・最大3体（F47-11） ===")
{
    // 光導4体 → 2体戻す
    const s1 = game("s15-4")
    const me1 = put(s1, "p1", C046, 1)
    for (let i = 0; i < 3; i++) put(s1, "p1", KODO, 1) // 計4体
    for (let i = 0; i < 4; i++) put(s1, "p2", VANILLA, 1)
    fireTrigger(s1, "p1", me1, "onSummon")
    assert(s1.players.p2.field.spirits.length === 2, `光導4体で2体戻す（残り${s1.players.p2.field.spirits.length}）`)

    // 光導8体（div=4）→ countMax:3 で3体まで
    const s2 = game("s15-8")
    const me2 = put(s2, "p1", C046, 1)
    for (let i = 0; i < 7; i++) put(s2, "p1", KODO, 1) // 計8体
    for (let i = 0; i < 4; i++) put(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", me2, "onSummon")
    assert(s2.players.p2.field.spirits.length === 1, `光導8体でも最大3体まで（残り${s2.players.p2.field.spirits.length}）`)
}

console.log("=== 16. BS47-046-e3: Lv2/3 光導すべてに重装甲：赤/紫/白付与 ===")
{
    const s = game("s16-046-grant")
    const me = put(s, "p1", C046, 2)
    const allyKodo = put(s, "p1", KODO, 1)
    const allyOther = put(s, "p1", VANILLA, 1)
    assert(isImmune(s, "p1", allyKodo, "p2", "spirit", ["red"]), "Lv2: 光導に重装甲：赤付与")
    assert(isImmune(s, "p1", allyKodo, "p2", "magic", ["white"]), "Lv2: 光導に重装甲：白付与")
    assert(!isImmune(s, "p1", allyOther, "p2", "spirit", ["red"]), "Lv2: 非光導には付与しない")
    me.cores = 1
    refreshLevelAsOverrides(s)
    assert(!isImmune(s, "p1", allyKodo, "p2", "spirit", ["red"]), "Lv1: 付与しない")
}

console.log("=== 17. BS47-051-e1: トラッシュに「武装」がある間セット中バースト耐性 ===")
{
    const s1 = game("s17-immune")
    placeBurst(s1, "p1", C051)
    s1.players.p1.trashCards.push(SEIKOKU)
    resolveAction(s1, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, undefined, ["red"], "magic")
    assert(s1.players.p1.burst === C051, "トラッシュに武装があればバースト破棄を受けない")

    const s2 = game("s17-vuln")
    placeBurst(s2, "p1", C051)
    resolveAction(s2, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, undefined, ["red"], "magic")
    assert(s2.players.p1.burst === null, "トラッシュに武装がなければ破棄される")
}

console.log("=== 18. BS47-051-e2: バースト召喚＋次の自分のエンドステップまで完全耐性（F45-18） ===")
{
    // 相手ターンに発動 → 相手ターン中も、次の自分ターン中も耐性があり、自分エンドステップ後に切れる
    const s1 = game("s18-opp-turn")
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    placeBurst(s1, "p1", C051)
    const oppAtk = put(s1, "p2", VANILLA, 1)
    handleAction(s1, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    const summoned1 = s1.players.p1.field.spirits.find((sp) => sp.cardId === C051)!
    assert(summoned1 !== undefined, "相手アタック後バーストで召喚された")
    assert(isImmune(s1, "p1", summoned1, "p2", "magic", ["red"]), "相手ターン中は耐性あり")
    endTurn(s1) // p1のターン開始
    assert((s1.turnPlayer as PlayerId) === "p1", "自分のターンに移った")
    assert(isImmune(s1, "p1", summoned1, "p2", "magic", ["red"]), "次の自分ターン中も耐性あり")
    endTurn(s1) // 自分のエンドステップ終了 → p2のターンへ
    assert(!isImmune(s1, "p1", summoned1, "p2", "magic", ["red"]), "自分のエンドステップ終了後に耐性が切れる")

    // 自分ターンに置かれた場合 → その自分ターンのエンドステップで切れる
    const s2 = game("s18-own-turn")
    s2.turnPlayer = "p1"
    const self2 = put(s2, "p1", C051, 1)
    resolveAction(s2, "p1", self2, { type: "timedEffect", duration: "nextOwnEndStep", target: "self", content: [{ type: "immune" }] })
    assert(isImmune(s2, "p1", self2, "p2", "magic", ["red"]), "自分ターン中は耐性あり")
    endTurn(s2)
    assert(!isImmune(s2, "p1", self2, "p2", "magic", ["red"]), "自分ターンのエンドステップで耐性が切れる")
}

console.log("=== 19. BS47-051-e3: お互いのエンドステップに3枚オープン→聖刻アルティメット1コスト召喚・残りデッキ上 ===")
{
    // 対話ありで承諾して召喚
    const s1 = game("s19-accept", true)
    put(s1, "p1", C051, 2)
    s1.players.p1.deck = [C080, VANILLA, SEIKOKU, VANILLA]
    fireStepTriggers(s1, "end")
    assert(s1.pendingChoice !== null, "オープン確認で止まる")
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) // オープンする
    let guard = 0
    while (s1.pendingChoice && guard < 15) {
        if (s1.pendingChoice.orderPick) {
            handleAction(s1, "p1", { type: "resolveChoice", order: [...s1.pendingChoice.orderPick.keys] })
        } else if (s1.pendingChoice.kind === "option") {
            const opts = s1.pendingChoice.options ?? []
            const pick = opts.find((o) => !o.includes("しない") && !o.includes("やめる")) ?? opts[0]!
            handleAction(s1, "p1", { type: "resolveChoice", option: pick })
        } else if (s1.pendingChoice.kind === "card") {
            handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 0 })
        } else {
            handleAction(s1, "p1", { type: "resolveChoice", instanceId: s1.pendingChoice.candidates[0]! })
        }
        guard++
    }
    assert(s1.players.p1.field.ultimates.some((u) => u.cardId === C080), "聖刻アルティメットを1コスト召喚できた")
    assert(s1.players.p1.deck.length === 3, `残り2枚がデッキ上に戻った（現在${s1.players.p1.deck.length}, pending=${s1.pendingChoice?.kind}）`)

    // 対話ありで召喚を断る（相手エンドステップでも発火することを確認）
    const s2 = game("s19-decline", true)
    s2.turnPlayer = "p2"
    put(s2, "p1", C051, 2)
    s2.players.p1.deck = [C080, VANILLA, SEIKOKU, VANILLA]
    fireStepTriggers(s2, "end")
    assert(s2.pendingChoice !== null, "相手エンドステップでも確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! }) // オープンする
    // 召喚を断る
    handleAction(s2, "p1", { type: "resolveChoice" })
    // 残り3枚をデッキ上へ戻す選択を完了
    guard = 0
    while (s2.pendingChoice && guard < 10) {
        if (s2.pendingChoice.kind === "option") handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options![0]! })
        else if (s2.pendingChoice.orderPick) handleAction(s2, "p1", { type: "resolveChoice", order: [...s2.pendingChoice.orderPick.keys] })
        else handleAction(s2, "p1", { type: "resolveChoice", instanceId: s2.pendingChoice.candidates[0]! })
        guard++
    }
    assert(s2.players.p1.field.ultimates.length === 0, "断れば召喚されない")
    assert(s2.players.p1.deck.length === 4, "3枚ともデッキ上に戻った")
}

console.log("=== 20. BS47-075-e1: トラッシュに「異合」がある間セット中バースト耐性 ===")
{
    const s1 = game("s20-immune")
    placeBurst(s1, "p1", C075)
    s1.players.p1.trashCards.push(C075)
    resolveAction(s1, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, undefined, ["red"], "magic")
    assert(s1.players.p1.burst === C075, "トラッシュに異合があればバースト破棄を受けない")

    const s2 = game("s20-vuln")
    placeBurst(s2, "p1", C075)
    resolveAction(s2, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, undefined, ["red"], "magic")
    assert(s2.players.p1.burst === null, "トラッシュに異合がなければ破棄される")
}

console.log("=== 21. BS47-075-e2: バーストで次の相手のスタートステップまで相手スピリットコスト0＆シンボル0（F47-18） ===")
{
    // 相手ターンに発動 → 自分ターン中も持続し、次の相手スタートステップで切れる
    const s1 = game("s21-opp-turn")
    s1.turnPlayer = "p2"
    placeBurst(s1, "p1", C075)
    const foe1 = put(s1, "p2", CX01, 1) // 元コスト6・赤シンボル1
    resolveAction(s1, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "magic")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === C075), "ライフ減少後バーストで召喚された")
    assert(instBaseCost(foe1) === 0 && instanceSymbolMarks(foe1).length === 0, `発動直後: コスト0＆シンボル0（cost=${instBaseCost(foe1)}, sym=${instanceSymbolMarks(foe1).length}）`)
    endTurn(s1) // p1（自分）のターンへ
    assert((s1.turnPlayer as PlayerId) === "p1", "自分のターンに移った")
    assert(instBaseCost(foe1) === 0 && instanceSymbolMarks(foe1).length === 0, `自分ターン中も持続する（cost=${instBaseCost(foe1)}, sym=${instanceSymbolMarks(foe1).length}）`)
    endTurn(s1) // p2（相手）のスタートステップへ
    assert(s1.turnPlayer === "p2", "相手のターンに移った")
    assert(instBaseCost(foe1) === 6 && instanceSymbolMarks(foe1).length === 1, `次の相手スタートステップで切れる（cost=${instBaseCost(foe1)}, sym=${instanceSymbolMarks(foe1).length}）`)

    // 自分ターンに発動 → 自分ターン終了では切れず、次の相手スタートステップで切れる
    const s2 = game("s21-own-turn")
    s2.turnPlayer = "p1"
    placeBurst(s2, "p1", C075)
    const foe2 = put(s2, "p2", CX01, 1)
    resolveAction(s2, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "magic")
    assert(instBaseCost(foe2) === 0 && instanceSymbolMarks(foe2).length === 0, "自分ターン発動直後: コスト0＆シンボル0")
    endTurn(s2) // p2（相手）のスタートステップで切れる
    assert(instBaseCost(foe2) === 6 && instanceSymbolMarks(foe2).length === 1, "次の相手スタートステップで切れる")
}

console.log("=== 22. BS47-075-e3: Lv2アタック時に相手デッキ4枚破棄 ===")
{
    const s1 = game("s22-lv2")
    s1.phase = "attack"
    const me1 = put(s1, "p1", C075, 4)
    const deckBefore = s1.players.p2.deck.length
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    assert(s1.players.p2.deck.length === deckBefore - 4 && s1.players.p2.trashCards.length === 4, "Lv2: 相手デッキ4枚破棄")

    const s2 = game("s22-lv1")
    s2.phase = "attack"
    const me2 = put(s2, "p1", C075, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.players.p2.trashCards.length === 0, "Lv1: デッキ破棄しない")
}

console.log("=== 23〜25. BS47-076: オープン召喚条件無視・召喚時+1コア・メインステップ天空条件無視＆緑シンボル追加（F47-6） ===")
{
    // 23: ライフ1で手札召喚不可、revealed からは条件無視で可
    const s1 = game("s23-076-ignore-self")
    s1.players.p1.life = 1
    assert(!canSummon(s1, "p1", C076, "hand"), "ライフ1では手札から通常召喚できない")
    assert(canSummon(s1, "p1", C076, "revealed"), "オープンされたカードは召喚条件を無視できる")

    // 24: 召喚時ボイドから自身に1コア
    const s2 = game("s24-076-summon")
    const me2 = put(s2, "p1", C076, 1)
    fireTrigger(s2, "p1", me2, "onSummon")
    assert(me2.cores === 2, "召喚時に自身へ+1コア")

    // 25: 自分のメインステップ中、天空アルティメット条件無視＆緑シンボル追加（F47-6）
    const s3 = game("s25-076-main")
    s3.phase = "main"
    s3.players.p1.life = 1
    const me3 = put(s3, "p1", C076, 1)
    assert(canSummon(s3, "p1", C076, "hand"), "自分メインステップ: 天空アルティメットのライフ2以上条件を無視")
    assert(!canSummon(s3, "p1", C080, "hand"), "非天空アルティメットのライフ2以上条件は無視しない")
    assert(instanceSymbolMarks(me3).includes("green"), "自分メインステップ: 緑シンボル追加")

    // アタックステップ・相手メインステップではどちらも切れる
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(!summonConditionMet(s3, "p1", getCard(C076), "hand"), "アタックステップでは召喚条件無視が効かない")
    assert(!canSummon(s3, "p1", C076, "hand"), "アタックステップでは手札から召喚できない")
    assert(!instanceSymbolMarks(me3).includes("green"), "アタックステップでは緑シンボル追加が効かない")
    s3.phase = "main"
    s3.turnPlayer = "p2"
    refreshLevelAsOverrides(s3)
    assert(!summonConditionMet(s3, "p1", getCard(C076), "hand"), "相手メインステップでは召喚条件無視が効かない")
}

console.log("=== 26〜28. BS47-077: オープン条件無視・召喚時コア追加・Lv4爪鳥アルティメットはスピリットからブロックされない ===")
{
    // 26: 爪鳥0で手札召喚不可、revealed は可
    const s1 = game("s26-077-ignore-self")
    assert(!canSummon(s1, "p1", C077, "hand"), "爪鳥0体では手札から召喚不可")
    assert(canSummon(s1, "p1", C077, "revealed"), "オープンからは召喚条件無視")

    // 27: 召喚時に自身+1コア、爪鳥スピリット+1コア
    const s2 = game("s27-077-summon")
    const allyTsume = put(s2, "p1", TSUME, 1)
    const me2 = put(s2, "p1", C077, 1)
    fireTrigger(s2, "p1", me2, "onSummon")
    assert(me2.cores === 2 && allyTsume.cores === 2, "自身と爪鳥スピリットにそれぞれ+1コア")

    // 28: Lv4自分アタックステップ、相手のスピリットからブロックされない（アルティメットからはブロックされる）
    const s3a = game("s28-077-unblock-lv4")
    s3a.phase = "attack"
    const me3a = put(s3a, "p1", C077, 3) // Lv4
    const oppSp = put(s3a, "p2", VANILLA, 1)
    const oppUlt = put(s3a, "p2", C080, 1)
    handleAction(s3a, "p1", { type: "attack", instanceId: me3a.instanceId })
    assert(declareBlock(s3a, "p2", oppSp.instanceId) !== null, "Lv4: 相手スピリットからはブロックされない")
    assert(declareBlock(s3a, "p2", oppUlt.instanceId) === null, "Lv4: 相手アルティメットからはブロックされる")

    const s3b = game("s28-077-block-lv3")
    s3b.phase = "attack"
    const me3b = put(s3b, "p1", C077, 1) // Lv3
    const oppSp2 = put(s3b, "p2", VANILLA, 1)
    handleAction(s3b, "p1", { type: "attack", instanceId: me3b.instanceId })
    assert(declareBlock(s3b, "p2", oppSp2.instanceId) === null, "Lv3: 相手スピリットからブロックされる")
}

console.log("=== 29〜32. BS47-078: オープン条件無視・消滅/破壊後バースト・召喚時2体重疲労・Lv4/5バースト封じ ===")
{
    // 29: オープン条件無視
    const s1 = game("s29-078-ignore")
    assert(!canSummon(s1, "p1", C078, "hand") && canSummon(s1, "p1", C078, "revealed"), "BS47-078オープン条件無視")

    // 30: 相手による消滅/破壊後バースト召喚（効果破壊・バトル破壊で発動、自分の効果破壊では不発）
    const s2 = game("s30-078-burst")
    placeBurst(s2, "p1", C078)
    put(s2, "p1", TSUME, 1) // 召喚条件（爪鳥1体以上）を満たす
    const victim = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, victim.instanceId, ["red"], "magic")
    assert(s2.players.p1.field.ultimates.some((u) => u.cardId === C078), "相手効果破壊でバースト召喚")

    const s2b = game("s30-078-own-no")
    placeBurst(s2b, "p1", C078)
    put(s2b, "p1", TSUME, 1)
    const victim2 = put(s2b, "p1", VANILLA, 1)
    resolveAction(s2b, "p1", null, { type: "destroy", count: 1, side: "own", filter: { maxBp: 10000 } }, victim2.instanceId, ["red"], "magic")
    assert(!s2b.players.p1.field.ultimates.some((u) => u.cardId === C078), "自分効果破壊では発動しない")

    const s2c = game("s30-078-battle")
    s2c.phase = "attack"
    placeBurst(s2c, "p1", C078)
    put(s2c, "p1", TSUME, 1)
    const victim3 = put(s2c, "p1", VANILLA, 1) // BP1000
    const blocker = put(s2c, "p2", C075, 4) // Lv2 BP11000
    handleAction(s2c, "p1", { type: "attack", instanceId: victim3.instanceId })
    assert(declareBlock(s2c, "p2", blocker.instanceId) === null, "バトル破壊テスト: 相手がブロック")
    closeFlash(s2c)
    assert(s2c.players.p1.field.ultimates.some((u) => u.cardId === C078), "バトルによる破壊でもバースト召喚")

    // 31: 召喚時 相手スピリット2体を重疲労
    const s3 = game("s31-078-heavy")
    const me3 = put(s3, "p1", C078, 1)
    const f1 = put(s3, "p2", VANILLA, 1)
    const f2 = put(s3, "p2", C044, 1)
    fireTrigger(s3, "p1", me3, "onSummon")
    assert(f1.isRested && f1.heavyRested === true && f2.isRested && f2.heavyRested === true, "相手スピリット2体を重疲労させる")

    // 32: Lv4/5 アタック時 相手バースト封じ
    const s4 = game("s32-078-noburst")
    s4.phase = "attack"
    const me4 = put(s4, "p1", C078, 3) // Lv4
    placeBurst(s4, "p2", C051)
    handleAction(s4, "p1", { type: "attack", instanceId: me4.instanceId })
    assert(s4.players.p2.burst !== null, "Lv4: 相手バーストは発動できない")
}

console.log("=== 33〜35. BS47-080: 武装アルティメット耐性・アタックステップ終了時回復・スピリット1体/ネクサス1つから各1点制限（F47-13） ===")
{
    // 33: 武装アルティメットは相手スピリット/ネクサスの効果を受けない（マジックは受ける・武装スピリットは対象外）
    const s1 = game("s33-080-resist")
    const me1 = put(s1, "p1", C080, 1)
    const allyUlt = put(s1, "p1", C081, 1)
    const allySp = put(s1, "p1", C038, 1)
    assert(isImmune(s1, "p1", allyUlt, "p2", "spirit", ["red"]), "武装アルティメットは相手スピリット耐性")
    assert(isImmune(s1, "p1", me1, "p2", "nexus", ["red"]), "相手ネクサス耐性")
    assert(!isImmune(s1, "p1", allyUlt, "p2", "magic", ["red"]), "相手マジックは受ける")
    assert(!isImmune(s1, "p1", allySp, "p2", "spirit", ["red"]), "武装スピリットは耐性付与の対象外")

    // 34: お互いのアタックステップ終了時に武装アルティメットすべて回復
    const s2 = game("s34-080-refresh")
    const u1 = put(s2, "p1", C080, 1)
    const u2 = put(s2, "p1", C081, 1)
    const sp1 = put(s2, "p1", C038, 1)
    u1.isRested = true
    u2.isRested = true
    sp1.isRested = true
    fireStepTriggers(s2, "attack", undefined, "end")
    assert(!u1.isRested && !u2.isRested && sp1.isRested, "自分アタックステップ終了時: 武装アルティメットのみ回復")
    s2.turnPlayer = "p2"
    u1.isRested = true
    fireStepTriggers(s2, "attack", undefined, "end")
    assert(!u1.isRested, "相手アタックステップ終了時も回復")

    // 35: Lv4/5 相手のアタックステップに、相手スピリット1体と相手ネクサス1つからそれぞれターン1点まで（F47-13）
    const s3 = game("s35-080-lifeguard")
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    const guardUlt = put(s3, "p1", C080, 2) // Lv4
    const oppSp1 = put(s3, "p2", VANILLA, 1)
    const oppSp2 = put(s3, "p2", C044, 1)
    const oppNx1 = put(s3, "p2", NEXUS, 0)
    const oppNx2 = put(s3, "p2", NEXUS, 0)
    // 相手スピリット1体目から2点 → 1点に制限、2回目 → 0点
    const life0 = s3.players.p1.life
    resolveAction(s3, "p2", oppSp1, { type: "lifeCrush", count: 2, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s3.players.p1.life === life0 - 1, `スピリット1体目2点→1点のみ減少（残り${s3.players.p1.life}）`)
    resolveAction(s3, "p2", oppSp1, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s3.players.p1.life === life0 - 1, "同じスピリットからは2回目0点")
    // 別スピリット2体目からは1点通る
    resolveAction(s3, "p2", oppSp2, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["white"], "spirit")
    assert(s3.players.p1.life === life0 - 2, "別のスピリットからは1点減少")
    // 相手ネクサス1つ目から2点 → 1点に制限、2回目 → 0点
    resolveAction(s3, "p2", oppNx1, { type: "lifeCrush", count: 2, dest: "reserve" }, undefined, ["red"], "nexus")
    assert(s3.players.p1.life === life0 - 3, `ネクサス1つ目2点→1点のみ減少（残り${s3.players.p1.life}）`)
    resolveAction(s3, "p2", oppNx1, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "nexus")
    assert(s3.players.p1.life === life0 - 3, "同じネクサスからは2回目0点")
    // 別ネクサス2つ目からは1点通る
    resolveAction(s3, "p2", oppNx2, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "nexus")
    assert(s3.players.p1.life === life0 - 4, "別のネクサスからは1点減少")
    // ターン終了でネクサスのカウンタもリセットされる
    s3.players.p1.life = 5
    endTurn(s3)
    endTurn(s3)
    s3.phase = "attack"
    assert(s3.turnPlayer === "p2", "再び相手ターン")
    resolveAction(s3, "p2", oppNx1, { type: "lifeCrush", count: 2, dest: "reserve" }, undefined, ["red"], "nexus")
    assert(s3.players.p1.life === 4, "次ターンにネクサスのライフ減少制限カウンタがリセットされている")
    // Lv3では効かない
    guardUlt.cores = 1
    refreshLevelAsOverrides(s3)
    resolveAction(s3, "p2", oppNx2, { type: "lifeCrush", count: 2, dest: "reserve" }, undefined, ["red"], "nexus")
    assert(s3.players.p1.life === 2, "Lv3では2点そのまま減少")
}

console.log("=== 36〜38. BS47-081: アタック時バースト破棄＆残っていればライフ1点・Lv4ブロック不可・アタックステップ1回回復（F47-14） ===")
{
    // 36a: 通常バーストは破棄され、ライフは減らない
    const s1 = game("s36a-burst-discard")
    s1.phase = "attack"
    const me1 = put(s1, "p1", C081, 1) // Lv3
    placeBurst(s1, "p2", C051)
    const life1 = s1.players.p2.life
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    assert(s1.players.p2.burst === null && s1.players.p2.life === life1, "通常バースト破棄後はライフ減らない")

    // 36b: 耐性付きバーストは残る → 相手ライフ-1
    const s2 = game("s36b-burst-stay")
    s2.phase = "attack"
    const me2 = put(s2, "p1", C081, 1) // Lv3
    placeBurst(s2, "p2", C051)
    s2.players.p2.trashCards.push(SEIKOKU) // BS47-051に耐性
    const life2 = s2.players.p2.life
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p2.burst === C051 && s2.players.p2.life === life2 - 1, "バーストが残っていれば相手ライフ-1")

    // 37: Lv4 武装アルティメットすべてブロックされない
    const s3a = game("s37-081-unblock-lv4")
    s3a.phase = "attack"
    const me3a = put(s3a, "p1", C081, 3) // Lv4
    const oppSp = put(s3a, "p2", VANILLA, 1)
    const oppUlt = put(s3a, "p2", C080, 1)
    handleAction(s3a, "p1", { type: "attack", instanceId: me3a.instanceId })
    assert(declareBlock(s3a, "p2", oppSp.instanceId) !== null, "Lv4: スピリットからブロックされない")
    assert(declareBlock(s3a, "p2", oppUlt.instanceId) !== null, "Lv4: アルティメットからもブロックされない")

    const s3b = game("s37-081-block-lv3")
    s3b.phase = "attack"
    const me3b = put(s3b, "p1", C081, 1) // Lv3
    const oppUlt2 = put(s3b, "p2", C080, 1)
    handleAction(s3b, "p1", { type: "attack", instanceId: me3b.instanceId })
    assert(declareBlock(s3b, "p2", oppUlt2.instanceId) === null, "Lv3: ブロックされる")

    // 38: Lv4 アタックステップに1回回復（同一ステップ2回目は不可、追加アタックステップで再び回復・F47-14）
    const s4 = game("s38-081-once-step")
    toAttackPhase(s4)
    const me4 = put(s4, "p1", C081, 3) // Lv4
    me4.isRested = true
    fireTrigger(s4, "p1", me4, "onAttack")
    assert(!me4.isRested, "アタックステップ1回目のアタック時で回復")
    me4.isRested = true
    fireTrigger(s4, "p1", me4, "onAttack")
    assert(me4.isRested, "同一アタックステップ2回目は回復しない")
    // 追加アタックステップに入ると attackStepSeq が進み再び回復できる
    toAttackPhase(s4)
    fireTrigger(s4, "p1", me4, "onAttack")
    assert(!me4.isRested, "追加アタックステップでは再び回復できる")
}

console.log("=== 39. BS47-X01-e1: 自分アタックステップ開始時にトラッシュ非ソウルコア回収＆皇獣召喚 ===")
{
    // 対話ありで召喚を承諾
    const s1 = game("s39-accept", true)
    const x01 = put(s1, "p1", CX01, 1)
    s1.players.p1.trashCores = 3
    s1.players.p1.soulCore = { zone: "trash" }
    s1.players.p1.hand = [KOJU]
    fireStepTriggers(s1, "attack")
    assert(x01.cores === 3, `非ソウルコア2個を回収して3個（現在${x01.cores}）`)
    assert(s1.players.p1.trashCores === 1 && s1.players.p1.soulCore.zone === "trash", "ソウルコア1個はトラッシュに残る")
    assert(s1.pendingChoice !== null, "皇獣召喚の選択待ちが出る")
    // 召喚を選ぶ
    if (s1.pendingChoice!.kind === "card") {
        handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 0 })
    } else if (s1.pendingChoice!.kind === "option") {
        handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    } else {
        handleAction(s1, "p1", { type: "resolveChoice", instanceId: s1.pendingChoice!.candidates[0]! })
    }
    let guard = 0
    while (s1.pendingChoice && guard < 10) {
        if (s1.pendingChoice.kind === "option") handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice.options![0]! })
        else handleAction(s1, "p1", { type: "resolveChoice" })
        guard++
    }
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === KOJU), "皇獣スピリットを召喚できた")

    // 対話ありで召喚を断る
    const s2 = game("s39-decline", true)
    put(s2, "p1", CX01, 1)
    s2.players.p1.trashCores = 2
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.hand = [KOJU]
    fireStepTriggers(s2, "attack")
    assert(s2.pendingChoice !== null, "召喚確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p1.hand.includes(KOJU), "断れば手札に残る")
}

console.log("=== 40. BS47-X01-e2: Lv2/3アタック時3体破壊＋次の相手エンドステップまでコスト5/7/9スピリット召喚不可（F47-2・Q7636/Q7637/Q7638） ===")
{
    const s = game("s40-x01-lock")
    s.phase = "attack"
    const x01 = put(s, "p1", CX01, 3) // Lv2 BP8000
    const foe1 = put(s, "p2", VANILLA, 1) // BP1000
    const foe2 = put(s, "p2", C035, 1) // BP4000（赤耐性なし）
    const foe3 = put(s, "p2", C076, 1) // Ultimate BP5000（耐性なし）
    const foeBig = put(s, "p2", C075, 4) // BP11000
    handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId })
    assert(!s.players.p2.field.spirits.includes(foe1) && !s.players.p2.field.spirits.includes(foe2), "BP8000以下の相手スピリット破壊")
    assert(!s.players.p2.field.ultimates.includes(foe3), "BP8000以下の相手アルティメットも破壊")
    assert(s.players.p2.field.spirits.includes(foeBig), "BP11000は残る")
    closeFlash(s)
    if (s.battle) takeLifeAndResolve(s, "p2")

    // 相手ターンへ移動（次の相手エンドステップまで有効）
    endTurn(s)
    assert(s.turnPlayer === "p2", "相手ターン")
    s.phase = "main"
    // コスト5スピリット（C044）・コスト9スピリット（C075）の通常召喚は不可
    assert(!canSummon(s, "p2", C044, "hand"), "コスト5スピリットは通常召喚できない")
    assert(!canSummon(s, "p2", C075, "hand"), "コスト9スピリットは通常召喚できない")
    // コスト3スピリット（C038）・コスト5アルティメット（C080）は召喚できる
    assert(canSummon(s, "p2", C038, "hand"), "コスト3スピリットは召喚できる")
    assert(canSummon(s, "p2", C080, "hand"), "コスト5アルティメットは召喚できる")
    // Q7636: バースト自身の召喚は例外で許可
    assert(canSummon(s, "p2", C044, "burst", false), "Q7636: バースト自身の召喚はコスト5でも許可")
    // Q7638: 手札耐性を持つコスト5スピリット（C035）は召喚できる
    assert(canSummon(s, "p2", C035, "hand"), "Q7638: 手札耐性のあるコスト5スピリットは召喚できる")
    // Q7637: 耐性スピリットの効果でも、手札の非耐性コスト5スピリットは召喚できない
    s.players.p2.hand = [C044]
    resolveAction(s, "p2", foeBig, { type: "summon", from: "hand", pick: { cardType: "spirit" } }, undefined, ["blue"], "spirit")
    assert(s.players.p2.hand.includes(C044), "Q7637: 効果召喚でも手札に耐性がなければコスト5スピリットは召喚できない")

    // 相手エンドステップ終了後は解除される
    endTurn(s)
    assert(s.turnPlayer === "p1", "相手エンドステップ終了後")
    assert(canSummon(s, "p2", C044, "hand"), "相手エンドステップ終了後はコスト5スピリット召喚可能")
}

console.log("すべてのチェックに合格しました 🎉（part2070）")
