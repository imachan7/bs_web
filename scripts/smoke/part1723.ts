// smoke パート1723（BS39 u03：BS39-002・003・004・005・009 と部品 F1・F2・N1）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instColors, instanceSymbolCount, instanceSymbolUnits } from "../../shared/rules"
import { attachBrave } from "../../server/src/logic/brave"

const C002 = "BS39-002" // 丙の整備士メンテナンスドンキー（赤・コスト3）
const C003 = "BS39-003" // 庚午獣ハイレオン（赤・コスト4）
const C004 = "BS39-004" // シューティングゼブラー（赤・コスト4）
const C005 = "BS39-005" // 甲寅獣マッハ・ティーガ（赤・コスト4）
const C009 = "BS39-009" // 戊の三馬神ゴドルフィン（赤・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BRAVE_IMAJIN = "BS39-049" // 赤魔神（赤・ブレイヴ・異魔神）
const NORMAL_BRAVE = "BS10-062" // 砲竜バル・ガンナー（赤・通常ブレイヴ・合体条件コスト3以上）
const SHINOU = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・スピリット・神皇）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const LIFE_BURST = "SD06-016" // 絶甲氷盾（白・マジック・ライフ減少後バースト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C002).name === "丙の整備士メンテナンスドンキー" && getCard(C002).type === "spirit", "C002は丙の整備士メンテナンスドンキー")
    assert(getCard(C003).name === "庚午獣ハイレオン" && getCard(C003).type === "spirit", "C003は庚午獣ハイレオン")
    assert(getCard(C004).name === "シューティングゼブラー" && getCard(C004).type === "spirit", "C004はシューティングゼブラー")
    assert(getCard(C005).name === "甲寅獣マッハ・ティーガ" && getCard(C005).type === "spirit", "C005は甲寅獣マッハ・ティーガ")
    assert(getCard(C009).name === "戊の三馬神ゴドルフィン" && getCard(C009).type === "spirit", "C009は戊の三馬神ゴドルフィン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(BRAVE_IMAJIN).name === "赤魔神" && getCard(BRAVE_IMAJIN).type === "brave", "BRAVE_IMAJINは赤魔神")
    assert(getCard(SHINOU).family.includes("神皇") && getCard(SHINOU).type === "spirit", "SHINOUは神皇スピリット")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(LIFE_BURST).name === "絶甲氷盾", "LIFE_BURSTは絶甲氷盾")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, hostCores = 2): { host: ReturnType<typeof createInstance>; brave: ReturnType<typeof createInstance> } {
    const host = putSpirit(s, pid, hostCardId, hostCores)
    const brave = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

console.log("=== 1. F1 / BS39-003: ライフのソウルコアを移して赤シンボル+1＋ライフ減少バースト発動 ===")
{
    // 1a: バーストなし → ライフ 5→4 を直接確認
    const s = game("f1_work")
    const me = putSpirit(s, "p1", C003, 1)
    s.players.p1.life = 5
    s.players.p1.soulCore = { zone: "life" }
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(effectiveBp(s, "p1", me) === 7000, "BS39-003-e1a: アタック中 BP3000+4000=7000")
    assert(s.players.p1.life === 4, "BS39-003-e1b: ライフからソウルコアを移してライフ 5→4")
    const soulAfter = (() => s.players.p1.soulCore)() as GameState["players"]["p1"]["soulCore"]
    assert(soulAfter?.zone === "instance" && soulAfter.instanceId === me.instanceId, "BS39-003-e1b: ソウルコアが十冠スピリットへ移動")
    assert(instanceSymbolCount(me) === 2, "BS39-003-e1b: バトル中 赤シンボル+1 で合計2")

    // 1b: ライフ減少後バースト（絶甲氷盾）が発動する（Q6216。発動後にライフ+1で5に戻る）
    const s2 = game("f1_work_burst")
    const me2 = putSpirit(s2, "p1", C003, 1)
    s2.players.p1.life = 5
    s2.players.p1.soulCore = { zone: "life" }
    placeBurst(s2, "p1", LIFE_BURST)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.players.p1.burst === null, "F1(Q6216): ライフ減少のバースト（絶甲氷盾）が発動した")
    assert(s2.players.p1.life === 5, "F1(Q6216): ライフ減少5→4のあと絶甲氷盾の回復で5に戻った")
}

