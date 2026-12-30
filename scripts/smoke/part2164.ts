// smoke パート2164（神話ブレイヴ 2段目：【ネクサス合体中】の【神技】【神域】・validate-cards。docs/design/SAGA_BRAVE.md §6.1）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    endTurn,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardDataSource } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { canPayResolve } from "../../server/src/logic/actions/pay"
import { usableGrandwalkerSkills } from "../../server/src/logic/grandwalker/skill"
import { setCardLookup } from "../../shared/cardDb"
import { grandwalkerAbilities, grandwalkerSkillCost, grandwalkerSkills, isGrandwalkerSkillEffect } from "../../shared/rules"
import { validateCards } from "../validate-cards"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const APOLLON = "BS44-X07" // 創界神アポローン（創界神ネクサス・Lv1:0コア・Lv2:5コア）
const COST_MOD_OPP = "BS46-X08" // 相手の創界神ネクサスの【神技】必要コアを+3する（Lv4）

const TEST_SPIRIT_C4 = "ZTEST2164-SPIRIT-C4"
const TEST_ARMOR_BLUE = "ZTEST2164-ARMOR-BLUE"
const TEST_SKILL_WATCH = "ZTEST2164-SKILL-WATCH"
const TEST_SAGA_SKILL = "ZTEST2164-SAGA-SKILL"
const TEST_SAGA_DOMAIN = "ZTEST2164-SAGA-DOMAIN"

const TEST_IDS = [TEST_SPIRIT_C4, TEST_ARMOR_BLUE, TEST_SKILL_WATCH, TEST_SAGA_SKILL, TEST_SAGA_DOMAIN]

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_SPIRIT_C4, {
        ...base,
        cardId: TEST_SPIRIT_C4,
        name: "テスト合体先スピリットC4",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_ARMOR_BLUE, {
        ...base,
        cardId: TEST_ARMOR_BLUE,
        name: "テスト重装甲青スピリット",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        effect: "Lv1【重装甲：青】",
        effects: [
            {
                id: `${TEST_ARMOR_BLUE}-e1`,
                kind: "keyword",
                keyword: "heavyArmor",
                levels: [1],
                colors: ["blue"],
            },
        ],
    })
    CARD_DB.set(TEST_SKILL_WATCH, {
        ...base,
        cardId: TEST_SKILL_WATCH,
        name: "テスト神技監視スピリット",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        effect: "Lv1『相手の【神技】発揮後』デッキから1枚ドローする。",
        effects: [
            {
                id: `${TEST_SKILL_WATCH}-e1`,
                kind: "fieldEvent",
                event: "anyGrandwalkerSkill",
                subjectSide: "opponent",
                selfMode: "source",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    })
    const sagaSkill: CardDataSource = {
        cardId: TEST_SAGA_SKILL,
        name: "テスト神話ブレイヴ・神技",
        type: "brave",
        braveKind: "saga",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["神話", "星竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "X",
        limited: false,
        braveConditionText: "コスト4以上",
        braveCondition: { minCost: 4 },
        nexusBraveConditionText: "「アポローン」＆創界神ネクサス",
        nexusBraveCondition: { side: "own", nameIncludes: "アポローン" },
        effect:
            "合体条件：コスト4以上\n" +
            "【ネクサス合体中】\n" +
            "【神技：2】フラッシュ『自分のメインステップ』\n" +
            "ターンに1回、このネクサスのコア2個をボイドに置くことで、自分はデッキから1枚ドローする。\n" +
            "【神技：1】フラッシュ『自分のメインステップ』\n" +
            "このネクサスのコア1個をボイドに置くことで、BP5000以下の相手のスピリット1体を破壊する。",
        effects: [
            {
                id: `${TEST_SAGA_SKILL}-e1`,
                kind: "activated",
                levels: null,
                timing: "main",
                whileCombined: true,
                hostKinds: ["grandwalker"],
                ability: "skill",
                oncePerTurn: true,
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 2 },
                    then: { type: "draw", count: 1 },
                },
            },
            {
                id: `${TEST_SAGA_SKILL}-e2`,
                kind: "activated",
                levels: null,
                timing: "main",
                whileCombined: true,
                hostKinds: ["grandwalker"],
                ability: "skill",
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 1 },
                    then: { type: "destroy", count: 1, filter: { maxBp: 5000 } },
                },
            },
        ],
    }
    const sagaDomain: CardDataSource = {
        cardId: TEST_SAGA_DOMAIN,
        name: "テスト神話ブレイヴ・神域",
        type: "brave",
        braveKind: "saga",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["神話", "星竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "M",
        limited: false,
        braveConditionText: "コスト4以上",
        braveCondition: { minCost: 4 },
        nexusBraveConditionText: "「アポローン」＆創界神ネクサス",
        nexusBraveCondition: { side: "own", nameIncludes: "アポローン" },
        effect:
            "合体条件：コスト4以上\n" +
            "【ネクサス合体中】\n" +
            "【神域】〔このネクサスにコア3個以上〕\n" +
            "自分のスピリットすべてをBP+5000する。",
        effects: [
            {
                id: `${TEST_SAGA_DOMAIN}-e1`,
                kind: "aura",
                levels: null,
                whileCombined: true,
                hostKinds: ["grandwalker"],
                ability: "domain",
                aura: {
                    type: "bp",
                    target: "ownAll",
                    amount: 5000,
                    condition: { grandwalkers: { side: "own", self: true, minCores: 3 } },
                },
            },
        ],
    }
    CARD_DB.set(TEST_SAGA_SKILL, sagaSkill)
    CARD_DB.set(TEST_SAGA_DOMAIN, sagaDomain)
    setCardLookup(getCard)
}

