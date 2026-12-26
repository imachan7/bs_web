// smoke パート2024（BS46-u05：F46-5・F46-6・F46-8・F46-11・F46-12・F46-13・F46-15・F46-18・F46-20・F46-22・F46-23 全12枚の検証）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonDenial } from "../../shared/rules/summonGate"
import { summonDenial as serverSummonDenial } from "../../server/src/logic/summonGate"
import { refreshBlocked } from "../../shared/rules/cantRefresh"

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const TSUME = "BS01-059" // シダフクロウ（緑・スピリット・コスト3・爪鳥）
const SILENT_WALL = "BS01-144" // サイレントウォール（白・マジック・コスト4・アタックステップ終了）
const LIFE_CHARGE = "BS01-126" // リザーブからライフにコア1個を置くマジック
const BRAVE_SUMMON = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・召喚時BP+2000）
const ANTARC = "BS30-054" // 究極なる女王アンターク（アルティメット）
const KOURIN_SPIRIT = "BS40-008" // 煌臨時効果を持つ赤スピリット
const TENREI = "BS44-051" // 天使ルルエル（黄・スピリット・天霊）
const SOJU_COST2 = "BS46-057" // 首長虎マフート（黄・スピリット・コスト2・想獣）

const BS46_018 = "BS46-018" // デスピュートン
const BS46_033 = "BS46-033" // 英雄獣ペイリトゥース
const BS46_043 = "BS46-043" // 神調査員 鋼鉄乙女010イオネ
const BS46_060 = "BS46-060" // ポーン・フォーン
const BS46_066 = "BS46-066" // 太陽の守護獣カルナック・フィンクス
const BS46_068 = "BS46-068" // ワイルド・マーリン・バッファロー
const BS46_069 = "BS46-069" // 神調査員エイルマー
const BS46_075 = "BS46-075" // 天空勇士アイビージャ
const BS46_077 = "BS46-077" // エジットの天使リナエル
const BS46_093 = "BS46-093" // リーフハイドパス
const BS46_RV001 = "BS46-RV001" // 調査員オッザニア
const BS46_X07 = "BS46-X07" // 天空神鳥ハロエリス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(TSUME).name === "シダフクロウ" && getCard(TSUME).family.includes("爪鳥"), "TSUME")
    assert(getCard(SILENT_WALL).name === "サイレントウォール" && getCard(SILENT_WALL).colors.includes("white"), "SILENT_WALL")
    assert(getCard(LIFE_CHARGE).type === "magic", "LIFE_CHARGE")
    assert(getCard(ANTARC).name === "究極なる女王アンターク" && getCard(ANTARC).type === "ultimate", "ANTARC")
    assert(getCard(TENREI).name === "天使ルルエル" && getCard(TENREI).family.includes("天霊"), "TENREI")
    assert(getCard(SOJU_COST2).name === "首長虎マフート" && getCard(SOJU_COST2).cost === 2 && getCard(SOJU_COST2).family.includes("想獣"), "SOJU_COST2")
    assert(getCard(BS46_018).name === "デスピュートン", "BS46-018")
    assert(getCard(BS46_033).name === "英雄獣ペイリトゥース", "BS46-033")
    assert(getCard(BS46_043).name === "神調査員 鋼鉄乙女010イオネ", "BS46-043")
    assert(getCard(BS46_060).name === "ポーン・フォーン", "BS46-060")
    assert(getCard(BS46_066).name === "太陽の守護獣カルナック・フィンクス", "BS46-066")
    assert(getCard(BS46_068).name === "ワイルド・マーリン・バッファロー", "BS46-068")
    assert(getCard(BS46_069).name === "神調査員エイルマー", "BS46-069")
    assert(getCard(BS46_075).name === "天空勇士アイビージャ", "BS46-075")
    assert(getCard(BS46_077).name === "エジットの天使リナエル", "BS46-077")
    assert(getCard(BS46_093).name === "リーフハイドパス", "BS46-093")
    assert(getCard(BS46_RV001).name === "調査員オッザニア", "BS46-RV001")
    assert(getCard(BS46_X07).name === "天空神鳥ハロエリス", "BS46-X07")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS46-018 デスピュートン（F46-8: trashNonSoulOneToLife + ownLifeLost uniqueByName） ===")
{
    // e1: 相手のアタックステップ中、相手の効果で自分のライフが減ったとき相手のライフ1をトラッシュへ（重複しない）
    const s = game("018-e1")
    s.turnPlayer = "p2"
    s.phase = "attack"
    putSpirit(s, "p1", BS46_018, 1)
    putSpirit(s, "p1", BS46_018, 1) // 2体いても重複しない
    const p2LifeBefore = s.players.p2.life
    const p2TrashBefore = s.players.p2.trashCores
    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.life === p2LifeBefore - 1, "018-e1: 相手ライフが1だけ減る（重複しない）")
    assert(s.players.p2.trashCores === p2TrashBefore + 1, "018-e1: 減ったコアが相手のトラッシュへ")

    // e2 動く: Lv2・ライフ4・トラッシュにソウルコア1+通常コア1 → 相手の効果で破壊時、通常コア1をライフへ置き疲労状態で残る
    const s2 = game("018-e2-ok")
    const sp = putSpirit(s2, "p1", BS46_018, 2) // Lv2
    s2.players.p1.life = 4
    s2.players.p1.trashCores = 2
    s2.players.p1.soulCore = { zone: "trash" }
    destroySpirit(s2, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.field.spirits.includes(sp), "018-e2: 通常コアをライフに置いてフィールドに残る")
    assert(sp.isRested === true, "018-e2: 疲労状態で残る")
    assert(s2.players.p1.life === 5, "018-e2: ライフが4→5")
    assert(s2.players.p1.trashCores === 1 && s2.players.p1.soulCore?.zone === "trash", "018-e2: ソウルコアはトラッシュに残る")

    // e2 動かない1: トラッシュにソウルコア1個のみ → 払えず破壊される
    const s3 = game("018-e2-soulonly")
    const sp3 = putSpirit(s3, "p1", BS46_018, 2)
    s3.players.p1.life = 4
    s3.players.p1.trashCores = 1
    s3.players.p1.soulCore = { zone: "trash" }
    destroySpirit(s3, "p1", sp3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s3.players.p1.field.spirits.includes(sp3), "018-e2: ソウルコアのみでは払えず破壊")
    assert(s3.players.p1.life === 4, "018-e2: ライフ変化なし")

    // e2 動かない2: ライフ5（4以下でない）→ 残らない
    const s4 = game("018-e2-life5")
    const sp4 = putSpirit(s4, "p1", BS46_018, 2)
    s4.players.p1.life = 5
    s4.players.p1.trashCores = 2
    s4.players.p1.soulCore = { zone: "reserve" }
    destroySpirit(s4, "p1", sp4.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s4.players.p1.field.spirits.includes(sp4), "018-e2: ライフ5では残らない")

    // e2 対話：払えるときだけ聞く（トラッシュがソウルコアだけなら聞かずに破壊される）
    for (const payable of [true, false]) {
        const s5 = game(`018-e2-ask-${payable}`)
        s5.interactiveTargets = true
        const sp5 = putSpirit(s5, "p1", BS46_018, 2)
        s5.players.p1.life = 4
        s5.players.p1.trashCores = payable ? 2 : 1
        s5.players.p1.soulCore = { zone: "trash" }
        resolveAction(s5, "p2", null, { type: "destroy", count: 1 }, sp5.instanceId, ["red"], "magic")
        assert((s5.pendingChoice?.pid === "p1") === payable, `018-e2 対話: 払える=${payable} のとき残すかを${payable ? "聞く" : "聞かない"} (${s5.pendingChoice?.pid} ${s5.pendingChoice?.kind})`)
        assert(payable || !s5.players.p1.field.spirits.includes(sp5), "018-e2 対話: 払えなければ破壊される")
    }
}