console.log("=== 2. F1 / BS39-003: ソウルコアがライフに無ければ不発（BP+4000 のみ） ===")
{
    const s = game("f1_no_life_soul")
    const me = putSpirit(s, "p1", C003, 1)
    s.players.p1.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(effectiveBp(s, "p1", me) === 7000, "BS39-003-e1a: BP+4000 は効く")
    assert(s.players.p1.life === 5, "BS39-003-e1b: ライフにソウルコアが無いので減らない")
    assert(instanceSymbolCount(me) === 1, "BS39-003-e1b: シンボルは増えない")
}

console.log("=== 3. F2 / BS39-004: アルティメット指定アタックで BP+10000（動く場面） ===")
{
    const s = game("f2_ult_target")
    const me = putSpirit(s, "p1", C004, 1) // Lv1 BP4000
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: oppUlt.instanceId })
    assert(effectiveBp(s, "p1", me) === 14000, "BS39-004-1: アルティメット指定で BP4000+10000=14000")
}

console.log("=== 4. F2 / BS39-004: スピリット指定では BP+10000 されない（動かない場面①） ===")
{
    const s = game("f2_spirit_target")
    const me = putSpirit(s, "p1", C004, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: oppSp.instanceId })
    assert(effectiveBp(s, "p1", me) === 4000, "BS39-004-1: スピリット指定では BP+10000 されない")
}

console.log("=== 5. F2 / BS39-004: 通常アタックをアルティメットがブロックしても BP+10000 されない（動かない場面②） ===")
{
    const s = game("f2_normal_ult_block")
    const me = putSpirit(s, "p1", C004, 1)
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId })
    assert(effectiveBp(s, "p1", me) === 4000, "BS39-004-e1: 通常ブロックでは BP+10000 されない")
}

console.log("=== 6. BS39-004-2: 【合体時】Lv2 アタックで2枚ドロー ===")
{
    const s = game("c004_combined_draw")
    const { host } = putCombined(s, "p1", C004, NORMAL_BRAVE, 2) // Lv2
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.players.p1.hand.length === handBefore + 2, "BS39-004-2: 合体時アタックで2枚ドロー")
}

console.log("=== 7. N1 / BS39-009: 相手の効果で召喚されたスピリット＋合体ブレイヴだけ破壊し自身を召喚 ===")
{
    const s = game("n1_work_multi")
    const existing = putSpirit(s, "p1", VANILLA, 2)
    s.players.p1.hand = [VANILLA, BRAVE_IMAJIN]
    placeBurst(s, "p2", C009)
    // p1 の1つの効果で、手札からスピリット1体と合体ブレイヴ1つを召喚する
    resolveAction(s, "p1", existing, {
        type: "sequence",
        actions: [
            { type: "summon", from: "hand", spiritStateOnly: true },
            { type: "summon", from: "hand", bravesOnly: true, combineToSelf: true },
        ],
    })
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.instanceId === existing.instanceId, "N1: 既存のスピリットだけ残り、効果で召喚されたスピリットは破壊された")
    assert(s.players.p1.field.combinedBraves.length === 0, "N1: 効果で召喚された合体ブレイヴも破壊された")
    assert(s.players.p2.burst === null, "BS39-009-1: バーストが発動した")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C009), "BS39-009-1: コストを支払わずに召喚された")
}

console.log("=== 8. N1 / BS39-009: 通常召喚では発動しない（動かない場面①） ===")
{
    const s = game("n1_normal_summon")
    s.players.p1.hand = [VANILLA]
    placeBurst(s, "p2", C009)
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.burst === C009, "N1: 手札からの通常召喚ではバーストが発動しない")
    assert(s.players.p1.field.spirits.length === 1, "N1: 通常召喚したスピリットは場に残る")
}

console.log("=== 9. N1 / BS39-009: 対話あり中断・再開（確認で止まり承諾で破壊＋召喚） ===")
{
    const s = game("n1_interactive", true)
    const caster = putSpirit(s, "p1", VANILLA, 2)
    s.players.p1.hand = [VANILLA]
    placeBurst(s, "p2", C009)
    resolveAction(s, "p1", caster, { type: "summon", from: "hand", spiritStateOnly: true })
    // 対話モードでは p1 の召喚の選択（カード・置くコア数）を先に答えて進める
    for (let guard = 0; guard < 5 && s.pendingChoice !== null && s.pendingChoice.pid === "p1"; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "card") handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        else if (pc.kind === "option") handleAction(s, "p1", { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else handleAction(s, "p1", pc.candidates[0] !== undefined ? { type: "resolveChoice", instanceId: pc.candidates[0] } : { type: "resolveChoice" })
    }
    assert(s.pendingChoice !== null && s.pendingChoice.burstActivate?.cardId === C009, "N1(対話): バースト発動確認で中断")
    const summonedInE1 = s.players.p1.field.spirits.find((sp) => sp.instanceId !== caster.instanceId)
    assert(summonedInE1 !== undefined, "N1(対話): E1 で召喚されたスピリットが場にいる")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options?.[0] ?? "発動する" })
    // バースト召喚時の置くコア数選択が出たら答える
    for (let guard = 0; guard < 5 && s.pendingChoice !== null && s.pendingChoice.pid === "p2"; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") handleAction(s, "p2", { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "card") handleAction(s, "p2", { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        else handleAction(s, "p2", pc.candidates[0] !== undefined ? { type: "resolveChoice", instanceId: pc.candidates[0] } : { type: "resolveChoice" })
    }
    assert(s.pendingChoice === null, "N1(対話): 承諾後に中断なく完了")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === summonedInE1!.instanceId), "N1(対話): E1 で召喚されたスピリットは破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C009), "N1(対話): BS39-009 が召喚された")
}

