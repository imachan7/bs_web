// smoke パート1673（BS36 u05 前半：N3 swapCombinedHost・F6 selfHasBraveFamily・F10 ownImajinHasTwoSpirits）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const HISUI = "BS36-020" // 従士鳥ヒスイ（緑・スピリット・コスト2）
const HORNET = "BS36-023" // 己の蜂人モン・ホーネット・B（緑・スピリット・コスト4）
const DREAM_BARRIER = "BS36-075" // ドリームバリア（白・マジック・コスト4）
const HYDRANGEA = "BS12-057" // ハイドランディア（黄・ブレイヴ・合体条件: コスト2以上）
const BEAM_BEETLE = "BS10-068" // ビーム・ビートル（緑・ブレイヴ・シンボル緑・合体条件: コスト4以上）
const KA_MAJIN = "BS36-057" // 火魔神（赤・異魔神ブレイヴ・左右コスト3以下）
const YO_MAJIN = "BS36-058" // 妖魔神（紫・異魔神ブレイヴ・左右コスト4以下）
const VANILLA_C1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VANILLA_C2 = "BS01-004" // ライト・ブレイドラ（赤・コスト2・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HISUI).name === "従士鳥ヒスイ" && getCard(HISUI).cost === 2, "HISUIはコスト2")
    assert(getCard(HORNET).name === "己の蜂人モン・ホーネット・B" && getCard(HORNET).cost === 4, "HORNETはコスト4")
    assert(getCard(DREAM_BARRIER).name === "ドリームバリア" && getCard(DREAM_BARRIER).type === "magic", "DREAM_BARRIERはマジック")
    assert(getCard(HYDRANGEA).name === "ハイドランディア" && getCard(HYDRANGEA).type === "brave", "HYDRANGEAはブレイヴ")
    assert(getCard(BEAM_BEETLE).name === "ビーム・ビートル" && getCard(BEAM_BEETLE).symbol.length === 1, "BEAM_BEETLEはシンボルありブレイヴ")
    assert(getCard(KA_MAJIN).name === "火魔神" && getCard(KA_MAJIN).family.includes("異魔神"), "KA_MAJINは異魔神")
    assert(getCard(YO_MAJIN).name === "妖魔神" && getCard(YO_MAJIN).family.includes("異魔神"), "YO_MAJINは異魔神")
    assert(getCard(VANILLA_C1).name === "ロクケラトプス" && getCard(VANILLA_C1).cost === 1, "VANILLA_C1はコスト1")
    assert(getCard(VANILLA_C2).cost === 2 && getCard(VANILLA_C2).type === "spirit", "VANILLA_C2はコスト2スピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_C1)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_C1)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(
    s: GameState,
    pid: PlayerId,
    host: ReturnType<typeof createInstance>,
    brave: ReturnType<typeof createInstance>,
    slot?: "left" | "right" | "single",
): void {
    attachBrave(s, pid, host, brave, slot ? { slot } : undefined)
    refreshLevelAsOverrides(s)
}

