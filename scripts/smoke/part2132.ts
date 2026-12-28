// smoke パート2132（S1 手順2：exhaust・return・cantRefresh の耐性貫通と BS49-014 / BS49-036 / BS49-RV005）
import {
    act,
    assert,
    createGame,
    createInstance,
    fireBurstOnEvent,
    getCard,
    giveBp,
    lockedFor,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { effectiveBp } from "../../shared/rules"
import { refreshBlocked } from "../../shared/rules/cantRefresh"
import { burstCardIgnoresEffects } from "../../server/src/logic/keywords/burst"

const GIGANOMAGATSUKAMI = "BS49-014" // 大凶龍ギガノマガツカミ
const RAGMANTIS = "BS49-036" // 斬騎士ラグマンティス
const MUGURI_RV = "BS49-RV005" // 甲拳士ムグリ（リバイバル）

const ARMOR_RED = "BS02-040" // 【装甲：赤】
const HEAVY_ARMOR_RED = "BS36-031" // 【重装甲：赤/黄】
const SUPER_ARMOR_RED = "BS25-033" // 【超装甲：赤/紫】

const ARMOR_GREEN = "BS11-032" // コスト6・Lv1【装甲：緑/白/黄】
const HEAVY_ARMOR_GREEN = "BS12-030" // コスト5・Lv1【重装甲：紫/緑】
const SUPER_ARMOR_GREEN = "BS32-034" // コスト5・Lv1【超装甲：緑/白/黄】
const FULL_IMMUNE = "BS04-043" // コスト6・相手のスピリット/マジックの効果を受けない
const REMAIN_SPIRIT = "BS41-030" // 相手の効果でフィールドを離れるときボイドからコア1個置いて疲労状態で残る
const IMAJIN_BRAVE = "BS35-067" // 異魔神ブレイヴ（疲労しない）
const LOW_COST_NON_KAKUJIN = "BS01-001" // コスト0・赤・非殻人

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GIGANOMAGATSUKAMI).name === "大凶龍ギガノマガツカミ", "BS49-014")
    assert(getCard(RAGMANTIS).name === "斬騎士ラグマンティス", "BS49-036")
    assert(getCard(MUGURI_RV).name === "甲拳士ムグリ", "BS49-RV005")
    assert(getCard(ARMOR_GREEN).cost >= 5, "ARMOR_GREENはコスト5以上")
    assert(getCard(HEAVY_ARMOR_GREEN).cost >= 5, "HEAVY_ARMOR_GREENはコスト5以上")
    assert(getCard(SUPER_ARMOR_GREEN).cost >= 5, "SUPER_ARMOR_GREENはコスト5以上")
    assert(getCard(FULL_IMMUNE).cost >= 5, "FULL_IMMUNEはコスト5以上")
    assert(getCard(REMAIN_SPIRIT).type === "spirit", "REMAIN_SPIRITはスピリット")
    assert(getCard(IMAJIN_BRAVE).braveKind === "imajin", "IMAJIN_BRAVEは異魔神ブレイヴ")
    assert(!getCard(LOW_COST_NON_KAKUJIN).family.includes("殻人"), "LOW_COST_NON_KAKUJINは非殻人")
}

function setupBoard(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.interactiveTargets = false
    runTurnStart(s)
    return s
}

