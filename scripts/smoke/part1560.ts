// smoke パート1560（異魔神ブレイヴ 3c：メインステップの左右入れ替え swapImajinSlot / canSwapImajinSlot。Q576）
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
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { setCardLookup } from "../../shared/cardDb"
import { canSwapImajinSlot, effectiveBp, imajinSwapTargetSlot } from "../../shared/rules"
import { canDetachBrave } from "../../shared/summon"

// 全体の smoke では先に読まれる画面側のコードがカードの引き先を差し替えるので、テスト用カードを足したサーバー側に戻す（part1553 と同じ）
setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NORMAL_BRAVE = "BS17-057" // ギョクジーグ（通常ブレイヴ）
const TEST_IMAJIN = "TEST-IMAJIN-3C"
const TEST_HOST_BOTH = "TEST-IMAJIN-3C-BOTH"
const TEST_HOST_LEFT_ONLY = "TEST-IMAJIN-3C-LEFT"
const TEST_HOST_CANT_SEP = "TEST-IMAJIN-3C-CANT-SEP"
const TEST_HOST_CANT_COMB = "TEST-IMAJIN-3C-CANT-COMB"
const TEST_OPP_NO_SPIRIT_BRAVE = "TEST-IMAJIN-3C-NO-SPIRIT"

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_HOST_BOTH, {
        ...base,
        cardId: TEST_HOST_BOTH,
        name: "テスト3c合体元・両方可",
        colors: ["red"],
        cost: 5,
        family: ["星竜"],
        symbol: ["red"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [],
    })
    CARD_DB.set(TEST_HOST_LEFT_ONLY, {
        ...base,
        cardId: TEST_HOST_LEFT_ONLY,
        name: "テスト3c合体元・左のみ",
        colors: ["blue"],
        cost: 4,
        family: ["闘神"],
        symbol: ["blue"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [],
    })
    CARD_DB.set(TEST_HOST_CANT_SEP, {
        ...base,
        cardId: TEST_HOST_CANT_SEP,
        name: "テスト3c合体元・分離不可",
        colors: ["red"],
        cost: 5,
        family: ["星竜"],
        symbol: ["red"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [
            {
                id: "t3c-cant-sep",
                kind: "constraint",
                levels: [1],
                constraint: { type: "cantSeparate" },
            },
        ],
    })
    CARD_DB.set(TEST_HOST_CANT_COMB, {
        ...base,
        cardId: TEST_HOST_CANT_COMB,
        name: "テスト3c合体元・合体不可",
        colors: ["red"],
        cost: 5,
        family: ["星竜"],
        symbol: ["red"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [
            {
                id: "t3c-cant-comb",
                kind: "constraint",
                levels: [1],
                constraint: { type: "cantCombine" },
            },
        ],
    })
    CARD_DB.set(TEST_OPP_NO_SPIRIT_BRAVE, {
        ...base,
        cardId: TEST_OPP_NO_SPIRIT_BRAVE,
        name: "テスト3c相手・スピリット状態禁止",
        colors: ["purple"],
        cost: 5,
        symbol: ["purple"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effects: [
            {
                id: "t3c-no-spirit-brave",
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "opponentCantSpiritStateBrave" },
            },
        ],
    })
    CARD_DB.set(TEST_IMAJIN, {
        ...base,
        cardId: TEST_IMAJIN,
        name: "テスト3c異魔神",
        type: "brave",
        colors: ["red"],
        cost: 4,
        reduction: [],
        symbol: ["red"],
        family: ["異魔神"],
        levels: [{ level: 1, cores: 0, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveSlots: {
            left: { minCost: 3 },
            right: { minCost: 5 },
        },
        effects: [
            {
                id: "t3c-left-bp",
                kind: "aura",
                levels: null,
                whileCombined: "left",
                aura: { type: "bp", target: "self", amount: 1000 },
            },
            {
                id: "t3c-right-bp",
                kind: "aura",
                levels: null,
                whileCombined: "right",
                aura: { type: "bp", target: "self", amount: 2000 },
            },
        ],
    })
}

registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(NORMAL_BRAVE).type === "brave" && getCard(NORMAL_BRAVE).braveSlots === undefined, "NORMAL_BRAVEは通常のブレイヴ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 2): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 動く：1体合体（左→右→左）でスピリット状態にせず入れ替え、whileCombined と BP が切り替わる ===")
{
    const s = game("swap-ok")
    const host = put(s, "p1", TEST_HOST_BOTH, 3)
    host.isRested = true
    const brave = createInstance(TEST_IMAJIN, s.turn, 0)
    attachBrave(s, "p1", host, brave, { slot: "left" })
    refreshLevelAsOverrides(s)

    assert(canSwapImajinSlot(s, "p1", brave.instanceId) === true, "左合体中・右条件を満たすので入替可")
    assert(canDetachBrave(s, "p1", brave.instanceId) === true, "1体合体中なら分離ボタン表示可")
    assert(imajinSwapTargetSlot(s, "p1", brave.instanceId) === "right", "移り先は right")
    assert(effectiveBp(s, "p1", host) === 4000 + 3000 + 1000, "左合体中は左BP+1000が効く（8000）")

    const err1 = handleAction(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId })
    assert(err1 === null, `左→右の入れ替えが通る: ${err1}`)
    assert(host.braveRefs?.[0]?.slot === "right", "slot が right になる")
    assert(s.players.p1.field.combinedBraves.length === 1, "実体は combinedBraves に残る（スピリット状態にならない）")
    assert(s.players.p1.field.spirits.length === 1, "スピリット状態のブレイヴは増えない")
    assert(host.cores === 3 && host.isRested === true, "ホストのコア数と疲労状態は動かない")
    assert(effectiveBp(s, "p1", host) === 4000 + 3000 + 2000, "右合体中は右BP+2000に切り替わる（9000）")
    assert(imajinSwapTargetSlot(s, "p1", brave.instanceId) === "left", "次の移り先は left")

    const err2 = handleAction(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId })
    assert(err2 === null, `右→左の入れ替えも通る: ${err2}`)
    assert(host.braveRefs?.[0]?.slot === "left", "slot が left に戻る")
    assert(effectiveBp(s, "p1", host) === 4000 + 3000 + 1000, "左合体中のBP（8000）に戻る")
}

console.log("=== 2. 動く：相手がブレイヴをスピリット状態にできない効果を出していても入れ替えできる（Q576） ===")
{
    const s = game("swap-no-spirit-state")
    const host = put(s, "p1", TEST_HOST_BOTH, 2)
    put(s, "p2", TEST_OPP_NO_SPIRIT_BRAVE, 1)
    const brave = createInstance(TEST_IMAJIN, s.turn, 0)
    attachBrave(s, "p1", host, brave, { slot: "left" })
    refreshLevelAsOverrides(s)

    const detachErr = handleAction(s, "p1", { type: "detachBrave", braveInstanceId: brave.instanceId })
    assert(detachErr !== null, "前提：分離は opponentCantSpiritStateBrave で弾かれる")
    const swapErr = handleAction(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId })
    assert(swapErr === null, `入れ替えはスピリット状態を経ないので通る: ${swapErr}`)
    assert(host.braveRefs?.[0]?.slot === "right", "slot が right になる")
}