function cleanupTestCards(): void {
    for (const id of TEST_IDS) CARD_DB.delete(id)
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineOnto(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

registerTestCards()
try {
    console.log("=== 前提: 実カード確認 ===")
    {
        assert(getCard(APOLLON).nexusKind === "grandwalker" && getCard(APOLLON).name === "創界神アポローン", "APOLLONは創界神アポローン")
        assert(getCard(COST_MOD_OPP).name.length > 0 && getCard(COST_MOD_OPP).effects.some((e) => e.kind === "grandwalkerSkillCostMod"), "COST_MOD_OPPはgrandwalkerSkillCostModを持つ")
    }

    console.log("=== 1. 【神技】：合体先のコアで払って発揮／ターン1回／【神技】発揮後の誘発 ===")
    {
        const s = game("saga-skill-1")
        const gw = putGw(s, "p1", APOLLON, 4)
        const brave = combineOnto(s, "p1", gw, TEST_SAGA_SKILL)
        const watch = putSpirit(s, "p2", TEST_SKILL_WATCH, 1)
        assert(watch.cores === 1, "監視スピリット配置済み")

        // 入口：grandwalkerAbilities と grandwalkerSkills に合体中ブレイヴの【神技】が出る
        const abil = grandwalkerAbilities(s.players.p1, gw, "skill")
        assert(abil.some((x) => x.source.instanceId === brave.instanceId && x.effect.id === `${TEST_SAGA_SKILL}-e1`), "grandwalkerAbilitiesにブレイヴの【神技】が含まれる")
        const uiSkills = grandwalkerSkills(s, "p1", gw)
        const e1Btn = uiSkills.find((x) => x.effectId === `${TEST_SAGA_SKILL}-e1`)
        assert(e1Btn !== undefined && e1Btn.cost === 2 && e1Btn.missing === 0 && e1Btn.instanceId === brave.instanceId, "grandwalkerSkillsにブレイヴのinstanceIdとcost=2が出る")

        // isGrandwalkerSkillEffect も合体先の名前で当たる
        assert(isGrandwalkerSkillEffect(s, "p1", TEST_SAGA_SKILL, `${TEST_SAGA_SKILL}-e1`, "創界神アポローン"), "isGrandwalkerSkillEffectが合体先名で一致")

        const p1HandBefore = s.players.p1.hand.length
        const p2HandBefore = s.players.p2.hand.length
        const r1 = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(r1 === null, `ブレイヴの【神技：2】を発揮できる（err=${String(r1)}）`)
        assert(gw.cores === 2, `合体先のコアが4→2に減る（got=${gw.cores}）`)
        assert(s.players.p1.hand.length === p1HandBefore + 1, "p1が1枚ドローした")
        assert(s.players.p2.hand.length === p2HandBefore + 1, "相手の『相手の【神技】発揮後』誘発が動いた")

        // ターンに1回：同ターン2回目は断る
        const r2 = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(r2 !== null, "ターンに1回の【神技】は同ターン2回目を断る")
        assert(gw.cores === 2, "断られたときはコアが減らない")

        // 次の自分のターンなら再び使える
        endTurn(s)
        endTurn(s)
        const r3 = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(r3 === null && gw.cores === 0, "次の自分ターンに再び発揮でき、コア2→0")
    }

    console.log("=== 2. 【神技】：コア不足で断る／Nを変える効果が効く ===")
    {
        const s = game("saga-skill-2")
        const gw = putGw(s, "p1", APOLLON, 1)
        const brave = combineOnto(s, "p1", gw, TEST_SAGA_SKILL)

        // コア1個では【神技：2】が不足（missing=1）
        const e1Short = grandwalkerSkills(s, "p1", gw).find((x) => x.effectId === `${TEST_SAGA_SKILL}-e1`)
        assert(e1Short !== undefined && e1Short.cost === 2 && e1Short.missing === 1, `コア不足時はmissing=1（got=${JSON.stringify(e1Short)}）`)
        const failShort = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(failShort !== null && gw.cores === 1, "コア不足で断り、コアは減らない")

        // 相手の grandwalkerSkillCostMod（+3）が合体中ブレイヴの【神技】にも効く
        gw.cores = 4
        const oppMod = putSpirit(s, "p2", COST_MOD_OPP, 10) // Lv4で相手創界神の【神技】+3
        assert(oppMod.cores === 10, "相手コスト増加スピリットLv4配置")
        assert(grandwalkerSkillCost(s, "p1", gw, 2) === 5, "N+3で2→5")
        const e1Mod = grandwalkerSkills(s, "p1", gw).find((x) => x.effectId === `${TEST_SAGA_SKILL}-e1`)
        assert(e1Mod !== undefined && e1Mod.cost === 5 && e1Mod.missing === 1, `N変更後はcost=5, missing=1（got=${JSON.stringify(e1Mod)}）`)
        const failMod = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(failMod !== null && gw.cores === 4, "4コアでは+3された【神技：2】(5コア)を払えず断る")

        gw.cores = 5
        const okMod = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(okMod === null && gw.cores === 0, "5コアあれば変更後の5個を払って発揮できる")
    }

    console.log("=== 3. 【神技】：効果の色（合体先＋ブレイヴの色）・種類（ネクサス）＆ 合体先効果無効化 ===")
    {
        const s = game("saga-skill-3")
        const gw = putGw(s, "p1", APOLLON, 3)
        const brave = combineOnto(s, "p1", gw, TEST_SAGA_SKILL) // 青の神話ブレイヴ
        const armored = putSpirit(s, "p2", TEST_ARMOR_BLUE, 1) // 【装甲：青】BP3000

        // 合体先の創界神ネクサスはブレイヴの青を持つので、【装甲：青】の相手スピリットしかいないときは対象不可で発揮できない
        const blocked = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: `${TEST_SAGA_SKILL}-e2` })
        assert(blocked !== null && s.players.p2.field.spirits.some((sp) => sp.instanceId === armored.instanceId), "青の装甲持ちには破壊対象が取れず【神技：1】は不成立")

        // 合体先創界神ネクサスの効果が無効化されていると、ブレイヴの【神技】も使えない
        gw.effectsDisabledContinuous = true
        const disabled = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(disabled !== null, "合体先創界神ネクサスの効果無効化中はブレイヴの【神技】も使えない")
    }

    console.log("=== 4. 【神技】：スピリット合体中・スピリット状態では使えない ===")
    {
        const s = game("saga-skill-4")
        const sp = putSpirit(s, "p1", TEST_SPIRIT_C4, 4)
        const braveOnSpirit = combineOnto(s, "p1", sp, TEST_SAGA_SKILL)
        const rSp = handleAction(s, "p1", { type: "activateAbility", instanceId: braveOnSpirit.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(rSp !== null, "スピリットと合体中は【ネクサス合体中】の【神技】を使えない")

        const braveAsSpirit = putSpirit(s, "p1", TEST_SAGA_SKILL, 4)
        const rSolo = handleAction(s, "p1", { type: "activateAbility", instanceId: braveAsSpirit.instanceId, effectId: `${TEST_SAGA_SKILL}-e1` })
        assert(rSolo !== null, "スピリット状態のときは【ネクサス合体中】の【神技】を使えない")
    }

    console.log("=== 5. usableGrandwalkerSkills（コアを払ったものとして発揮）にブレイヴの【神技】も出る ===")
    {
        const s = game("saga-skill-5")
        const gw = putGw(s, "p1", APOLLON, 1) // 1コア（通常は【神技：2】を払えないが treatedAsPaid なら使える）
        const brave = combineOnto(s, "p1", gw, TEST_SAGA_SKILL)
        const skills = usableGrandwalkerSkills(s, "p1", gw, 0, canPayResolve, null)
        assert(skills.some((e) => e.id === `${TEST_SAGA_SKILL}-e1`), "usableGrandwalkerSkillsにブレイヴの【神技：2】が出る")

        const handBefore = s.players.p1.hand.length
        resolveAction(s, "p1", gw, { type: "useGrandwalkerSkill", paidBy: "treatedAsPaid", treatedCount: null, targetGrandwalkerId: gw.instanceId }, undefined, undefined, undefined, `${TEST_SAGA_SKILL}-e1`)
        assert(s.players.p1.hand.length === handBefore + 1, "useGrandwalkerSkill(treatedAsPaid)でブレイヴの【神技】が発揮して1枚ドロー")
        assert(gw.cores === 1, "コアを払ったものとして発揮したので合体先のコアは減らない")
        assert(brave.activatedUsedTurn?.[`${TEST_SAGA_SKILL}-e1`] === s.turn, "ターン1回の記録はブレイヴ側に刻まれる")
        assert(!usableGrandwalkerSkills(s, "p1", gw, 0, canPayResolve, null).some((e) => e.id === `${TEST_SAGA_SKILL}-e1`), "使用済みになったブレイヴの【神技】は再び候補に出ない")
    }

    console.log("=== 6. 【神域】：合体先のコアで判定／満たさない／スピリット合体中・スピリット状態では働かない ===")
    {
        const s = game("saga-domain-6")
        const gw = putGw(s, "p1", APOLLON, 2)
        const brave = combineOnto(s, "p1", gw, TEST_SAGA_DOMAIN)
        const ally = putSpirit(s, "p1", VANILLA, 1)
        const baseBp = effectiveBp(s, "p1", ally)

        // 合体先コア2個：〔このネクサスにコア3個以上〕を満たさず働かない
        assert(baseBp === getCard(VANILLA).levels[0]!.bp, `合体先コア2個では【神域】が働かない（got=${baseBp}）`)

        // 合体先コア3個：条件を満たしてBP+5000
        gw.cores = 3
        refreshLevelAsOverrides(s)
        assert(effectiveBp(s, "p1", ally) === baseBp + 5000, `合体先コア3個で【神域】が働きBP+5000（got=${effectiveBp(s, "p1", ally)}）`)

        // 合体先創界神ネクサスが無効化されると【神域】も止まる
        gw.effectsDisabledContinuous = true
        assert(effectiveBp(s, "p1", ally) === baseBp, "合体先の効果無効化中はブレイヴの【神域】も働かない")
        gw.effectsDisabledContinuous = false

        // スピリットと合体中（スピリットにコア3個以上あっても働かない）
        const s2 = game("saga-domain-spirit")
        const hostSp = putSpirit(s2, "p1", TEST_SPIRIT_C4, 5)
        combineOnto(s2, "p1", hostSp, TEST_SAGA_DOMAIN)
        const ally2 = putSpirit(s2, "p1", VANILLA, 1)
        assert(effectiveBp(s2, "p1", ally2) === getCard(VANILLA).levels[0]!.bp, "スピリットと合体中は【ネクサス合体中】の【神域】が働かない")

        // スピリット状態（コア3個以上あっても働かない）
        const s3 = game("saga-domain-solo")
        putSpirit(s3, "p1", TEST_SAGA_DOMAIN, 5)
        const ally3 = putSpirit(s3, "p1", VANILLA, 1)
        assert(effectiveBp(s3, "p1", ally3) === getCard(VANILLA).levels[0]!.bp, "スピリット状態のときは【ネクサス合体中】の【神域】が働かない")
        assert(brave.braveCombined === true, "確認用")
    }

    console.log("=== 7. 検査（validateCards）：ability 欠落・食い違いを落とす ===")
    {
        const okSkill = getCard(TEST_SAGA_SKILL)
        const okDomain = getCard(TEST_SAGA_DOMAIN)
        assert(validateCards([okSkill, okDomain]).length === 0, `正しい神話ブレイヴ2枚は0件（got=${JSON.stringify(validateCards([okSkill, okDomain]))}）`)

        // ability 欠落
        const missingAbility = structuredClone(okSkill) as unknown as Record<string, unknown>
        const missingEffects = structuredClone(okSkill.effects) as unknown as Record<string, unknown>[]
        delete missingEffects[0]!["ability"]
        missingAbility["effects"] = missingEffects
        const missIssues = validateCards([missingAbility as unknown as CardData])
        assert(missIssues.some((i) => i.message.includes("ability が無い")), `ability 欠落を落とす（got=${JSON.stringify(missIssues)}）`)

        // ability:"skill" なのに grandwalkerCores の支払いが無い
        const skillNoPay = structuredClone(okSkill) as unknown as Record<string, unknown>
        const skillNoPayEffects = structuredClone(okSkill.effects) as unknown as Record<string, unknown>[]
        skillNoPayEffects[0]!["action"] = { type: "draw", count: 1 }
        skillNoPay["effects"] = skillNoPayEffects
        const skillNoPayIssues = validateCards([skillNoPay as unknown as CardData])
        assert(skillNoPayIssues.some((i) => i.message.includes("grandwalkerCores")), `skill と支払い欠落の食い違いを落とす（got=${JSON.stringify(skillNoPayIssues)}）`)

        // 支払うコア数と効果文の【神技：N】が食い違う
        const wrongCount = structuredClone(okSkill)
        wrongCount.effect = wrongCount.effect.replace("【神技：2】", "【神技：3】")
        const wrongCountIssues = validateCards([wrongCount])
        assert(wrongCountIssues.some((i) => i.message.includes("【神技：2】が無い")), `【神技：N】の数値食い違いを落とす（got=${JSON.stringify(wrongCountIssues)}）`)

        // ability:"domain" なのに効果文に【神域】が無い
        const domainNoHeading = structuredClone(okDomain)
        domainNoHeading.effect = domainNoHeading.effect.replace("【神域】", "")
        const domainIssues = validateCards([domainNoHeading])
        assert(domainIssues.some((i) => i.message.includes("【神域】が無い")), `domain と【神域】見出し欠落の食い違いを落とす（got=${JSON.stringify(domainIssues)}）`)
    }

    console.log("すべてのチェックに合格しました 🎉（part2164）")
} finally {
    cleanupTestCards()
}