console.log("=== 1. exhaust の貫通マトリクス（名前の無い耐性・装甲・重装甲・超装甲・空・異魔神） ===")
{
    const targets = [
        { label: "名前の無い耐性", id: FULL_IMMUNE, stoppedByHeavySuper: false },
        { label: "【装甲】", id: ARMOR_GREEN, stoppedByHeavySuper: false },
        { label: "【重装甲】", id: HEAVY_ARMOR_GREEN, stoppedByHeavySuper: true },
        { label: "【超装甲】", id: SUPER_ARMOR_GREEN, stoppedByHeavySuper: true },
    ]
    for (const tc of targets) {
        const s1 = setupBoard(`p2132-ex-hs-${tc.id}`)
        const src = createInstance(MUGURI_RV, s1.turn, 1)
        const tgt = createInstance(tc.id, s1.turn, 1)
        s1.players.p1.field.spirits.push(src)
        s1.players.p2.field.spirits.push(tgt)
        refreshLevelAsOverrides(s1)
        resolveAction(
            s1,
            "p1",
            src,
            { type: "exhaust", count: 1, pierce: { stoppedOnlyBy: ["heavyArmor", "superArmor"] } },
            undefined,
            ["green"],
            "spirit",
        )
        assert(tgt.isRested === !tc.stoppedByHeavySuper, `exhaust stoppedOnlyBy:[heavy,super] × ${tc.label}: rested=${tgt.isRested}`)

        const s2 = setupBoard(`p2132-ex-all-${tc.id}`)
        const src2 = createInstance(MUGURI_RV, s2.turn, 1)
        const tgt2 = createInstance(tc.id, s2.turn, 1)
        s2.players.p1.field.spirits.push(src2)
        s2.players.p2.field.spirits.push(tgt2)
        refreshLevelAsOverrides(s2)
        resolveAction(
            s2,
            "p1",
            src2,
            { type: "exhaust", count: 1, pierce: { stoppedOnlyBy: [] } },
            undefined,
            ["green"],
            "spirit",
        )
        assert(tgt2.isRested === true, `exhaust stoppedOnlyBy:[] × ${tc.label}: 貫通して疲労`)
    }

    // Q7800：異魔神ブレイヴは貫通しても疲労しない
    const sImajin = setupBoard("p2132-ex-imajin")
    const src = createInstance(MUGURI_RV, sImajin.turn, 1)
    const imajin = createInstance(IMAJIN_BRAVE, sImajin.turn, 1)
    sImajin.players.p1.field.spirits.push(src)
    sImajin.players.p2.field.spirits.push(imajin)
    refreshLevelAsOverrides(sImajin)
    resolveAction(
        sImajin,
        "p1",
        src,
        { type: "exhaust", count: 1, pierce: { stoppedOnlyBy: [] } },
        undefined,
        ["green"],
        "spirit",
    )
    assert(imajin.isRested === false, "Q7800: 異魔神ブレイヴは貫通しても疲労しない")
}

console.log("=== 2. return（手札・デッキ下）の貫通マトリクス ===")
{
    const targets = [
        { label: "名前の無い耐性", id: FULL_IMMUNE, stoppedByHeavySuper: false },
        { label: "【装甲】", id: ARMOR_GREEN, stoppedByHeavySuper: false },
        { label: "【重装甲】", id: HEAVY_ARMOR_GREEN, stoppedByHeavySuper: true },
        { label: "【超装甲】", id: SUPER_ARMOR_GREEN, stoppedByHeavySuper: true },
    ]
    for (const to of ["hand", "deckBottom"] as const) {
        for (const tc of targets) {
            const s1 = setupBoard(`p2132-ret-${to}-hs-${tc.id}`)
            const src = createInstance(MUGURI_RV, s1.turn, 1)
            const tgt = createInstance(tc.id, s1.turn, 1)
            s1.players.p1.field.spirits.push(src)
            s1.players.p2.field.spirits.push(tgt)
            refreshLevelAsOverrides(s1)
            const retHs =
                to === "hand"
                    ? { type: "return" as const, to: "hand" as const, count: 1, pierce: { stoppedOnlyBy: ["heavyArmor" as const, "superArmor" as const] } }
                    : { type: "return" as const, to: "deckBottom" as const, count: 1, pierce: { stoppedOnlyBy: ["heavyArmor" as const, "superArmor" as const] } }
            resolveAction(
                s1,
                "p1",
                src,
                retHs,
                undefined,
                ["green"],
                "spirit",
            )
            const stillOnField = s1.players.p2.field.spirits.some((x) => x.instanceId === tgt.instanceId)
            assert(stillOnField === tc.stoppedByHeavySuper, `return(${to}) stoppedOnlyBy:[heavy,super] × ${tc.label}: onField=${stillOnField}`)

            const s2 = setupBoard(`p2132-ret-${to}-all-${tc.id}`)
            const src2 = createInstance(MUGURI_RV, s2.turn, 1)
            const tgt2 = createInstance(tc.id, s2.turn, 1)
            s2.players.p1.field.spirits.push(src2)
            s2.players.p2.field.spirits.push(tgt2)
            refreshLevelAsOverrides(s2)
            const retAll =
                to === "hand"
                    ? { type: "return" as const, to: "hand" as const, count: 1, pierce: { stoppedOnlyBy: [] } }
                    : { type: "return" as const, to: "deckBottom" as const, count: 1, pierce: { stoppedOnlyBy: [] } }
            resolveAction(
                s2,
                "p1",
                src2,
                retAll,
                undefined,
                ["green"],
                "spirit",
            )
            assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === tgt2.instanceId), `return(${to}) stoppedOnlyBy:[] × ${tc.label}: 貫通して戻る`)
        }
    }

    // 「手札/デッキに戻らない」耐性（BS49-RV005-e1）も pierce で貫通する
    const sBounceImm = setupBoard("p2132-ret-bounce-imm")
    const src = createInstance(MUGURI_RV, sBounceImm.turn, 1)
    const muguriOpp = createInstance(MUGURI_RV, sBounceImm.turn, 1)
    sBounceImm.players.p1.field.spirits.push(src)
    sBounceImm.players.p2.field.spirits.push(muguriOpp)
    refreshLevelAsOverrides(sBounceImm)
    // pierce 無しでは戻らない
    resolveAction(sBounceImm, "p1", src, { type: "return", to: "deckBottom", count: 1 }, undefined, ["green"], "spirit")
    assert(sBounceImm.players.p2.field.spirits.some((x) => x.instanceId === muguriOpp.instanceId), "通常戻しはBS49-RV005-e1に防がれる")
    // pierce ありなら貫通して戻る
    resolveAction(
        sBounceImm,
        "p1",
        src,
        { type: "return", to: "deckBottom", count: 1, pierce: { stoppedOnlyBy: ["heavyArmor", "superArmor"] } },
        undefined,
        ["green"],
        "spirit",
    )
    assert(!sBounceImm.players.p2.field.spirits.some((x) => x.instanceId === muguriOpp.instanceId), "貫通戻しはBS49-RV005-e1を貫通してデッキ下に戻る")
}