console.log("=== 2. BS46-033 英雄獣ペイリトゥース（F46-11: 相手ランダム手札→相手手元 + S7耐性） ===")
{
    // 動く: 相手手札がスピリット → 相手手元へ移動しボイドからコア2個を自身に置く
    const s = game("033-ok")
    s.players.p2.hand = [VANILLA]
    const sp = putSpirit(s, "p1", BS46_033, 1)
    fireSummonTrigger(s, "p1", sp)
    assert(s.players.p2.hand.length === 0 && s.players.p2.tegamoto.includes(VANILLA), "033-e2: 相手手札のスピリットが相手手元へ")
    assert(sp.cores === 3, "033-e2: スピリットだったのでボイドからコア+2")

    // 動かない1: 相手手札がマジック → 相手手元へ移動するがコアは増えない
    const s2 = game("033-magic")
    s2.players.p2.hand = [LIFE_CHARGE]
    const sp2 = putSpirit(s2, "p1", BS46_033, 1)
    fireSummonTrigger(s2, "p1", sp2)
    assert(s2.players.p2.hand.length === 0 && s2.players.p2.tegamoto.includes(LIFE_CHARGE), "033-e2: マジックも手元へは置かれる")
    assert(sp2.cores === 1, "033-e2: マジックだったのでコアは増えない")

    // 動かない2（S7耐性）: 相手手札が BS46-033 自身 → 効果を受けず手札に残り、コアも増えない
    const s3 = game("033-immune")
    s3.players.p2.hand = [BS46_033]
    const sp3 = putSpirit(s3, "p1", BS46_033, 1)
    fireSummonTrigger(s3, "p1", sp3)
    assert(s3.players.p2.hand.includes(BS46_033) && s3.players.p2.tegamoto.length === 0, "033-e1: 手札のBS46-033は相手の効果を受けず手札に残る")
    assert(sp3.cores === 1, "033-e1: 手元に置かれなかったのでコアは増えない")
}