console.log("=== 1a. N3 swapCombinedHost: 対話ありで2体から選び交換（コア・疲労状態は各スピリットに残る） ===")
{
    const s = game("bs36-u05-1a", true)
    const hostA = put(s, "p1", VANILLA_C2, 4)
    hostA.isRested = true
    const braveA = createInstance(HYDRANGEA, s.turn, 0)
    combine(s, "p1", hostA, braveA)

    const hostB = put(s, "p1", VANILLA_C2, 2)
    hostB.isRested = false
    const braveB = createInstance(HYDRANGEA, s.turn, 0)
    combine(s, "p1", hostB, braveB)

    s.players.p1.hand = [HISUI]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `召喚が成功する: ${err}`)

    // 任意効果の発動確認 → 発動する
    assert(s.pendingChoice?.kind === "option", "任意効果の発動確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })

    // モード選択 → 「合体しているスピリット1体と交換する」
    assert(s.pendingChoice?.kind === "option", "モード選択が出る")
    const swapOpt = s.pendingChoice!.options!.find((o) => o.includes("交換"))
    assert(swapOpt !== undefined, "交換モードの選択肢がある")
    handleAction(s, "p1", { type: "resolveChoice", option: swapOpt! })

    // 合体スピリット2体から hostA を選ぶ
    assert(s.pendingChoice?.kind === "target", "交換先の選択待ちが出る")
    assert(s.pendingChoice!.candidates.includes(hostA.instanceId) && s.pendingChoice!.candidates.includes(hostB.instanceId), "2体とも候補に入る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: hostA.instanceId })
    assert(s.pendingChoice === null, "選択待ちが解消する")

    const hisui = s.players.p1.field.spirits.find((sp) => sp.cardId === HISUI)!
    assert((hisui.braveRefs ?? []).some((r) => r.instanceId === braveA.instanceId), "従士鳥ヒスイに hostA のブレイヴが付け替わる")
    assert((hostA.braveRefs?.length ?? 0) === 0, "hostA は非合体になる")
    assert((hostB.braveRefs ?? []).some((r) => r.instanceId === braveB.instanceId), "hostB の合体はそのまま")
    assert(hostA.cores === 4 && hostA.isRested === true, "hostA のコア(4)と疲労状態(true)が残る")
    assert(hisui.cores === 1 && hisui.isRested === false, "従士鳥ヒスイのコア(1)と回復状態(false)が残る")
}

console.log("=== 1b. N3 swapCombinedHost: 異魔神ブレイヴは交換した片側の合体元だけを入れ替える ===")
{
    const s = game("bs36-u05-1b", true)
    const leftHost = put(s, "p1", VANILLA_C1, 2)
    const rightHost = put(s, "p1", VANILLA_C1, 2)
    const imajin = createInstance(KA_MAJIN, s.turn, 0)
    combine(s, "p1", leftHost, imajin, "left")
    combine(s, "p1", rightHost, imajin, "right")

    s.players.p1.hand = [HISUI]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    const swapOpt = s.pendingChoice!.options!.find((o) => o.includes("交換"))!
    handleAction(s, "p1", { type: "resolveChoice", option: swapOpt })
    assert(s.pendingChoice?.kind === "target", "左右2体の合体元が候補になる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: leftHost.instanceId })

    const hisui = s.players.p1.field.spirits.find((sp) => sp.cardId === HISUI)!
    assert((hisui.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "left"), "従士鳥ヒスイが左枠に入る")
    assert((leftHost.braveRefs?.length ?? 0) === 0, "元の左合体元は非合体になる")
    assert((rightHost.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "right"), "右合体元はそのまま残る")
}

console.log("=== 1c. N3 swapCombinedHost: 合体条件を満たさないブレイヴとは交換できない ===")
{
    const s = game("bs36-u05-1c", true)
    const host4 = put(s, "p1", HORNET, 2)
    const beetle = createInstance(BEAM_BEETLE, s.turn, 0)
    combine(s, "p1", host4, beetle)

    s.players.p1.hand = [HISUI]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    const swapOpt = s.pendingChoice!.options!.find((o) => o.includes("交換"))!
    handleAction(s, "p1", { type: "resolveChoice", option: swapOpt })

    const hisui = s.players.p1.field.spirits.find((sp) => sp.cardId === HISUI)!
    assert((hisui.braveRefs?.length ?? 0) === 0, "コスト2のヒスイは合体条件コスト4以上のブレイヴと交換できない")
    assert((host4.braveRefs ?? []).some((r) => r.instanceId === beetle.instanceId), "元の合体スピリットはそのまま")
}

console.log("=== 1d. BS36-020: 召喚時確認を断れば何もしない ===")
{
    const s = game("bs36-u05-1d", true)
    const hostA = put(s, "p1", VANILLA_C2, 2)
    const braveA = createInstance(HYDRANGEA, s.turn, 0)
    combine(s, "p1", hostA, braveA)

    s.players.p1.hand = [HISUI]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.pendingChoice?.kind === "option", "任意効果の発動確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(s.pendingChoice === null, "断るとそのまま終了する")
    const hisui = s.players.p1.field.spirits.find((sp) => sp.cardId === HISUI)!
    assert((hisui.braveRefs?.length ?? 0) === 0 && (hostA.braveRefs?.length ?? 0) === 1, "盤面は変わらない")
}

console.log("=== 2a. F6 selfHasBraveFamily: 異魔神ブレイヴ合体中 Lv2 アタック時コア+2 ===")
{
    const s = game("bs36-u05-2a", false)
    const hornet = put(s, "p1", HORNET, 3) // Lv2
    const imajin = createInstance(YO_MAJIN, s.turn, 0)
    combine(s, "p1", hornet, imajin, "right")
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    const before = s.players.p1.reserve
    handleAction(s, "p1", { type: "attack", instanceId: hornet.instanceId })
    assert(s.players.p1.reserve === before + 2, `異魔神合体中Lv2でコア+2（期待 ${before + 2}, 実際 ${s.players.p1.reserve}）`)
}

console.log("=== 2b. F6 selfHasBraveFamily: 異魔神でないブレイヴ合体中 Lv2 では置かない ===")
{
    const s = game("bs36-u05-2b", false)
    const hornet = put(s, "p1", HORNET, 3) // Lv2
    const beetle = createInstance(BEAM_BEETLE, s.turn, 0)
    combine(s, "p1", hornet, beetle)
    handleAction(s, "p1", { type: "nextPhase" })
    const before = s.players.p1.reserve
    handleAction(s, "p1", { type: "attack", instanceId: hornet.instanceId })
    assert(s.players.p1.reserve === before, `異魔神以外ではコアが増えない（期待 ${before}, 実際 ${s.players.p1.reserve}）`)
}

console.log("=== 2c. F6 selfHasBraveFamily: 異魔神合体中でも Lv1 では置かない ===")
{
    const s = game("bs36-u05-2c", false)
    const hornet = put(s, "p1", HORNET, 1) // Lv1
    const imajin = createInstance(YO_MAJIN, s.turn, 0)
    combine(s, "p1", hornet, imajin, "right")
    handleAction(s, "p1", { type: "nextPhase" })
    const before = s.players.p1.reserve
    handleAction(s, "p1", { type: "attack", instanceId: hornet.instanceId })
    assert(s.players.p1.reserve === before, `Lv1ではコアが増えない（期待 ${before}, 実際 ${s.players.p1.reserve}）`)
}

console.log("=== 3a. F10 ownImajinHasTwoSpirits: 異魔神に2体合体中でドリームバリア → ターン中ライフ減らない（外れても持続 Q25484） ===")
{
    const s = game("bs36-u05-3a", false)
    // p2 のターンにしてアタックさせる
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const atk = put(s, "p2", VANILLA_C1, 1)
    const oppOther = put(s, "p2", VANILLA_C2, 1)
    const leftHost = put(s, "p1", VANILLA_C1, 1)
    const rightHost = put(s, "p1", VANILLA_C1, 1)
    const imajin = createInstance(KA_MAJIN, s.turn, 0)
    combine(s, "p1", leftHost, imajin, "left")
    combine(s, "p1", rightHost, imajin, "right")

    s.players.p1.hand = [DREAM_BARRIER]
    const errAtk = handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(errAtk === null, `相手アタック成功: ${errAtk}`)
    // フラッシュ①：p1 がドリームバリア使用
    const errUse = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errUse === null, `ドリームバリア使用成功: ${errUse}`)
    assert(s.players.p2.field.spirits.length === 1, "相手スピリット1体が手札に戻った")

    // 発揮後に2体合体でなくなっても持続する（Q25484）
    delete leftHost.braveRefs
    refreshLevelAsOverrides(s)

    // フラッシュ終了してライフで受ける
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const lifeBefore = s.players.p1.life
    if (s.battle) {
        handleAction(s, "p1", { type: "takeLife" })
    } else {
        // atk がバウンスされた場合は oppOther で再アタックしてライフ保護を確かめる
        const errAtk2 = handleAction(s, "p2", { type: "attack", instanceId: oppOther.instanceId })
        assert(errAtk2 === null, `2体目アタック成功: ${errAtk2}`)
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "takeLife" })
    }
    assert(s.players.p1.life === lifeBefore, `ライフは減らない（期待 ${lifeBefore}, 実際 ${s.players.p1.life}）`)
}

console.log("=== 3b. F10 ownImajinHasTwoSpirits: 異魔神に1体合体のみではライフ保護が付かない ===")
{
    const s = game("bs36-u05-3b", false)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const atk = put(s, "p2", VANILLA_C1, 1)
    const oppOther = put(s, "p2", VANILLA_C2, 1)
    const leftHost = put(s, "p1", VANILLA_C1, 1)
    const imajin = createInstance(KA_MAJIN, s.turn, 0)
    combine(s, "p1", leftHost, imajin, "left")

    s.players.p1.hand = [DREAM_BARRIER]
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    const errUse = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errUse === null, `ドリームバリア使用成功: ${errUse}`)
    assert(s.players.p2.field.spirits.length === 1, "相手スピリット1体が手札に戻った")

    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const lifeBefore = s.players.p1.life
    if (s.battle) {
        handleAction(s, "p1", { type: "takeLife" })
    } else {
        handleAction(s, "p2", { type: "attack", instanceId: oppOther.instanceId })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "takeLife" })
    }
    assert(s.players.p1.life === lifeBefore - 1, `1体合体ではライフが減る（期待 ${lifeBefore - 1}, 実際 ${s.players.p1.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1673）")