console.log("=== 3. BS49-RV005 甲拳士ムグリ（e1 バウンス耐性の種類制限・e2 cantRefresh の貫通と Q7843） ===")
{
    // e1: 殻人スピリットは相手のスピリット/ネクサス効果では戻らないが、マジック効果では戻る。非殻人はスピリット効果でも戻る
    const s = setupBoard("p2132-rv005-e1")
    const p1Spirit = createInstance(LOW_COST_NON_KAKUJIN, s.turn, 1)
    const muguri = createInstance(MUGURI_RV, s.turn, 1)
    const kakujin = createInstance(RAGMANTIS, s.turn, 1)
    const nonKakujin = createInstance(LOW_COST_NON_KAKUJIN, s.turn, 1)
    s.players.p1.field.spirits.push(p1Spirit)
    s.players.p2.field.spirits.push(muguri, kakujin, nonKakujin)
    refreshLevelAsOverrides(s)

    // スピリット効果で kakujin を狙う → 戻らない
    resolveAction(s, "p1", p1Spirit, { type: "return", to: "hand", count: 1 }, kakujin.instanceId, ["red"], "spirit")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === kakujin.instanceId), "BS49-RV005-e1: スピリット効果で殻人は戻らない")

    // ネクサス効果で kakujin をデッキ下へ狙う → 戻らない
    resolveAction(s, "p1", p1Spirit, { type: "return", to: "deckBottom", count: 1 }, kakujin.instanceId, ["red"], "nexus")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === kakujin.instanceId), "BS49-RV005-e1: ネクサス効果で殻人は戻らない")

    // スピリット効果で非殻人（nonKakujin）を狙う → 戻る
    resolveAction(s, "p1", p1Spirit, { type: "return", to: "hand", count: 1 }, nonKakujin.instanceId, ["red"], "spirit")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === nonKakujin.instanceId), "BS49-RV005-e1: 非殻人はスピリット効果で戻る")

    // マジック効果で kakujin を狙う → 戻る
    resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1 }, kakujin.instanceId, ["red"], "magic")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === kakujin.instanceId), "BS49-RV005-e1: マジック効果では殻人も戻る")

    // ブレイヴ効果で muguri を狙う → 戻る
    resolveAction(s, "p1", null, { type: "return", to: "deckBottom", count: 1 }, muguri.instanceId, ["red"], "brave")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === muguri.instanceId), "BS49-RV005-e1: ブレイヴ効果では殻人も戻る")
}
{
    // e2: お互いのアタックステップでコスト5以上のスピリット/アルティメットは回復できない（【重装甲】/【超装甲】以外では防げない）
    const s = setupBoard("p2132-rv005-e2")
    const muguri = createInstance(MUGURI_RV, s.turn, 1)
    const immune = createInstance(FULL_IMMUNE, s.turn, 1)
    const armor = createInstance(ARMOR_GREEN, s.turn, 1)
    const heavy = createInstance(HEAVY_ARMOR_GREEN, s.turn, 1)
    const superA = createInstance(SUPER_ARMOR_GREEN, s.turn, 1)
    const lowCost = createInstance(LOW_COST_NON_KAKUJIN, s.turn, 1)
    immune.isRested = true
    armor.isRested = true
    heavy.isRested = true
    superA.isRested = true
    lowCost.isRested = true
    s.players.p1.field.spirits.push(muguri)
    s.players.p2.field.spirits.push(immune, armor, heavy, superA, lowCost)
    refreshLevelAsOverrides(s)

    // メインステップでは回復禁止にならない
    s.phase = "main"
    assert(!refreshBlocked(s, "p2", immune, "magic"), "BS49-RV005-e2: メインステップでは回復可能")

    // アタックステップでは貫通ルール通りに判定される
    s.phase = "attack"
    assert(refreshBlocked(s, "p2", immune, "magic"), "BS49-RV005-e2: 名前の無い耐性(コスト6)は貫通されて回復不可")
    assert(refreshBlocked(s, "p2", armor, "magic"), "BS49-RV005-e2: 【装甲：緑】(コスト6)は貫通されて回復不可")
    assert(!refreshBlocked(s, "p2", heavy, "magic"), "BS49-RV005-e2: 【重装甲：緑】(コスト5)は防いで回復可能")
    assert(!refreshBlocked(s, "p2", superA, "magic"), "BS49-RV005-e2: 【超装甲：緑】(コスト5)は防いで回復可能")
    assert(!refreshBlocked(s, "p2", lowCost, "magic"), "BS49-RV005-e2: コスト4以下は対象外で回復可能")

    // Q7843: 効果による回復を試みても「できない」が優先される
    refreshSpirit(s, "p2", immune, "magic")
    assert(immune.isRested, "Q7843: 回復効果を使っても cantRefresh が優先されて回復しない")
    refreshSpirit(s, "p2", heavy, "magic")
    assert(!heavy.isRested, "BS49-RV005-e2: 【重装甲】で防いだスピリットは回復する")

    // cantRefresh の stoppedOnlyBy: []（全貫通）では【重装甲】【超装甲】も貫通して回復不可
    heavy.isRested = true
    s.timedEffects.push(
        {
            ownerPid: "p1",
            target: { kind: "instance", instanceId: heavy.instanceId },
            sourceType: "spirit",
            sourceColors: ["green"],
            until: "game",
            content: [{ type: "cantRefresh", pierce: { stoppedOnlyBy: [] } }],
        },
        {
            ownerPid: "p1",
            target: { kind: "instance", instanceId: superA.instanceId },
            sourceType: "spirit",
            sourceColors: ["green"],
            until: "game",
            content: [{ type: "cantRefresh", pierce: { stoppedOnlyBy: [] } }],
        },
    )
    assert(refreshBlocked(s, "p2", heavy, "magic"), "cantRefresh stoppedOnlyBy:[] × 【重装甲】: 貫通して回復不可")
    assert(refreshBlocked(s, "p2", superA, "magic"), "cantRefresh stoppedOnlyBy:[] × 【超装甲】: 貫通して回復不可")
}