console.log("=== 3. BS46-043 神調査員 鋼鉄乙女010イオネ（F46-15: 相手ライフへの非ソウルコア置き禁止 + 調査員残存） ===")
{
    // e1: 系統「調査員」の自スピリットが相手効果で破壊時、疲労状態で残る
    const s = game("043-e1")
    putSpirit(s, "p1", BS46_043, 1)
    const ally = putSpirit(s, "p1", BS46_069, 1) // 調査員
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.includes(ally) && ally.isRested === true, "043-e1: 調査員スピリットが疲労状態で残る")

    // e2 動く: Lv2 のイオネ＋別の調査員がいると、相手は効果でソウルコア以外をライフに置けない
    const s3 = game("043-e2-block")
    putSpirit(s3, "p1", BS46_043, 3) // Lv2
    putSpirit(s3, "p1", BS46_069, 1) // 別の調査員
    s3.players.p2.life = 3
    resolveAction(s3, "p2", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s3.players.p2.life === 3, "043-e2: ボイド→相手ライフが止まる")
    resolveAction(s3, "p2", null, { type: "placeCores", from: "reserve", to: "life", count: 1 })
    assert(s3.players.p2.life === 3, "043-e2: リザーブ→相手ライフ（gather経路）も止まる")

    // e2 動かない1: 自分側のライフ回復は止まらない
    s3.players.p1.life = 3
    resolveAction(s3, "p1", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s3.players.p1.life === 4, "043-e2: 自分のライフ回復は止まらない")

    // e2 動かない2: イオネ自身しかいない（excludeSelf）→ 止まらない
    const s4 = game("043-e2-selfonly")
    putSpirit(s4, "p1", BS46_043, 3) // Lv2 だが他に調査員/機人なし
    s4.players.p2.life = 3
    resolveAction(s4, "p2", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s4.players.p2.life === 4, "043-e2: 自身のみでは excludeSelf のため止まらない")
}

