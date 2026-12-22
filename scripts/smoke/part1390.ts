// smoke パート1390（BS32 u01：N1 起導・Sバースト／F1 destroyBpThresholdBonus 拡張／F2 onlyColor。#1184）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    giveTimedToPlayer,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { CARD_DB } from "../../server/src/logic/GameState"
import { activateBurstCard } from "../../server/src/logic/keywords/burst"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const NORMAL_BURST = "BSC17-X01" // 赤の通常バースト（Sバーストではない）
const TEST_SBURST = "TEST-BS32-SBURST"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS32-004").name === "虎の子タイガ" && getCard("BS32-004").type === "spirit", "004は虎の子タイガ")
    assert(getCard("BS32-005").name === "剣武龍ムラマサ・ドラゴン", "005は剣武龍ムラマサ・ドラゴン")
    assert(getCard("BS32-007").effects.some((e) => e.kind === "burst" && e.sBurst === true), "007はSバースト")
    assert(getCard("BS32-CP01").colors.length === 6, "CP01は6色")
    assert(!getCard(NORMAL_BURST).effects.some((e) => e.kind === "burst" && e.sBurst === true), "BSC17-X01は通常のバースト")
    assert(getCard("BS16-061").name === "暗雲射す鬼ヶ島" && getCard("BS16-061").type === "nexus", "BS16-061は暗雲射す鬼ヶ島")
    assert(getCard("X13-17").name === "六楯の皇帝ケイ", "X13-17は六楯の皇帝ケイ")
    // 場面用のSバースト：「起導で発動していたら1枚ドロー。その後1枚ドロー」
    const base = getCard("BS32-CP01")
    CARD_DB.set(TEST_SBURST, {
        ...base,
        cardId: TEST_SBURST,
        name: "場面用Sバースト",
        effects: [
            {
                id: "TEST-BS32-SBURST-e1",
                kind: "burst",
                event: "ownLifeDamaged",
                sBurst: true,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "if", cond: { burstActivatedVia: "kido" }, then: { type: "draw", count: 1 } },
                        { type: "draw", count: 1 },
                    ],
                },
            } as never,
        ],
    })
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = interactive
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
    return inst
}
function setBurst(s: GameState, pid: PlayerId, cardId: string): void {
    s.players[pid].burst = cardId
    s.players[pid].burstSet = true
}
const answer = (s: GameState, option: string): void => {
    assert(s.pendingChoice?.options?.includes(option) === true, `「${option}」を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    assert(act(s, "p1", { type: "resolveChoice", option }) === null, `「${option}」を選ぶ`)
}
const onField = (s: GameState, pid: PlayerId, cardId: string): boolean =>
    s.players[pid].field.spirits.some((sp) => sp.cardId === cardId)

console.log("=== N1①④ 動く：起導で赤のSバーストを発動する（6色のCP01も赤） ===")
{
    const s = game("1390-kido-ok")
    const me = put(s, "p1", "BS32-004", 2, true) // Lv2（コア3個のうち1個がソウルコア）
    put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", "BS32-CP01")
    const hand = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    answer(s, "発動する")
    answerCoreLevel(s, "p1")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュへ")
    assert(onField(s, "p1", "BS32-CP01"), "CP01がバーストから召喚された")
    assert(s.players.p1.hand.length === hand + 2, "004-1とCP01-1で2枚引いた")
}
console.log("=== N1① 動かない：通常のバースト・手札のSバーストでは起導の確認が出ない ===")
{
    const s = game("1390-kido-normal")
    const me = put(s, "p1", "BS32-004", 2, true)
    put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", NORMAL_BURST)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    assert(!s.pendingChoice, "通常のバーストでは確認が出ない")
    const s2 = game("1390-kido-hand")
    const me2 = put(s2, "p1", "BS32-004", 2, true)
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = ["BS32-CP01"]
    assert(act(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "アタックする")
    assert(!s2.pendingChoice, "手札のSバーストでは確認が出ない（Q950）")
}
console.log("=== N1② 起導で発動したときだけ「起導で発動していたら」が起きる ===")
{
    const s = game("1390-via-kido")
    const me = put(s, "p1", "BS32-008", 1, true) // Lv1でも起導できる
    put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", TEST_SBURST)
    const hand = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    answer(s, "発動する")
    assert(s.players.p1.hand.length === hand + 2, "起導経由では条件部分も後続も起きて2枚引く")
    const s2 = game("1390-via-normal")
    setBurst(s2, "p1", TEST_SBURST)
    const hand2 = s2.players.p1.hand.length
    assert(activateBurstCard(s2, "p1", TEST_SBURST, "set", true), "起導でない条件無視発動")
    assert(s2.players.p1.hand.length === hand2 + 1, "通常経由では条件部分は起きず後続だけ起きて1枚引く（Q453）")
}
console.log("=== N1③ 消滅したら後続は落ちる（対話なし：runThen の経路） ===")
{
    const s = game("1390-then-vanish-auto", false)
    const me = put(s, "p1", "BS32-005", 0, true) // ソウルコアだけ。置くと消滅する
    put(s, "p2", "BS32-005", 1) // BP4000。007-1の破壊対象
    setBurst(s, "p1", "BS32-007")
    s.players.p1.hand = [NORMAL_BURST]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    assert(!onField(s, "p1", "BS32-005"), "005は消滅した")
    assert(onField(s, "p1", "BS32-007"), "バースト自体は発動して007が召喚された（Q952）")
    assert(s.players.p1.hand.includes(NORMAL_BURST) && s.players.p1.burst === null, "後続のセットは起きない")
}
console.log("=== N1③ 消滅したら後続は落ちる（対話あり：再開フレームの経路） ===")
{
    const s = game("1390-then-vanish-interactive")
    const me = put(s, "p1", "BS32-005", 0, true)
    const target = put(s, "p2", "BS32-005", 1)
    put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", "BS32-007")
    s.players.p1.hand = [NORMAL_BURST]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    answer(s, "発動する")
    // バースト解決中の破壊対象の選択待ち
    assert(s.pendingChoice?.candidates?.includes(target.instanceId) === true, "破壊対象の選択待ちが挟まる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "破壊対象を選ぶ")
    answerCoreLevel(s, "p1")
    assert(onField(s, "p1", "BS32-007"), "007が召喚された")
    assert(s.players.p1.hand.includes(NORMAL_BURST) && s.players.p1.burst === null, "後続のセットは起きない")
    assert(!s.pendingChoice, "選択待ちは残らない")
}
console.log("=== N1③ 消滅したら後続は落ちる（対話ありだがバースト解決に選択待ちなし：runThen の経路） ===")
{
    const s = game("1390-then-vanish-runthen")
    const me = put(s, "p1", "BS32-005", 0, true)
    put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", TEST_SBURST)
    s.players.p1.hand = [NORMAL_BURST]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    answer(s, "発動する")
    assert(!onField(s, "p1", "BS32-005"), "005は消滅した")
    assert(!s.pendingChoice, "後続のセットの選択待ちが出ない")
    assert(s.players.p1.hand.includes(NORMAL_BURST) && s.players.p1.burst === null, "後続のセットは起きない")
}
console.log("=== N1③ 消滅しなければ後続でセットできる ===")
{
    const s = game("1390-then-ok")
    const me = put(s, "p1", "BS32-005", 1, true)
    put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", "BS32-CP01")
    s.players.p1.hand = [NORMAL_BURST]
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    answer(s, "発動する")
    answerCoreLevel(s, "p1")
    if (s.pendingChoice?.options?.includes("発動する")) answer(s, "発動する")
    if (s.pendingChoice?.cardIndices?.length) {
        const idx = s.players.p1.hand.indexOf(NORMAL_BURST)
        assert(act(s, "p1", { type: "resolveChoice", cardIndex: idx }) === null, "セットするカードを選ぶ")
    }
    assert(onField(s, "p1", "BS32-005") && onField(s, "p1", "BS32-CP01"), "005もCP01も場にいる")
    assert(s.players.p1.burst === NORMAL_BURST, "手札のバースト効果を持つカードをセットした")
}
console.log("=== N1④ 発動できない状態では払えない（X13-17 の pay） ===")
{
    const s = game("1390-pay-blocked")
    const me = put(s, "p1", "X13-17", 3)
    put(s, "p1", "BS32-005", 1)
    setBurst(s, "p1", "BS14-091")
    giveTimedToPlayer(s, "p1", { type: "playerRule", rule: { type: "noBurstActivation" } }, "turn")
    const e3 = getCard("X13-17").effects.find((e) => e.id === "X13-17-e3")!
    resolveAction(s, "p1", me, (e3 as unknown as { action: never }).action, undefined, ["red", "purple", "green", "white", "yellow", "blue"], "spirit")
    assert(!s.pendingChoice, "バーストを発動できないので払う確認が出ない")
    assert(onField(s, "p1", "BS32-005"), "コストのスピリットも戻っていない")
    const s2 = game("1390-pay-ok")
    const me2 = put(s2, "p1", "X13-17", 3)
    put(s2, "p1", "BS32-005", 1)
    setBurst(s2, "p1", "BS14-091")
    resolveAction(s2, "p1", me2, (e3 as unknown as { action: never }).action, undefined, ["red", "purple", "green", "white", "yellow", "blue"], "spirit")
    assert(s2.pendingChoice !== null, "発動できる状態では払う確認が出る")
}
console.log("=== CP01-2 Sバーストの分に通常のバーストは選べない ===")
{
    const s = game("1390-cp01-search", false)
    const me = put(s, "p1", "BS32-CP01", 1)
    s.players.p1.deck = [NORMAL_BURST, "BS32-007", "BS32-004", VANILLA, VANILLA, ...s.players.p1.deck]
    const e2 = getCard("BS32-CP01").effects.find((e) => e.id === "BS32-CP01-e2")!
    resolveAction(s, "p1", me, (e2 as unknown as { action: never }).action, undefined, ["red"], "spirit")
    assert(s.players.p1.hand.includes("BS32-007"), "Sバーストを手札に加えた")
    assert(s.players.p1.hand.includes("BS32-004"), "起導者のスピリットを手札に加えた")
    assert(!s.players.p1.hand.includes(NORMAL_BURST) && s.players.p1.trashCards.includes(NORMAL_BURST), "通常のバーストは残って破棄された")
}
console.log("=== F1 007-2：ソウルコアありLv2でスピリットの上限に乗る／なし・Lv1・マジック・数値でない上限には乗らない ===")
{
    // 通常マジックは self=null＋マジックカードの sourceCardId で解く。スピリットの個体を self にして
    // srcType だけ "magic" にすると、発生源カードがそのスピリットになり「スピリットカードをマジックとして
    // 使った効果」になってしまう（Q5438 でスピリットの効果でもあるため上限に乗るのが正しい）
    const destroy3000 = (s: GameState, srcType: "spirit" | "magic", sourceCardId?: string): void =>
        resolveAction(
            s,
            "p1",
            srcType === "magic" ? null : (s.players.p1.field.spirits[0] ?? null),
            { type: "destroy", count: 1, filter: { maxBp: 3000 } },
            undefined,
            ["red"],
            srcType,
            undefined,
            undefined,
            srcType === "magic" ? (sourceCardId ?? "BS01-117") : sourceCardId,
        )
    const s = game("1390-f1-ok", false)
    put(s, "p1", "BS32-007", 2, true) // Lv2
    put(s, "p2", "BS32-007", 3) // BP8000
    destroy3000(s, "spirit")
    assert(!onField(s, "p2", "BS32-007"), "上限3000+5000でBP8000を破壊できる")
    const s2 = game("1390-f1-nosoul", false)
    put(s2, "p1", "BS32-007", 3) // Lv2だがソウルコアなし
    put(s2, "p2", "BS32-007", 3)
    destroy3000(s2, "spirit")
    assert(onField(s2, "p2", "BS32-007"), "ソウルコアが無ければ上がらない")
    const s3 = game("1390-f1-lv1", false)
    put(s3, "p1", "BS32-007", 0, true) // Lv1
    put(s3, "p2", "BS32-007", 3)
    destroy3000(s3, "spirit")
    assert(onField(s3, "p2", "BS32-007"), "Lv1では上がらない")
    const s4 = game("1390-f1-magic", false)
    put(s4, "p1", "BS32-007", 2, true)
    put(s4, "p2", "BS32-007", 3)
    destroy3000(s4, "magic")
    assert(onField(s4, "p2", "BS32-007"), "通常マジックの破壊効果には乗らない")
    const s5 = game("1390-f1-spirit-as-magic", false)
    put(s5, "p1", "BS32-007", 2, true)
    put(s5, "p2", "BS32-007", 3)
    destroy3000(s5, "magic", VANILLA) // スピリットカードをマジックとして使った効果
    assert(!onField(s5, "p2", "BS32-007"), "スピリットカードをマジックとして使った破壊効果には乗る（Q5438）")
}
console.log("=== F1 すべて破壊とBP合計予算にも乗る ===")
{
    const s = game("1390-f1-all", false)
    put(s, "p1", "BS32-007", 2, true)
    put(s, "p2", "BS32-007", 3) // BP8000
    resolveAction(s, "p1", s.players.p1.field.spirits[0]!, { type: "destroy", count: 1, all: true, filter: { maxBp: 3000 } }, undefined, ["red"], "spirit")
    assert(!onField(s, "p2", "BS32-007"), "すべて破壊の上限3000+5000でBP8000を破壊できる")
    const s2 = game("1390-f1-budget", false)
    put(s2, "p1", "BS32-007", 2, true)
    put(s2, "p2", "BS32-X01", 4) // BP15000
    put(s2, "p2", "BS32-007", 3) // BP8000。合計23000は予算20000+5000に収まる
    resolveAction(s2, "p1", s2.players.p1.field.spirits[0]!, { type: "destroy", count: "any", budget: { by: "bp", amount: 20000 } }, undefined, ["red"], "spirit")
    assert(s2.players.p2.field.spirits.length === 0, "BP合計予算20000+5000で合計23000を破壊できる")
}
console.log("=== F1 BS16-061：BP合計予算に乗る（Q22378）。2つで7000（Q22381） ===")
{
    const s = game("1390-f1-061-1", false)
    put(s, "p1", "BS16-061", 1)
    put(s, "p2", "BS32-005", 3) // BP6000
    resolveAction(s, "p1", null, { type: "destroy", count: "any", filter: { maxBp: 5000 }, budget: { by: "bp", amount: 5000 } }, undefined, ["red"], "magic")
    assert(!onField(s, "p2", "BS32-005"), "予算5000+1000でBP6000を破壊できる")
    const s2 = game("1390-f1-061-2", false)
    put(s2, "p1", "BS16-061", 1)
    put(s2, "p1", "BS16-061", 1)
    put(s2, "p2", "BS32-005", 3) // BP6000
    put(s2, "p2", VANILLA, 1) // BP1000。合計7000
    resolveAction(s2, "p1", null, { type: "destroy", count: "any", filter: { maxBp: 5000 }, budget: { by: "bp", amount: 5000 } }, undefined, ["red"], "magic")
    assert(s2.players.p2.field.spirits.length === 0, "2つで予算7000になり合計7000を破壊できる")
}
console.log("=== F2 056-3：赤1色のスピリットに置いて主君を回復する／赤以外のブレイヴ合体しか置き先が無ければ発揮しない ===")
{
    const setup = (seed: string, purpleHost: boolean): { s: GameState; host: CardInstance } => {
        const s = game(seed)
        moveSoulCore(s.players.p1, { zone: "trash" })
        // 肯定：赤1色の主君に合体。否定：紫のスピリットに合体し、主君にも紫のブレイヴが合体していて
        // 赤1色のスピリットが場にいない（回復先の主君自体はいる）
        const host = put(s, "p1", purpleHost ? "BS01-042" : "BS32-X01", 1)
        attachBrave(s, "p1", host, createInstance("BS32-056", s.turn, 0))
        if (purpleHost) {
            const lord = put(s, "p1", "BS32-X01", 1)
            attachBrave(s, "p1", lord, createInstance("BS10-065", s.turn, 0))
            lord.isRested = true
        }
        refreshLevelAsOverrides(s)
        put(s, "p2", VANILLA, 1)
        return { s, host }
    }
    const { s, host } = setup("1390-f2-ok", false)
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタックする")
    assert(act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "pass" }) === null, "フラッシュをパスする")
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
    answer(s, "発動する")
    assert(s.players.p1.soulCore?.zone === "instance", "トラッシュのソウルコアを赤1色のスピリットに置いた")
    assert(host.isRested !== true, "系統「主君」のスピリットが回復した")
    const { s: s2, host: host2 } = setup("1390-f2-ng", true)
    assert(act(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "アタックする")
    assert(act(s2, "p2", { type: "pass" }) === null && act(s2, "p1", { type: "pass" }) === null, "フラッシュをパスする")
    assert(act(s2, "p2", { type: "takeLife" }) === null, "相手がライフで受ける")
    assert(!s2.pendingChoice, "赤以外のブレイヴが合体したスピリットしか置き先が無ければ確認が出ない（Q20554）")
    assert(s2.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュのまま")
}

console.log("すべてのチェックに合格しました 🎉（part1390）")