console.log("=== 4. BS49-014 大凶龍ギガノマガツカミ（e1 破壊貫通・Q7770・非該当盤面 / e2 BP+10000） ===")
{
    // e1: 名前の無い耐性・【装甲：赤】は貫通して破壊し、自身を無料召喚
    for (const [label, targetId, shouldSurvive] of [
        ["名前の無い耐性", FULL_IMMUNE, false],
        ["【装甲：赤】", ARMOR_RED, false],
        ["【重装甲：赤】", HEAVY_ARMOR_RED, true],
        ["【超装甲：赤】", SUPER_ARMOR_RED, true],
    ] as const) {
        const s = setupBoard(`p2132-014-${targetId}`)
        s.players.p1.burst = GIGANOMAGATSUKAMI
        s.players.p1.burstSet = true
        s.players.p1.reserve = 5
        const tgt = createInstance(targetId, s.turn, 1)
        s.players.p2.field.spirits.push(tgt)
        refreshLevelAsOverrides(s)
        fireBurstOnEvent(s, "p1", "ownLifeDamaged", undefined, undefined, undefined)
        const onField = s.players.p2.field.spirits.some((x) => x.instanceId === tgt.instanceId)
        assert(onField === shouldSurvive, `BS49-014-e1 × ${label}: onField=${onField}`)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === GIGANOMAGATSUKAMI), `BS49-014-e1 × ${label}: 召喚される`)
    }

    // Q7770: 「フィールドに残る」効果を持つ相手は残れずに破壊される
    {
        const s = setupBoard("p2132-014-q7770")
        s.players.p1.burst = GIGANOMAGATSUKAMI
        s.players.p1.burstSet = true
        s.players.p1.reserve = 5
        const rem = createInstance(REMAIN_SPIRIT, s.turn, 1)
        s.players.p2.field.spirits.push(rem)
        refreshLevelAsOverrides(s)
        fireBurstOnEvent(s, "p1", "ownLifeDamaged", undefined, undefined, undefined)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === rem.instanceId), "Q7770: BS49-014に破壊されたBS41-030はフィールドに残れない")
        assert(s.players.p2.trashCards.includes(REMAIN_SPIRIT), "Q7770: BS41-030はトラッシュへ送られる")
    }

    // 非該当盤面（BP17000超のスピリットしかいない）では破壊しない
    {
        const s = setupBoard("p2132-014-overbp")
        s.players.p1.burst = GIGANOMAGATSUKAMI
        s.players.p1.burstSet = true
        s.players.p1.reserve = 5
        const big = createInstance(FULL_IMMUNE, s.turn, 1)
        s.players.p2.field.spirits.push(big)
        giveBp(s, big, 15000) // 5000 + 15000 = 20000 > 17000
        refreshLevelAsOverrides(s)
        fireBurstOnEvent(s, "p1", "ownLifeDamaged", undefined, undefined, undefined)
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "BS49-014-e1: BP17000超は破壊されない")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === GIGANOMAGATSUKAMI), "BS49-014-e1: 対象がいなくても召喚は行う")
    }

    // e2: Lv2・Lv3 で BP+10000、Lv1 では増えない
    {
        const s = setupBoard("p2132-014-e2")
        const giga = createInstance(GIGANOMAGATSUKAMI, s.turn, 1)
        s.players.p1.field.spirits.push(giga)
        refreshLevelAsOverrides(s)
        assert(effectiveBp(s, "p1", giga) === 7000, `BS49-014-e2: Lv1はBP7000（実際:${effectiveBp(s, "p1", giga)}）`)
        giga.cores = 3
        refreshLevelAsOverrides(s)
        assert(effectiveBp(s, "p1", giga) === 20000, `BS49-014-e2: Lv2はBP20000（実際:${effectiveBp(s, "p1", giga)}）`)
    }
}