console.log("=== 4. BS46-060 ポーン・フォーン（F46-18: アクセル以外の効果を持たないスピリットのみアンブロ） ===")
{
    // 動く: アクセルのみ持つスピリット（BS46-060自身）が対象になってブロック不可になり、使用カードは手元へ
    const s = game("060-ok")
    const accelOnly = putSpirit(s, "p1", BS46_060, 1)
    const oppBlocker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BS46_060]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "060: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: accelOnly.instanceId }) === null, "060: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "060: 相手フラッシュパス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS46-060-e1" }) === null, "060: アクセル使用")
    assert(s.players.p1.tegamoto.includes(BS46_060), "060: 使用後に手元へ置かれる")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "060: フラッシュパス1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "060: フラッシュパス2")
    const blkErr = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(blkErr !== null, "060: アクセルのみ持つスピリットはブロックできない")

    // 動かない: アクセル以外の効果を持つスピリット（BS46-018）は対象にならずブロック可能
    const s2 = game("060-nonvanilla")
    const hasEff = putSpirit(s2, "p1", BS46_018, 1)
    const oppBlocker2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [BS46_060]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "060-ng: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: hasEff.instanceId }) === null, "060-ng: アタック宣言")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "060-ng: 相手フラッシュパス")
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS46-060-e1" }) === null, "060-ng: アクセル使用")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "060-ng: フラッシュパス1")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "060-ng: フラッシュパス2")
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppBlocker2.instanceId }) === null, "060-ng: 通常効果持ちはブロックできる")
}

console.log("=== 5. BS46-066 太陽の守護獣カルナック・フィンクス（F46-6: 煌臨時展開＆ドロー + 煌臨中Lv3アタックステップ終了不可） ===")
{
    // e1 & e2: 煌臨→手札のコスト2/4想獣を召喚し、召喚体数ぶんドロー
    const s0 = game("066-kourin")
    const host = putSpirit(s0, "p1", SOJU_COST2, 3)
    s0.players.p1.hand = [BS46_066, SOJU_COST2]
    s0.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s0, "p1", { type: "nextPhase" }) === null, "066-k: アタックステップへ")
    assert(handleAction(s0, "p1", { type: "attack", instanceId: host.instanceId }) === null, "066-k: アタック宣言")
    assert(handleAction(s0, "p2", { type: "pass" }) === null, "066-k: 相手フラッシュパス")
    assert(handleAction(s0, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "066-e1: 煌臨")
    assert(s0.players.p1.field.spirits.length === 2, "066-e2: 手札のコスト2想獣を召喚")
    assert(s0.players.p1.hand.length === 1, "066-e2: 召喚した1体ぶん1ドロー")

    // e3 動く: 煌臨中Lv3の想獣アタック中は相手のサイレントウォールで終了できない
    s0.players.p2.hand = [SILENT_WALL]
    assert(handleAction(s0, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "066-e3: 相手サイレントウォール使用")
    assert(!s0.endAttackStepAfterBattle, "066-e3: 煌臨中Lv3なので終了フラグが立たない")

    // e3 動かない: 非煌臨中ならサイレントウォールで終了フラグが立つ
    const s2 = game("066-nokourin")
    const plain = putSpirit(s2, "p1", BS46_066, 3)
    s2.players.p2.hand = [SILENT_WALL]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "066-ng: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "066-ng: アタック宣言")
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "066-ng: 相手サイレントウォール使用")
    assert(s2.endAttackStepAfterBattle === true, "066-ng: 非煌臨なら終了フラグが立つ")
}