console.log("=== 3. 動かない：反対側の合体条件を満たさない ===")
{
    const s = game("swap-cond-fail")
    const host = put(s, "p1", TEST_HOST_LEFT_ONLY, 2)
    const brave = createInstance(TEST_IMAJIN, s.turn, 0)
    attachBrave(s, "p1", host, brave, { slot: "left" })
    refreshLevelAsOverrides(s)

    assert(canSwapImajinSlot(s, "p1", brave.instanceId) === false, "右条件（コスト5以上）を満たさないので入替不可")
    const err = handleAction(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId })
    assert(err !== null, "反対側条件未達で弾かれる")
    assert(host.braveRefs?.[0]?.slot === "left", "slot は left のまま")
}

console.log("=== 4. 動かない：2体と合体中（反対側の枠が空いていない） ===")
{
    const s = game("swap-two-hosts")
    const hostL = put(s, "p1", TEST_HOST_BOTH, 2)
    const hostR = put(s, "p1", TEST_HOST_BOTH, 2)
    const brave = createInstance(TEST_IMAJIN, s.turn, 0)
    attachBrave(s, "p1", hostL, brave, { slot: "left" })
    attachBrave(s, "p1", hostR, brave, { slot: "right" })
    refreshLevelAsOverrides(s)

    assert(canSwapImajinSlot(s, "p1", brave.instanceId) === false, "2体合体中は入替不可")
    assert(canDetachBrave(s, "p1", brave.instanceId) === false, "2体合体中は分離ボタンを出さない（validateDetachBraveと一致）")
    const err = handleAction(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId })
    assert(err !== null, "2体合体中は弾かれる")
    assert(handleAction(s, "p1", { type: "detachBrave", braveInstanceId: brave.instanceId }) !== null, "2体合体中は分離も弾かれる")
    assert(hostL.braveRefs?.[0]?.slot === "left" && hostR.braveRefs?.[0]?.slot === "right", "左右そのまま")
}

console.log("=== 5. 動かない：cantSeparate / cantCombine がかかっているスピリット ===")
{
    for (const [label, hostId] of [
        ["cantSeparate", TEST_HOST_CANT_SEP],
        ["cantCombine", TEST_HOST_CANT_COMB],
    ] as const) {
        const s = game(`swap-${label}`)
        const host = put(s, "p1", hostId, 2)
        const brave = createInstance(TEST_IMAJIN, s.turn, 0)
        attachBrave(s, "p1", host, brave, { slot: "left" })
        refreshLevelAsOverrides(s)

        assert(canSwapImajinSlot(s, "p1", brave.instanceId) === false, `${label} 持ちは入替不可`)
        const err = handleAction(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId })
        assert(err !== null, `${label} 持ちは弾かれる`)
        assert(host.braveRefs?.[0]?.slot === "left", `${label} 持ちは left のまま`)
    }
}

console.log("=== 6. 動かない：アタックステップ・相手ターン・通常ブレイヴ ===")
{
    const s = game("swap-phase-and-normal")
    const host = put(s, "p1", TEST_HOST_BOTH, 2)
    const brave = createInstance(TEST_IMAJIN, s.turn, 0)
    attachBrave(s, "p1", host, brave, { slot: "left" })

    const normalHost = put(s, "p1", TEST_HOST_BOTH, 2)
    const normalBrave = createInstance(NORMAL_BRAVE, s.turn, 0)
    attachBrave(s, "p1", normalHost, normalBrave, { slot: "single" })
    refreshLevelAsOverrides(s)

    assert(canSwapImajinSlot(s, "p1", normalBrave.instanceId) === false, "通常ブレイヴは入替不可")
    assert(handleAction(s, "p1", { type: "swapImajinSlot", braveInstanceId: normalBrave.instanceId }) !== null, "通常ブレイヴは弾かれる")

    assert(handleAction(s, "p2", { type: "swapImajinSlot", braveInstanceId: brave.instanceId }) !== null, "相手ターン（p2操作）は弾かれる")

    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "swapImajinSlot", braveInstanceId: brave.instanceId }) !== null, "アタックステップは弾かれる")
}

console.log("すべてのチェックに合格しました 🎉（part1560）")
