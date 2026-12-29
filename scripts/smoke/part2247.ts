// smoke パート2247（CB10 p4b：CB10-025・CB10-031・F1012-10 alsoOnSwapFrom）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { swapCardWithFieldSpirit } from "../../server/src/logic/handSwap"
import { runChangeUse } from "../../server/src/logic/keywords/change"
import { COST_PAYMENT, settleDerived } from "../../server/src/logic/derivedSettle"

const MUSASHI = "CB10-025" // 仮面ライダーゴースト ムサシ魂（紫・コスト5）
const TOUKON = "CB10-031" // 仮面ライダーゴースト 闘魂ブースト魂（紫・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-058" // アルティメット（対象外確認用）
const SUMMON_BURST = "BS15-082" // 神閃月下（【バースト：相手の『このスピリット/ブレイヴの召喚時』発揮後】）
const NO_SUMMON_NEXUS = "BS11-072" // 巨顔石の森（Lv2：相手のメインステップ『召喚時』封じ）

assert(getCard(MUSASHI).name === "仮面ライダーゴースト ムサシ魂", "CB10-025確認")
assert(getCard(TOUKON).name === "仮面ライダーゴースト 闘魂ブースト魂", "CB10-031確認")
assert(getCard(VANILLA).type === "spirit", "BS01-002確認")
assert(getCard(ULT).type === "ultimate", "BS24-058確認")
assert(getCard(SUMMON_BURST).effects.some((e) => e.kind === "burst" && e.event === "opponentSummonEffectResolved"), "BS15-082確認")
assert(getCard(NO_SUMMON_NEXUS).effects.some((e) => e.kind === "globalConstraint" && e.constraint.type === "noSummonTriggerByCost"), "BS11-072確認")