console.log("=== 6. BS46-068 ワイルド・マーリン・バッファロー（F46-22: ブレイヴ召喚時・スピリット煌臨時封じ + デッキ破棄0枚で残る） ===")
{
    // e1: ブレイヴの召喚時効果封じ
    const s = game("068-e1")
    putSpirit(s, "p1", BS46_068, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const baseBp = effectiveBp(s, "p2", oppSp)
    const br = putSpirit(s, "p2", BRAVE_SUMMON, 1)
    fireSummonTrigger(s, "p2", br)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", oppSp) === baseBp, "068-e1: バッファローがいるとブレイヴ召喚時BP+2000が発揮されない")

    // e2: スピリットの煌臨時効果封じ
    const s2 = game("068-e2")
    putSpirit(s2, "p1", BS46_068, 1)
    const p1Host = putSpirit(s2, "p1", VANILLA, 1)
    const p1Brave = createInstance(BRAVE_SUMMON, s2.turn, 0)
    s2.players.p1.field.combinedBraves.push(p1Brave)
    p1Host.braveRefs = [{ slot: "single", instanceId: p1Brave.instanceId }]
    const p2Host = putSpirit(s2, "p2", BS46_033, 1) // コスト4
    s2.players.p2.hand = [KOURIN_SPIRIT]
    s2.players.p2.soulCore = { zone: "reserve" }
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    assert(handleAction(s2, "p2", { type: "attack", instanceId: p2Host.instanceId }) === null, "068-e2: 相手アタック")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "068-e2: p1フラッシュパス")
    assert(handleAction(s2, "p2", { type: "kourin", handIndex: 0, targetInstanceId: p2Host.instanceId }) === null, "068-e2: 相手煌臨")
    assert(s2.players.p1.field.combinedBraves.length === 1, "068-e2: バッファローがいると煌臨時ブレイヴ破壊が発揮されない")

    // e3: Lv2相手による破壊時、相手デッキ0枚なら破棄0枚でフィールドに残る／6枚以上なら破壊される
    const s3 = game("068-e3-remain")
    const buf = putSpirit(s3, "p1", BS46_068, 3) // Lv2
    s3.players.p2.deck = []
    destroySpirit(s3, "p1", buf.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s3.players.p1.field.spirits.includes(buf), "068-e3: 相手デッキ0枚なら破棄0枚で同じ状態で残る")

    const s4 = game("068-e3-mill")
    const buf4 = putSpirit(s4, "p1", BS46_068, 3)
    const deckBefore = s4.players.p2.deck.length
    destroySpirit(s4, "p1", buf4.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s4.players.p2.deck.length === deckBefore - 6, "068-e3: 相手デッキを6枚破棄")
    assert(!s4.players.p1.field.spirits.includes(buf4), "068-e3: 破棄できたので破壊される")
}

console.log("=== 7. BS46-069 神調査員エイルマー（F46-23: 白マジック禁止 + F46-5: アンターク参照ブロックコスト） ===")
{
    // e1 & e2 動く: アンターク（アルティメット）がいるときLv2アタックで白マジック禁止＋ブロックコスト1
    const s = game("069-ok")
    const eil = putSpirit(s, "p1", BS46_069, 4) // Lv2
    putUltimate(s, "p1", ANTARC, 1)
    const oppBlk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [SILENT_WALL]
    s.players.p2.reserve = 0
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "069: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: eil.instanceId }) === null, "069: アタック宣言")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "069-e1: 白マジック使用不可")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "069: フラッシュパス1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "069: フラッシュパス2")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppBlk.instanceId }) !== null, "069-e2: アンタークあり・リザーブ0ではブロック不可")

    // e2 動かない: アンタークがいなければリザーブ0でもブロック可能
    const s2 = game("069-noantarc")
    const eil2 = putSpirit(s2, "p1", BS46_069, 4) // Lv2
    const oppBlk2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.reserve = 0
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "069-ng: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: eil2.instanceId }) === null, "069-ng: アタック宣言")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "069-ng: フラッシュパス1")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "069-ng: フラッシュパス2")
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppBlk2.instanceId }) === null, "069-ng: アンタークなしならリザーブ0でブロック可")
}