console.log("=== 10. BS39-009-2: Lv2 自分のアタックステップで神皇/十冠に赤シンボル+1 ===")
{
    const s = game("c009_symbol_grant")
    const godo = putSpirit(s, "p1", C009, 3) // Lv2・十冠
    const shinou = putSpirit(s, "p1", SHINOU, 1) // 神皇
    const other = putSpirit(s, "p1", VANILLA, 1) // 対象外
    assert(instanceSymbolCount(godo) === 1, "メインステップではシンボル+1されない")
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    assert(instanceSymbolCount(godo) === 2, "BS39-009-e2: 自分のアタックステップで十冠に赤シンボル+1")
    assert(instanceSymbolCount(shinou) === 2, "BS39-009-e2: 自分のアタックステップで神皇に赤シンボル+1")
    assert(instanceSymbolCount(other) === 1, "BS39-009-e2: 神皇/十冠以外は増えない")
}

console.log("=== 11. BS39-002: 召喚/破壊時ブレイヴ破壊＋バウンス耐性＋手札保護 ===")
{
    const s = game("c002_all")
    putCombined(s, "p2", VANILLA, BRAVE_IMAJIN, 2)
    s.players.p1.hand = [C002, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.field.combinedBraves.length === 0, "BS39-002-1a: 召喚時で相手の合体ブレイヴを破壊")

    const donkey = s.players.p1.field.spirits.find((sp) => sp.cardId === C002)!
    const oppCaster = putSpirit(s, "p2", VANILLA, 1)
    // バウンス耐性（手札/デッキ）
    resolveAction(s, "p2", oppCaster, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === donkey.instanceId), "BS39-002-2a: 手札バウンス耐性")
    resolveAction(s, "p2", oppCaster, { type: "return", to: "deckBottom", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === donkey.instanceId), "BS39-002-2a: デッキバウンス耐性")

    // 手札保護
    const handCount = s.players.p1.hand.length
    resolveAction(s, "p2", oppCaster, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(s.players.p1.hand.length === handCount, "BS39-002-e2b: 自分の手札は相手の効果を受けない")

    // 破壊時ブレイヴ破壊
    putCombined(s, "p2", VANILLA, BRAVE_IMAJIN, 2)
    destroySpirit(s, "p1", donkey.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p2.field.combinedBraves.length === 0, "BS39-002-e1b: 破壊時で相手の合体ブレイヴを破壊")
}

console.log("=== 12. BS39-005: 召喚時3枚オープン回収＋白扱い＋Lv2アタック時BP6000以下破壊 ===")
{
    const s = game("c005_all")
    s.players.p1.deck = [VANILLA, SHINOU, VANILLA, VANILLA]
    s.players.p1.hand = [C005]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes(SHINOU), "BS39-005-e1: 神皇スピリット1枚を手札に加えた")
    assert(s.players.p1.trashCards.length === 2, "BS39-005-e1: 残った2枚を破棄した")

    const mach = s.players.p1.field.spirits.find((sp) => sp.cardId === C005)!
    assert(instColors(mach).includes("white"), "BS39-005-e2: 色は白としても扱う")
    assert(instanceSymbolUnits(mach).some((u) => u.includes("white")), "BS39-005-e2: シンボルも白としても扱う")

    // Lv2 にしてアタック時 BP6000 以下破壊
    mach.cores = 3
    refreshLevelAsOverrides(s)
    const oppWeak = putSpirit(s, "p2", VANILLA, 1) // BP1000
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: mach.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "BS39-005-3: Lv2アタック時でBP6000以下を破壊")
}

console.log("すべてのチェックに合格しました 🎉（part1723）")