function game(id: string, interactive = false): GameState {
    const s = createGame(id, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.turnPlayer = "p1"
    s.phase = "main"
    s.turn = 2
    s.interactiveTargets = interactive
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. アタック時入れ替え（手札・トラッシュ・対話あり）：バトル中に召喚時相当が1回発揮、アタック時は不発、相手バースト不発 ===")
{
    // 1a. CB10-025（Lv1）アタック → 手札の CB10-031 と入れ替え（対話あり）
    //     → CB10-031-e1 が1回発揮し相手スピリットすべてのコアが1個になる（1個はそのまま）
    //     → 相手の召喚時バースト（BS15-082）は発動しない
    const s = game("p4b-attack-swap-hand", true)
    const me = putSpirit(s, "p1", MUSASHI, 1) // Lv1
    s.players.p1.hand = [TOUKON]
    const opp1 = putSpirit(s, "p2", VANILLA, 1) // 1個は変わらない
    const opp2 = putSpirit(s, "p2", VANILLA, 3) // 3 → 1
    const opp3 = putSpirit(s, "p2", VANILLA, 4) // 4 → 1
    s.players.p2.burst = SUMMON_BURST
    s.players.p2.trashCards = [SUMMON_BURST]
    s.phase = "attack"

    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(atkErr === null, `アタック宣言成功: ${atkErr}`)
    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = pc.options?.find((o) => o.includes("発動する")) ?? pc.options?.[0]
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt! }) === null, `option選択成功: ${opt}`)
        } else {
            break
        }
    }
    assert(me.cardId === TOUKON, "手札の闘魂ブースト魂と入れ替わった")
    assert(s.players.p1.hand.includes(MUSASHI), "元のムサシ魂が手札に戻った")
    assert(opp1.cores === 1 && opp2.cores === 1 && opp3.cores === 1, `闘魂ブースト魂の入れ替え時で相手スピリットすべてがコア1個になる (${opp1.cores},${opp2.cores},${opp3.cores})`)
    assert(s.players.p2.burst === SUMMON_BURST, "入れ替えでは相手の『召喚時』発揮後バーストは発動しない")

    // 1a2. 入れ替わり後に Lv2 になる状態でアタック時入れ替え → 入れ替わって出た CB10-031 の Lv2 アタック時破壊（e3）は発揮しない（Q13866・Q13882）
    const sLv2 = game("p4b-attack-swap-no-onattack", true)
    const meLv2 = putSpirit(sLv2, "p1", "CB10-020", 3) // ニュートン魂（コア3個：入れ替わり後の闘魂ブースト魂がLv2になる）
    sLv2.players.p1.hand = [TOUKON]
    const lv2Opp1 = putSpirit(sLv2, "p2", VANILLA, 1)
    const lv2Opp2 = putSpirit(sLv2, "p2", VANILLA, 3)
    sLv2.phase = "attack"
    assert(handleAction(sLv2, "p1", { type: "attack", instanceId: meLv2.instanceId }) === null, "ニュートン魂アタック宣言成功")
    let g2 = 0
    while (sLv2.pendingChoice && g2++ < 15) {
        const pc = sLv2.pendingChoice
        if (pc.kind === "option") {
            // ニュートン魂の e1a（入れ替え）は発動し、e2（回収/破棄）は見送る
            const isE2 = pc.prompt.includes("手札") || pc.prompt.includes("破棄") || pc.options?.some((o) => o.includes("破棄"))
            const opt = isE2
                ? (pc.options?.find((o) => o.includes("しない") || o.includes("見送")) ?? pc.options?.[pc.options.length - 1])
                : (pc.options?.find((o) => o.includes("発動する")) ?? pc.options?.[0])
            assert(handleAction(sLv2, pc.pid, { type: "resolveChoice", option: opt! }) === null, `option選択成功: ${opt}`)
        } else {
            break
        }
    }
    assert(meLv2.cardId === TOUKON, "Lv2相当で闘魂ブースト魂と入れ替わった")
    assert(lv2Opp1.cores === 1 && lv2Opp2.cores === 1, `闘魂ブースト魂の入れ替え時でコア1個になる (${lv2Opp1.cores},${lv2Opp2.cores})`)
    assert(sLv2.players.p2.field.spirits.length === 2, "入れ替わった闘魂ブースト魂のLv2アタック時破壊は発揮しない（Q13866・Q13882）")

    // 1b. CB10-031（Lv1）アタック → トラッシュの CB10-025 と入れ替え
    //     → CB10-025-e1 が1回発揮し相手スピリット2体からコア1個ずつ（アルティメットは対象外）
    //     → CB10-025-e3（Lv2アタック時）は発揮しない（2回出ない）
    const s2 = game("p4b-attack-swap-trash")
    const me2 = putSpirit(s2, "p1", TOUKON, 3) // 入れ替わり後のムサシ魂もLv2
    s2.players.p1.trashCards = [MUSASHI]
    const e1 = putSpirit(s2, "p2", VANILLA, 3)
    const e2 = putSpirit(s2, "p2", VANILLA, 3)
    const eUlt = putUltimate(s2, "p2", ULT, 3)
    s2.players.p2.burst = SUMMON_BURST
    s2.phase = "attack"

    // e2a（入れ替え）を直接解決してトラッシュからの入れ替えを確認（e3の破壊が混ざらないようLv1で）
    me2.cores = 1
    refreshLevelAsOverrides(s2)
    const atk2 = handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(atk2 === null, `闘魂ブースト魂アタック宣言成功: ${atk2}`)
    assert(me2.cardId === MUSASHI, "トラッシュのムサシ魂と入れ替わった")
    assert(s2.players.p1.trashCards.includes(TOUKON), "元の闘魂ブースト魂がトラッシュに置かれた")
    assert(e1.cores === 2 && e2.cores === 2, `ムサシ魂の入れ替え時で相手スピリット2体から1個ずつ (${e1.cores},${e2.cores})`)
    assert(eUlt.cores === 3, "アルティメットは対象外")
    assert(s2.players.p2.burst === SUMMON_BURST, "トラッシュからの入れ替えでも相手バーストは発動しない")

    // 1c. ブロック時入れ替え（CB10-025-e2b / CB10-031-e2b）でも入れ替え時効果が発揮する
    const s3 = game("p4b-block-swap")
    s3.turnPlayer = "p2"
    const p2Atk = putSpirit(s3, "p2", VANILLA, 3)
    const p2Other = putSpirit(s3, "p2", VANILLA, 3)
    const p1Blk = putSpirit(s3, "p1", MUSASHI, 1)
    s3.players.p1.hand = [TOUKON]
    s3.phase = "attack"
    assert(handleAction(s3, "p2", { type: "attack", instanceId: p2Atk.instanceId }) === null, "相手アタック成功")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "フラッシュパス1成功")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "フラッシュパス2成功")
    assert(handleAction(s3, "p1", { type: "block", instanceId: p1Blk.instanceId }) === null, "ブロック宣言成功")
    assert(p1Blk.cardId === TOUKON, "ブロック時に手札の闘魂ブースト魂と入れ替わった")
    assert(p2Atk.cores === 1 && p2Other.cores === 1, `ブロック時の入れ替えでも闘魂ブースト魂の効果が発揮 (${p2Atk.cores},${p2Other.cores})`)

    // 1d. 合わないカードしか無いとき（非ゴースト）は入れ替えが起きない
    const sNo = game("p4b-swap-nomatch")
    const meNo = putSpirit(sNo, "p1", MUSASHI, 1)
    sNo.players.p1.hand = [VANILLA]
    sNo.players.p1.trashCards = [VANILLA]
    const oppNo = putSpirit(sNo, "p2", VANILLA, 3)
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: meNo.instanceId }) === null, "アタック成功")
    assert(meNo.cardId === MUSASHI, "ゴーストを含まないカードしか無いので入れ替わらない")
    assert(oppNo.cores === 3, "入れ替わっていないのでコアは減らない")
}