console.log("=== 8. BS46-075 天空勇士アイビージャ（F46-12: オープン時召喚条件無視 + 召喚時コア＆回復 + アタック時回復） ===")
{
    // e1: 緑スピリット0体でも revealed からは召喚可／hand・tegamoto からは召喚不可
    const s = game("075-e1")
    assert(summonDenial(s, { pid: "p1", cardId: BS46_075, from: "revealed", cause: "effect" }) === null, "075-e1: オープンからは緑スピリット無しで召喚可")
    assert(serverSummonDenial(s, { pid: "p1", cardId: BS46_075, from: "revealed", cause: "effect" }) === null, "075-e1: オープンからは緑スピリット無しで召喚可（サーバーの判定）")
    assert(serverSummonDenial(s, { pid: "p1", cardId: BS46_075, from: "hand", cause: "normal" }) !== null, "075-e1: 手札からは召喚不可（サーバーの判定）")
    assert(summonDenial(s, { pid: "p1", cardId: BS46_075, from: "hand", cause: "normal" }) !== null, "075-e1: 手札からは緑スピリット無しで召喚不可")
    assert(summonDenial(s, { pid: "p1", cardId: BS46_075, from: "tegamoto", cause: "normal" }) !== null, "075-e1: 手元からは緑スピリット無しで召喚不可")

    // e2: 召喚時にスピリットへコアを置いたら爪鳥1体を回復（アルティメットに置いたら回復しない）
    const s2 = game("075-e2-ok", true)
    const tsume = putSpirit(s2, "p1", TSUME, 1)
    tsume.isRested = true
    const ult = putUltimate(s2, "p1", BS46_075, 1)
    fireSummonTrigger(s2, "p1", ult)
    assert(s2.pendingChoice !== null, "075-e2: コアを置く先の選択待ちが出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: tsume.instanceId }) === null, "075-e2: スピリットを選択")
    if (s2.pendingChoice !== null) {
        assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: tsume.instanceId }) === null, "075-e2: 回復させる爪鳥を選択")
    }
    assert(tsume.cores === 2 && Boolean(tsume.isRested) === false, "075-e2: スピリットにコアを置いて爪鳥を回復")

    const s3 = game("075-e2-ultonly")
    const ult3 = putUltimate(s3, "p1", BS46_075, 1)
    ult3.isRested = true
    fireSummonTrigger(s3, "p1", ult3)
    assert(ult3.cores === 2 && ult3.isRested === true, "075-e2: アルティメットに置いたときは回復しない")

    // e3: Lv4アタック時、相手の疲労スピリット1体を手札に戻すことで回復（ターン1回）
    const s4 = game("075-e3-ok")
    const ult4 = putUltimate(s4, "p1", BS46_075, 3) // Lv4
    const oppRested = putSpirit(s4, "p2", VANILLA, 1)
    oppRested.isRested = true
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "075-e3: アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: ult4.instanceId }) === null, "075-e3: アタック宣言")
    assert(s4.players.p2.field.spirits.length === 0 && s4.players.p2.hand.includes(VANILLA), "075-e3: 相手疲労スピリットを手札へ戻す")
    assert(ult4.isRested === false, "075-e3: このアルティメットが回復")
}

console.log("=== 9. BS46-077 エジットの天使リナエル（F46-20: 発生源自身が手札に戻るときだけライフ+1） ===")
{
    // 動く: リナエル自身が相手効果で破壊→手札に戻り、ライフ+1
    const s = game("077-self")
    const rina = putUltimate(s, "p1", BS46_077, 1)
    const lifeBefore = s.players.p1.life
    destroySpirit(s, "p1", rina.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(BS46_077), "077-e1: リナエルが手札に戻る")
    assert(s.players.p1.life === lifeBefore + 1, "077-e1: 自身が戻ったのでライフ+1")

    // 動かない: 他の天霊スピリットが相手効果で破壊→手札には戻るが、ライフは増えない
    const s2 = game("077-other")
    putUltimate(s2, "p1", BS46_077, 1)
    const ally = putSpirit(s2, "p1", TENREI, 1)
    const lifeBefore2 = s2.players.p1.life
    destroySpirit(s2, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.hand.includes(TENREI), "077-e1: 他の天霊も手札には戻る")
    assert(s2.players.p1.life === lifeBefore2, "077-e1: 他の天霊が戻ったときはライフは増えない")
}