console.log("=== 5. BS49-036 斬騎士ラグマンティス（e1 バースト耐性・e2 全貫通疲労+デッキ下+Q7798・e3 バースト封じ） ===")
{
    // e1: 自分のトラッシュに殻人スピリットがある間だけ、セット中のこのカードは相手の効果を受けない
    const s = setupBoard("p2132-036-e1")
    s.players.p2.burst = RAGMANTIS
    s.players.p2.burstSet = true
    assert(!burstCardIgnoresEffects(s, "p2", RAGMANTIS, "p1"), "BS49-036-e1: トラッシュ空では耐性なし")

    s.players.p2.trashCards.push(LOW_COST_NON_KAKUJIN)
    assert(!burstCardIgnoresEffects(s, "p2", RAGMANTIS, "p1"), "BS49-036-e1: 非殻人だけでは耐性なし")

    s.players.p2.trashCards.push(MUGURI_RV)
    assert(burstCardIgnoresEffects(s, "p2", RAGMANTIS, "p1"), "BS49-036-e1: トラッシュに殻人スピリットがあれば耐性あり")

    // 実際に相手のバーストデッキ戻し効果から守られる
    resolveAction(s, "p1", null, { type: "return", to: "deckBottom", target: "opponentBurst" }, undefined, ["red"], "spirit")
    assert(s.players.p2.burst === RAGMANTIS, "BS49-036-e1: 相手のバースト戻し効果を受けない")

    // e2: 【重装甲：緑】と【超装甲：緑】の2体を全貫通で疲労させ、1体をデッキ下に戻し、自身を無料召喚
    {
        const s2 = setupBoard("p2132-036-e2")
        s2.players.p1.burst = RAGMANTIS
        s2.players.p1.burstSet = true
        s2.players.p1.reserve = 5
        const heavy = createInstance(HEAVY_ARMOR_GREEN, s2.turn, 1)
        const superA = createInstance(SUPER_ARMOR_GREEN, s2.turn, 1)
        s2.players.p2.field.spirits.push(heavy, superA)
        refreshLevelAsOverrides(s2)
        fireBurstOnEvent(s2, "p1", "ownLifeDamaged", undefined, undefined, undefined)
        assert(s2.players.p2.field.spirits.length === 1, `BS49-036-e2: 2体疲労＋1体デッキ下で残り1体（実際:${s2.players.p2.field.spirits.length}）`)
        assert(s2.players.p2.field.spirits[0]!.isRested === true, "BS49-036-e2: 残った1体も疲労している")
        assert(s2.players.p1.field.spirits.some((x) => x.cardId === RAGMANTIS), "BS49-036-e2: ラグマンティスが召喚される")
    }

    // Q7798: 「フィールドに残る」効果を持つ相手（BS41-030）は BS49-036-e2 のデッキ戻しでもフィールドに残れる
    {
        const s3 = setupBoard("p2132-036-q7798")
        s3.players.p1.burst = RAGMANTIS
        s3.players.p1.burstSet = true
        s3.players.p1.reserve = 5
        const rem = createInstance(REMAIN_SPIRIT, s3.turn, 1)
        s3.players.p2.field.spirits.push(rem)
        refreshLevelAsOverrides(s3)
        fireBurstOnEvent(s3, "p1", "ownLifeDamaged", undefined, undefined, undefined)
        assert(s3.players.p2.field.spirits.some((x) => x.instanceId === rem.instanceId), "Q7798: BS41-030はBS49-036のデッキ戻しでフィールドに残れる")
    }

    // e3: Lv2/3 アタック/ブロック時に相手のバーストは発動できない（Lv1 では封じない）
    {
        const s4 = setupBoard("p2132-036-e3")
        s4.phase = "attack"
        const rag = createInstance(RAGMANTIS, s4.turn, 1) // Lv1
        s4.players.p1.field.spirits.push(rag)
        refreshLevelAsOverrides(s4)
        act(s4, "p1", { type: "attack", instanceId: rag.instanceId })
        assert(!lockedFor(s4, "p2", "burst"), "BS49-036-e3: Lv1のアタック中は相手バーストを封じない")

        const s5 = setupBoard("p2132-036-e3-lv2")
        s5.phase = "attack"
        const rag2 = createInstance(RAGMANTIS, s5.turn, 3) // Lv2
        s5.players.p1.field.spirits.push(rag2)
        refreshLevelAsOverrides(s5)
        act(s5, "p1", { type: "attack", instanceId: rag2.instanceId })
        assert(lockedFor(s5, "p2", "burst"), "BS49-036-e3: Lv2のアタック中は相手バーストを発動できない")
    }
}

console.log("すべてのチェックに合格しました 🎉（part2132）")