console.log("=== 2. 【チェンジ】での入れ替え（手札から＝発揮する／手元・オープンから＝発揮しない） ===")
{
    const TEST_CHANGE = "TEST-P4B-CHANGE"
    CARD_DB.set(TEST_CHANGE, {
        cardId: TEST_CHANGE,
        name: "テスト用チェンジ仮面",
        type: "spirit",
        colors: ["purple"],
        cost: 4,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "テスト用",
        effects: [
            {
                id: `${TEST_CHANGE}-e1`,
                kind: "handActivated",
                keyword: "change",
                timing: "flash",
                cost: { pay: 0, reduction: [] },
                asSpiritEffect: true,
                action: {
                    type: "change",
                    then: { type: "noop" },
                    swap: { filter: { family: "仮面" }, state: "refreshed" },
                },
            },
            {
                id: `${TEST_CHANGE}-e2`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                alsoOnSwapFrom: ["hand", "trash"],
                action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", targets: 1, count: 1 },
            },
        ],
    })
    try {
        // 2a. 手札からの【チェンジ】で入れ替わる → alsoOnSwapFrom が1回発揮＆相手バースト不発
        const sH = game("p4b-change-hand")
        const hostH = putSpirit(sH, "p1", MUSASHI, 1)
        const oppH = putSpirit(sH, "p2", VANILLA, 3)
        sH.players.p1.hand = [TEST_CHANGE]
        sH.players.p2.burst = SUMMON_BURST
        sH.phase = "attack"
        const atkH = handleAction(sH, "p1", { type: "attack", instanceId: hostH.instanceId })
        assert(atkH === null, `アタック成功: ${atkH}`)
        assert(handleAction(sH, "p2", { type: "pass" }) === null, "相手パス成功")
        const chgErr = handleAction(sH, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${TEST_CHANGE}-e1` })
        assert(chgErr === null, `手札からの【チェンジ】使用成功: ${chgErr}`)
        assert(hostH.cardId === TEST_CHANGE && hostH.isRested === false, "手札の【チェンジ】で回復状態で入れ替わった")
        assert(oppH.cores === 2, `手札からの【チェンジ】入れ替えで召喚時相当が1回発揮 (${oppH.cores})`)
        assert(sH.players.p2.burst === SUMMON_BURST, "【チェンジ】入れ替えでも相手バーストは発動しない")

        // 2b. 手元からの【チェンジ】で入れ替わる → 手札・トラッシュ以外なので発揮しない
        const sT = game("p4b-change-tegamoto")
        const hostT = putSpirit(sT, "p1", MUSASHI, 1, true)
        const oppT = putSpirit(sT, "p2", VANILLA, 3)
        sT.players.p1.tegamoto = [TEST_CHANGE]
        const chgEff = getCard(TEST_CHANGE).effects[0]!
        assert(chgEff.kind === "handActivated", "テストカードのチェンジ定義")
        if (chgEff.kind === "handActivated") {
            runChangeUse(sT, "p1", { from: "tegamoto", pay: "free", swapMode: "normal" }, { cardId: TEST_CHANGE, effect: chgEff, index: 0 })
        }
        settleDerived(sT, COST_PAYMENT)
        assert(hostT.cardId === TEST_CHANGE, "手元から入れ替わった")
        assert(oppT.cores === 3, `手元からの入れ替えでは発揮しない (${oppT.cores})`)

        // 2c. デッキ/オープン（revealed）からの入れ替え → 発揮しない
        const sR = game("p4b-swap-revealed")
        const hostR = putSpirit(sR, "p1", MUSASHI, 1)
        const oppR = putSpirit(sR, "p2", VANILLA, 3)
        swapCardWithFieldSpirit(sR, "p1", TOUKON, hostR, "keep", "hand", "revealed")
        settleDerived(sR, COST_PAYMENT)
        assert(hostR.cardId === TOUKON, "オープンから入れ替わった")
        assert(oppR.cores === 3, `デッキ/オープンからの入れ替えでは発揮しない (${oppR.cores})`)
    } finally {
        CARD_DB.delete(TEST_CHANGE)
    }
}

console.log("=== 3. 通常の召喚（1回だけ発揮・2回出ない）／025(1体のみ・アルティメット対象外)／031(1個は不変)／召喚時封じ ===")
{
    // 3a. CB10-025 を通常召喚：相手スピリット1体だけ＋アルティメット1体 → スピリット1体から1個だけ（2回出ない）
    const s = game("p4b-normal-summon-025")
    s.players.p1.hand = [MUSASHI]
    const oppSp = putSpirit(s, "p2", VANILLA, 3)
    const oppUlt = putUltimate(s, "p2", ULT, 3)
    const sumErr = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(sumErr === null, `CB10-025通常召喚成功: ${sumErr}`)
    assert(oppSp.cores === 2, `通常召喚で1回だけ発揮し1体から1個のみ (3 -> ${oppSp.cores})`)
    assert(oppUlt.cores === 3, "通常召喚でもアルティメットは対象外")

    // 3b. CB10-031 を通常召喚：コア1個はそのまま、3個・5個は1個になる
    const s2 = game("p4b-normal-summon-031")
    s2.players.p1.hand = [TOUKON]
    const o1 = putSpirit(s2, "p2", VANILLA, 1)
    const o2 = putSpirit(s2, "p2", VANILLA, 3)
    const o3 = putSpirit(s2, "p2", VANILLA, 5)
    const sumErr2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(sumErr2 === null, `CB10-031通常召喚成功: ${sumErr2}`)
    assert(o1.cores === 1 && o2.cores === 1 && o3.cores === 1, `通常召喚で全部がコア1個になる (${o1.cores},${o2.cores},${o3.cores})`)

    // 3c. 相手の『召喚時』封じ（BS11-072 Lv2・相手のメインステップ）との対照：
    //     通常召喚は封じられるが、手札からの入れ替えは召喚ではないので封じられない
    const sSeal = game("p4b-summon-seal-vs-swap")
    putNexus(sSeal, "p2", NO_SUMMON_NEXUS, 3) // Lv2: p1のメインステップの召喚時を封じる
    const oppSeal = putSpirit(sSeal, "p2", VANILLA, 3)
    sSeal.players.p1.hand = [MUSASHI]
    assert(handleAction(sSeal, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "召喚時封じ下での通常召喚成功")
    assert(oppSeal.cores === 3, "対照：召喚時封じ下では通常召喚の召喚時効果は発揮しない")

    const hostSeal = sSeal.players.p1.field.spirits[0]!
    swapCardWithFieldSpirit(sSeal, "p1", TOUKON, hostSeal, "keep", "hand", "hand")
    settleDerived(sSeal, COST_PAYMENT)
    assert(oppSeal.cores === 1, `召喚時封じ下でも手札からの入れ替えでは発揮する (3 -> ${oppSeal.cores})`)
}

console.log("=== 4. Lv2・Lv3 アタック時（CB10-025-e3・CB10-031-e3）の動く／動かない ===")
{
    // 4a. CB10-025 Lv2 アタック時（入れ替え候補なし）→ 相手スピリット2体から1個ずつ
    const s1 = game("p4b-025-e3")
    const m = putSpirit(s1, "p1", MUSASHI, 3) // Lv2
    const o1 = putSpirit(s1, "p2", VANILLA, 2)
    const o2 = putSpirit(s1, "p2", VANILLA, 2)
    s1.phase = "attack"
    assert(handleAction(s1, "p1", { type: "attack", instanceId: m.instanceId }) === null, "ムサシLv2アタック成功")
    assert(o1.cores === 1 && o2.cores === 1, `ムサシLv2アタック時で2体から1個ずつ (${o1.cores},${o2.cores})`)

    // 4b. CB10-031 Lv2 アタック時：コア2個以下の相手スピリット1体を破壊（コア3個しか無ければ不発）
    const s2 = game("p4b-031-e3-nomatch")
    const t2 = putSpirit(s2, "p1", TOUKON, 3) // Lv2
    const heavy = putSpirit(s2, "p2", VANILLA, 3) // コア3個＝対象外
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: t2.instanceId }) === null, "闘魂Lv2アタック成功（対象外のみ）")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === heavy.instanceId), "コア3個の相手スピリットは破壊されない")

    const s3 = game("p4b-031-e3-match")
    const t3 = putSpirit(s3, "p1", TOUKON, 3) // Lv2
    const light = putSpirit(s3, "p2", VANILLA, 2) // コア2個＝対象
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: t3.instanceId }) === null, "闘魂Lv2アタック成功（コア2個）")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === light.instanceId), "コア2個の相手スピリットが破壊された")
}

console.log("=== 5. CB10-039：系統の書き換えは Lv3・自分のターンだけ／紫のスピリットのアタックは1体を破壊しないとブロックできない ===")
{
    const DECADE = "CB10-039"
    const YAZOKU = "SD01-010" // 紫・夜族（「仮面」ではない）
    assert(getCard(YAZOKU).family.includes("夜族") && !getCard(YAZOKU).family.includes("仮面"), "SD01-010確認")
    assert(getCard(MUSASHI).colors.includes("purple") && getCard(MUSASHI).family.includes("仮面"), "CB10-025は紫・仮面")
    const summonedBy = (level: number, inHand: string): boolean => {
        const s = game(`p4b-039-${level}-${inHand}`)
        s.players.p1.reserve = 12
        s.players.p1.hand = [DECADE, inHand]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, level }) === null, `CB10-039をLv${level}で召喚`)
        return s.players.p1.field.spirits.some((sp) => sp.cardId === inHand)
    }
    assert(summonedBy(3, YAZOKU), "Lv3で召喚したら「夜族」も召喚できる（Q13899）")
    assert(!summonedBy(2, YAZOKU), "Lv2では「夜族」は召喚できない")
    assert(summonedBy(2, MUSASHI), "Lv2でも「仮面」は召喚できる")
    assert(!summonedBy(3, VANILLA), "Lv3でも赤で系統の違うカードは召喚できない")

    const attackSummons = (cores: number, inHand: string): boolean => {
        const s = game(`p4b-039-attack-${cores}-${inHand}`)
        s.phase = "attack"
        const me = putSpirit(s, "p1", DECADE, cores)
        s.players.p1.hand = [inHand]
        assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "CB10-039がアタック")
        return s.players.p1.field.spirits.some((sp) => sp.cardId === inHand)
    }
    assert(attackSummons(1, MUSASHI), "Lv1のアタック時に「仮面」を召喚できる")
    assert(!attackSummons(1, YAZOKU), "Lv1のアタック時に「夜族」は召喚できない")

    const blockable = (attacker: string, blockers: number): string | null => {
        const s = game(`p4b-039-block-${attacker}-${blockers}`)
        s.phase = "attack"
        putSpirit(s, "p1", DECADE, 2, true)
        const atk = putSpirit(s, "p1", attacker, 2)
        const defs = Array.from({ length: blockers }, () => putSpirit(s, "p2", VANILLA, 1))
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "パス1")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "パス2")
        const err = handleAction(s, "p2", { type: "block", instanceId: defs[0]!.instanceId })
        if (err === null && attacker !== VANILLA) assert(!s.players.p2.field.spirits.includes(defs[1]!), "もう1体が破壊される")
        return err
    }
    assert(blockable(YAZOKU, 1) !== null, "ブロックする1体しかいないとブロックできない（Q13895）")
    assert(blockable(YAZOKU, 2) === null, "2体いれば1体を破壊してブロックできる")
    assert(blockable(VANILLA, 1) === null, "紫でないスピリットのアタックは普通にブロックできる")
}

console.log("すべてのチェックに合格しました 🎉（part2247）")