console.log("=== 10. BS46-093 リーフハイドパス（F46-13: 重疲労させたときだけ爪鳥1体回復／対話選択含む） ===")
{
    // 動く（非対話）: 相手スピリットを重疲労させ、自分の爪鳥を回復
    const s = game("093-ok")
    const tsume = putSpirit(s, "p1", TSUME, 1)
    tsume.isRested = true
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BS46_093]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "093: アタックステップへ")
    const att = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "093: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "093: 相手フラッシュパス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "093: リーフハイドパス使用")
    assert(opp1.heavyRested === true, "093-e1: 相手スピリットが重疲労")
    assert(Boolean(tsume.isRested) === false, "093-e1: 重疲労させたので爪鳥が回復")

    // 動く（対話選択）: interactiveTargets=true で3体を順に選んでも lastTargets が引き継がれ回復する
    const si = game("093-interactive", true)
    const tsumeI = putSpirit(si, "p1", TSUME, 1)
    tsumeI.isRested = true
    const oppA = putSpirit(si, "p2", VANILLA, 1)
    const oppB = putSpirit(si, "p2", VANILLA, 1)
    const oppC = putSpirit(si, "p2", VANILLA, 1)
    const oppD = putSpirit(si, "p2", VANILLA, 1)
    si.players.p1.hand = [BS46_093]
    assert(handleAction(si, "p1", { type: "nextPhase" }) === null, "093i: アタックステップへ")
    const attI = putSpirit(si, "p1", VANILLA, 1)
    assert(handleAction(si, "p1", { type: "attack", instanceId: attI.instanceId }) === null, "093i: アタック宣言")
    assert(handleAction(si, "p2", { type: "pass" }) === null, "093i: 相手フラッシュパス")
    assert(handleAction(si, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "093i: リーフハイドパス使用")
    for (const target of [oppA, oppB, oppC]) {
        assert(si.pendingChoice !== null, "093i: 対象選択待ちが出る")
        assert(handleAction(si, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "093i: 対象を選択")
    }
    assert([oppA, oppB, oppC].every((o) => o.heavyRested === true) && oppD.heavyRested !== true, "093i: 選んだ3体だけ重疲労")
    assert(Boolean(tsumeI.isRested) === false, "093i: 対話選択後も爪鳥が回復")

    // 動かない: 相手フィールドに重疲労できる対象がいない → 爪鳥は回復しない
    const s2 = game("093-none")
    const tsume2 = putSpirit(s2, "p1", TSUME, 1)
    tsume2.isRested = true
    s2.players.p1.hand = [BS46_093]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "093-ng: アタックステップへ")
    const att2 = putSpirit(s2, "p1", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: att2.instanceId }) === null, "093-ng: アタック宣言")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "093-ng: 相手フラッシュパス")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "093-ng: リーフハイドパス使用")
    assert(tsume2.isRested === true, "093-ng: 重疲労させていないので爪鳥は回復しない")
}

console.log("=== 11. BS46-RV001 調査員オッザニア（F46-5 + F46-6） ===")
{
    // e1 & e2 動く: 手札4枚以下＋アンタークあり → BP+3000・1ドロー・サイレントウォールで終了不可
    const s = game("rv001-ok")
    const oz = putSpirit(s, "p1", BS46_RV001, 3) // Lv2
    putUltimate(s, "p1", ANTARC, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    s.players.p2.hand = [SILENT_WALL]
    const bpBefore = effectiveBp(s, "p1", oz)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "rv001: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: oz.instanceId }) === null, "rv001: アタック宣言")
    assert(effectiveBp(s, "p1", oz) === bpBefore + 3000, "rv001-e1: BP+3000")
    assert(s.players.p1.hand.length === 5, "rv001-e1: 手札4枚以下なので1ドロー")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "rv001: サイレントウォール使用")
    assert(!s.endAttackStepAfterBattle, "rv001-e2: アンタークありなら終了フラグが立たない")

    // e2 動かない: アンタークなし → サイレントウォールで終了フラグが立つ
    const s2 = game("rv001-noantarc")
    const oz2 = putSpirit(s2, "p1", BS46_RV001, 3)
    s2.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚
    s2.players.p2.hand = [SILENT_WALL]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "rv001-ng: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: oz2.instanceId }) === null, "rv001-ng: アタック宣言")
    assert(s2.players.p1.hand.length === 5, "rv001-ng: 手札5枚なのでドローしない")
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "rv001-ng: サイレントウォール使用")
    assert(s2.endAttackStepAfterBattle === true, "rv001-ng: アンタークなしなら終了フラグが立つ")
}

console.log("=== 12. BS46-X07 天空神鳥ハロエリス（F46-12 + 召喚/アタック時重疲労 + バトル終了時回復 + Lv4重疲労ロック） ===")
{
    // e1: オープン時召喚条件無視
    const s = game("x07-e1")
    assert(summonDenial(s, { pid: "p1", cardId: BS46_X07, from: "revealed", cause: "effect" }) === null, "x07-e1: オープンからは緑スピリット無しで召喚可")
    assert(serverSummonDenial(s, { pid: "p1", cardId: BS46_X07, from: "revealed", cause: "effect" }) === null, "x07-e1: オープンからは緑スピリット無しで召喚可（サーバーの判定）")
    assert(serverSummonDenial(s, { pid: "p1", cardId: BS46_X07, from: "hand", cause: "normal" }) !== null, "x07-e1: 手札からは召喚不可（サーバーの判定）")
    assert(summonDenial(s, { pid: "p1", cardId: BS46_X07, from: "hand", cause: "normal" }) !== null, "x07-e1: 手札からは緑スピリット無しで召喚不可")

    // e2〜e6: 召喚時重疲労 → アタック時重疲労 → Lv4で回復不可＆効果発揮不可 → バトル終了時ターン1回回復
    const s2 = game("x07-full")
    const halo = putUltimate(s2, "p1", BS46_X07, 3) // Lv4
    const opp1 = putSpirit(s2, "p2", BS46_018, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    fireSummonTrigger(s2, "p1", halo)
    assert(opp1.heavyRested === true || opp2.heavyRested === true, "x07-e2: 召喚時に相手1体を重疲労")
    refreshLevelAsOverrides(s2)
    const heavyOpp = opp1.heavyRested ? opp1 : opp2
    assert(refreshBlocked(s2, "p2", heavyOpp, "magic") === true, "x07-e5: 重疲労中の相手スピリットは回復不可")
    assert(heavyOpp.effectsDisabledContinuous === true, "x07-e6: 重疲労中の相手スピリットは効果発揮不可")

    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "x07: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: halo.instanceId }) === null, "x07: アタック宣言")
    assert(opp1.heavyRested === true && opp2.heavyRested === true, "x07-e3: アタック時にもう1体も重疲労")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "x07: フラッシュパス1")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "x07: フラッシュパス2")
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "x07: ライフで受ける")
    assert(halo.isRested === false, "x07-e4: バトル終了時に回復（1回目）")

    // 2回目のバトル終了時はターン1回のため回復しない
    assert(handleAction(s2, "p1", { type: "attack", instanceId: halo.instanceId }) === null, "x07: 2回目アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "x07: フラッシュパス1(2)")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "x07: フラッシュパス2(2)")
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "x07: ライフで受ける(2)")
    assert(halo.isRested === true, "x07-e4: 2回目のバトル終了時は回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part2024）")
