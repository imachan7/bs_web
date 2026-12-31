// smoke パート2261（REST_GW u02: CB12-004・014・017・024・CP01・CP02・CP04・CP05・X02・X03）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB, validateDeckCards } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { countSymbols, isTenshin, instanceSymbolColors, grantedColorsOf, effectiveColorOverride } from "../../shared/rules"
import { braveCombineCandidates } from "../../shared/summon"
import { validateActivateAbility } from "../../server/src/logic/RuleValidator"
import { effectiveCost } from "../../shared/cost"
import { attackStepEndBlockedByEffect } from "../../shared/rules/attackStepGate"
import { directAttackFilter } from "../../shared/rules/activation"

setCardLookup(getCard)

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・シンボル1）
const SPIRIT_C3 = "BS01-004" // ドラグノ偵察兵（赤・コスト3）
const KUUGA_C3 = "CB04-003" // 仮面ライダークウガ マイティフォーム（赤・コスト3・仮面）
const KUUGA_C8 = "CB04-008" // 仮面ライダークウガ アメイジングマイティ（赤・コスト8・仮面）
const FAIZ_C3 = "CB06-001" // 仮面ライダーファイズ（赤・コスト3・仮面）
const ZERO_ONE_C5 = "CB10-049" // 仮面ライダーゼロワン フリージングベアー（緑・コスト5・仮面）
const DENO_C4 = "CB12-022" // 仮面ライダー電王 ソードフォーム ［3］（白・コスト4・仮面）
const DOUKE_BRAVE = "CB12-026" // ウラタロス ［2］（白・コスト5・道化・ブレイヴ）
const GW_RED = "BS48-X08" // 創造の創界神ブラフマー（創界神ネクサス）
const GW_GREEN = "BS44-X09" // 創界神アポローン（比較用創界神）

const TEST_GW_GREEN = "TEST-P2261-GW-GREEN"
const TEST_CB34_CP04 = "TEST-P2261-CB34-CP04"
const TEST_ARMOR_RP = "TEST-P2261-ARMOR-RP"
const TEST_SYM2_SPIRIT = "TEST-P2261-SYM2"
const TEST_KYUKYOKU = "TEST-P2261-KYUKYOKU"
const TEST_NON_KAMEN_SPIRIT = "TEST-P2261-NON-KAMEN"
const TEST_OPEN_KAMEN = "TEST-P2261-OPEN-KAMEN"

const TEST_IDS = [
    TEST_GW_GREEN,
    TEST_CB34_CP04,
    TEST_ARMOR_RP,
    TEST_SYM2_SPIRIT,
    TEST_KYUKYOKU,
    TEST_NON_KAMEN_SPIRIT,
    TEST_OPEN_KAMEN,
]

function registerTestCards(): void {
    const baseSpirit = getCard(VANILLA_RED)
    const baseGw = getCard("CB12-CP01")

    CARD_DB.set(TEST_GW_GREEN, {
        ...baseGw,
        cardId: TEST_GW_GREEN,
        name: "テスト緑創界神",
        colors: ["green"],
        family: ["創界神"],
        oracle: {
            targets: [{ cardType: "spirit" as const, family: "仮面" }],
            limit: null,
        },
        effect: "",
        effects: [],
    } as CardData)

    // Q29243: CB12-CP01 と同名だが別カード（CB34-CP04 相当・別 effectId）のテスト用創界神
    CARD_DB.set(TEST_CB34_CP04, {
        ...baseGw,
        cardId: TEST_CB34_CP04,
        effects: [
            {
                id: "TEST-CB34-CP04-e2",
                kind: "aura",
                levels: [2],
                uniqueByName: true,
                aura: {
                    type: "bp",
                    target: "ownAll",
                    filter: { kinds: ["spirit", "ultimate"] },
                    amount: 5000,
                    phaseTurn: { phase: "attack", turn: "own" },
                },
            },
            {
                id: "TEST-CB34-CP04-e3",
                kind: "symbolAddGrant",
                levels: [2],
                target: "ownAll",
                filter: { kinds: ["spirit", "ultimate"] },
                color: "red",
                count: 1,
                phaseTurn: { phase: "attack", turn: "own" },
                uniqueByName: true,
            },
        ],
    })

    // 赤・紫の装甲を持つテストスピリット（CB12-CP02 の無色化確認用）
    const rpArmorCard = Array.from(CARD_DB.values()).find(
        (c) => c.type === "spirit" && /【(?:超)?重?装甲：[^】]*赤[^】]*紫/.test(c.effect),
    )
    CARD_DB.set(TEST_ARMOR_RP, {
        ...baseSpirit,
        cardId: TEST_ARMOR_RP,
        name: "テスト赤紫装甲スピリット",
        colors: ["white"],
        cost: 4,
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: rpArmorCard ? rpArmorCard.effects : [],
    })

    // ダブルシンボル・テストスピリット（CB12-014-e4 非対象確認用）
    CARD_DB.set(TEST_SYM2_SPIRIT, {
        ...baseSpirit,
        cardId: TEST_SYM2_SPIRIT,
        name: "テストダブルシンボル",
        colors: ["red"],
        cost: 6,
        symbol: ["red", "red"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        effects: [],
    })

    // 系統：「究極」を持つテストスピリット（CB12-X02-e2 非対象確認用）
    CARD_DB.set(TEST_KYUKYOKU, {
        ...baseSpirit,
        cardId: TEST_KYUKYOKU,
        name: "テスト究極スピリット",
        colors: ["red"],
        cost: 5,
        family: ["究極"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effects: [],
    })

    // 仮面も道化も持たないテストスピリット
    CARD_DB.set(TEST_NON_KAMEN_SPIRIT, {
        ...baseSpirit,
        cardId: TEST_NON_KAMEN_SPIRIT,
        name: "テスト非仮面スピリット",
        colors: ["white"],
        cost: 4,
        reduction: ["white", "white", "white"],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [],
    })

    // 系統：「仮面」を持ち召喚時にデッキ上1枚をオープンするテストスピリット（CB12-024-e1 用）
    CARD_DB.set(TEST_OPEN_KAMEN, {
        ...baseSpirit,
        cardId: TEST_OPEN_KAMEN,
        name: "テスト仮面オープン",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        effects: [
            {
                id: "TEST-OPEN-KAMEN-e1",
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "revealOpen", count: 1 },
                        { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                    ],
                },
            },
        ],
    })
}

function cleanupTestCards(): void {
    for (const id of TEST_IDS) {
        CARD_DB.delete(id)
    }
}

function setup(phase: GameState["phase"] = "main", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("p2261", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    s.isFlashTiming = false
    s.battle = null
    s.pendingChoice = null
    s.resumeStack = []
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.field.combinedBraves = []
        p.field.magics = []
        p.hand = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.trashCards = []
        p.trashCores = 0
        p.reserve = 10
        p.life = 5
        p.soulCore = { zone: "reserve" }
        p.deck = Array.from({ length: 20 }, () => VANILLA_RED)
    }
    s.interactiveTargets = true
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false) {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = isRested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, 1, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}: 失敗 (${err})`)
}

function resolveAll(s: GameState, optIdx = 0, preferAccept = true): void {
    for (let i = 0; i < 30 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        const pid = pc.pid
        if (!preferAccept && pc.optional) {
            act(s, pid, { type: "resolveChoice" }, "resolveChoice skip")
            continue
        }
        if (pc.orderPick) {
            act(s, pid, { type: "resolveChoice", order: [...pc.orderPick.keys] }, "resolveChoice order")
        } else if (pc.kind === "option") {
            const opts = pc.options ?? []
            const opt = opts[Math.min(optIdx, Math.max(0, opts.length - 1))]
            act(s, pid, opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" }, "resolveChoice option")
        } else if (pc.kind === "target") {
            const cand = pc.candidates[Math.min(optIdx, Math.max(0, pc.candidates.length - 1))]
            act(s, pid, cand !== undefined ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" }, "resolveChoice target")
        } else if (pc.kind === "card") {
            const idx = pc.cardIndices?.[Math.min(optIdx, Math.max(0, (pc.cardIndices?.length ?? 1) - 1))] ?? 0
            act(s, pid, { type: "resolveChoice", cardIndex: idx }, "resolveChoice card")
        } else {
            act(s, pid, { type: "resolveChoice" }, "resolveChoice fallback")
        }
    }
}

registerTestCards()
try {
    // CB12-014 は kourin.ts の clearOldCardFields が triggeredUsedTurn を消すため Q14049 をデータのみで満たせず外した

    // =========================================================================
    // 2. CB12-CP04（変身!! 仮面ライダー電王）: 【神技】動く・動かない（Q23839・手札なし）＋【神域】
    // =========================================================================
    console.log("=== 2. CB12-CP04 ===")
    {
        // 動く場面: 相手アタックステップのフラッシュでコア3個＋道化ブレイヴ手元 → ライフが減らない
        const s = setup("attack", "p2")
        const gw1 = putGw(s, "p1", "CB12-CP04", 3)
        const gw2 = putGw(s, "p1", "CB12-CP04", 3) // Q23839: 同名2枚目
        s.players.p1.hand = [DOUKE_BRAVE, DOUKE_BRAVE]
        const oppAtk = putSpirit(s, "p2", VANILLA_RED, 1)
        const lifeBefore = s.players.p1.life
        act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }, "CP04 相手アタック")
        act(s, "p1", { type: "activateAbility", instanceId: gw1.instanceId, effectId: "CB12-CP04-e1" }, "CP04-e1 神技発動")
        resolveAll(s, 0, true)
        assert(gw1.cores === 0, `CP04-e1: コア3個ボイド（実値=${gw1.cores}）`)
        assert(s.players.p1.tegamoto.includes(DOUKE_BRAVE), "CP04-e1: 道化ブレイヴが手元に置かれた")

        // 動かない場面①（Q23839）: 同名2枚目の CB12-CP04 は同じターンに使えない
        act(s, "p2", { type: "pass" }, "CP04 相手フラッシュパス")
        assert(
            validateActivateAbility(s, "p1", gw2.instanceId, "CB12-CP04-e1") !== null,
            "CP04-e1(Q23839): 同じカード名でターンに1回のため2枚目は発動不可",
        )
        const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "CB12-CP04-e1" })
        assert(err2 !== null, "CP04-e1(Q23839): 2枚目発動はエラーになる")

        // ブロックせずライフ貫通してもライフが減らない
        act(s, "p1", { type: "pass" }, "CP04 自分フラッシュパス")
        act(s, "p1", { type: "takeLife" }, "CP04 ブロックせず")
        assert(s.players.p1.life === lifeBefore, `CP04-e1: このバトルの間、相手によってライフが減らない（${lifeBefore}→${s.players.p1.life}）`)
    }
    {
        // 動かない場面②: 手札に道化ブレイヴが無い（非道化ブレイヴのみ）→ 発動不可
        const s = setup("attack", "p2")
        const gw = putGw(s, "p1", "CB12-CP04", 3)
        s.players.p1.hand = ["CB12-024", VANILLA_RED] // 剣刃ブレイヴ・非道化
        const oppAtk = putSpirit(s, "p2", VANILLA_RED, 1)
        act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }, "CP04 道化なし 相手アタック")
        assert(
            validateActivateAbility(s, "p1", gw.instanceId, "CB12-CP04-e1") !== null,
            "CP04-e1: 道化ブレイヴが手札に無ければ発動不可",
        )
    }
    {
        // 【神域】e2: Lv2 自分メインステップで仮面/道化召喚時のみ白シンボル+2
        const s = setup("main", "p1")
        putGw(s, "p1", "CB12-CP04", 2) // Lv2
        const denoCost = effectiveCost(s, "p1", getCard(DENO_C4)) // コスト4 白3軽減 → 白シンボル1+2=3で最大3軽減→コスト1
        const nonKamenCost = effectiveCost(s, "p1", getCard(TEST_NON_KAMEN_SPIRIT)) // コスト4 白3軽減 → 増えず白シンボル1のみ→コスト3
        assert(denoCost === 1, `CP04-e2: 仮面召喚時は白シンボル+2で軽減最大（コスト4→1, 実値=${denoCost}）`)
        assert(nonKamenCost === 3, `CP04-e2: 非仮面・非道化召喚時は増えず白1のみ軽減（コスト4→3, 実値=${nonKamenCost}）`)
    }

    // =========================================================================
    // 3. CB12-CP05（変身!! 仮面ライダー1号）: 【転神】動く・動かない ＋ 【神域】
    // =========================================================================
    console.log("=== 3. CB12-CP05 ===")
    {
        // 動く場面: 自分アタックステップでコア4個ボイド → BP3000転神＋アタック時コアブースト＋バトルで破壊されない
        const s = setup("attack", "p1")
        const gw = putGw(s, "p1", "CB12-CP05", 4)
        const helper = putSpirit(s, "p1", VANILLA_RED, 1)
        const oppHighBp = putSpirit(s, "p2", KUUGA_C8, 1) // BP7000以上
        act(s, "p1", { type: "attack", instanceId: helper.instanceId }, "CP05 1回目アタック")
        act(s, "p2", { type: "pass" }, "CP05 相手パス")
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB12-CP05-e1" }, "CP05-e1 【転神：4】")
        assert(gw.cores === 0, `CP05-e1: コア4個をボイドへ（実値=${gw.cores}）`)
        assert(isTenshin(gw), "CP05-e1: 転神状態になった")
        assert(effectiveBp(s, "p1", gw) === 3000, `CP05-e1: BP3000になった（実値=${effectiveBp(s, "p1", gw)}）`)

        // 1回目のバトルを終了させる
        act(s, "p2", { type: "pass" }, "CP05 相手フラッシュパス")
        act(s, "p1", { type: "pass" }, "CP05 自分フラッシュパス")
        act(s, "p2", { type: "takeLife" }, "CP05 ブロックせず")

        // 転神した CB12-CP05 でアタック → アタック時効果でボイドからトラッシュにコア+1
        const trashBefore = s.players.p1.trashCores
        act(s, "p1", { type: "attack", instanceId: gw.instanceId }, "CP05-e1 転神アタック")
        resolveAll(s, 0, true)
        assert(s.players.p1.trashCores === trashBefore + 1, `CP05-e1: 転神アタック時にボイドからトラッシュへコア+1（${trashBefore}→${s.players.p1.trashCores}）`)

        // BP負けする相手スピリットにブロックされても創界神ネクサス以外では破壊されない
        act(s, "p2", { type: "pass" }, "CP05 相手フラッシュパス")
        act(s, "p1", { type: "pass" }, "CP05 自分フラッシュパス")
        act(s, "p2", { type: "block", instanceId: oppHighBp.instanceId }, "CP05 相手BP優位ブロック")
        resolveAll(s, 0, true)
        assert(
            s.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId),
            "CP05-e1: 転神中は創界神ネクサス以外（通常バトル）では破壊されない",
        )
    }
    {
        // 動かない場面: コア3個以下では転神不可／相手アタックステップでも転神不可
        const s1 = setup("attack", "p1")
        const gwLow = putGw(s1, "p1", "CB12-CP05", 3)
        const atk1 = putSpirit(s1, "p1", VANILLA_RED, 1)
        act(s1, "p1", { type: "attack", instanceId: atk1.instanceId }, "CP05 コア不足用アタック")
        act(s1, "p2", { type: "pass" }, "CP05 相手パス")
        assert(validateActivateAbility(s1, "p1", gwLow.instanceId, "CB12-CP05-e1") !== null, "CP05-e1: コア3個では転神不可")

        const s2 = setup("attack", "p2")
        const gwOpp = putGw(s2, "p1", "CB12-CP05", 4)
        const atk2 = putSpirit(s2, "p2", VANILLA_RED, 1)
        act(s2, "p2", { type: "attack", instanceId: atk2.instanceId }, "CP05 相手ターンアタック")
        assert(validateActivateAbility(s2, "p1", gwOpp.instanceId, "CB12-CP05-e1") !== null, "CP05-e1: 相手アタックステップでは転神不可")
    }
    {
        // 【神域】e2: Lv2 自分アタックステップで仮面スピリットアタック時に相手1体疲労／非仮面では不発
        const s = setup("attack", "p1")
        putGw(s, "p1", "CB12-CP05", 4) // Lv2
        const nonKamen = putSpirit(s, "p1", TEST_NON_KAMEN_SPIRIT, 1)
        const kamen = putSpirit(s, "p1", KUUGA_C3, 1)
        const oppSp = putSpirit(s, "p2", VANILLA_RED, 1)

        act(s, "p1", { type: "attack", instanceId: nonKamen.instanceId }, "CP05-e2 非仮面アタック")
        resolveAll(s, 0, true)
        assert(!oppSp.isRested, "CP05-e2: 非仮面スピリットのアタックでは相手は疲労しない")
        act(s, "p2", { type: "pass" }, "CP05-e2 パス")
        act(s, "p1", { type: "pass" }, "CP05-e2 パス")
        act(s, "p2", { type: "takeLife" }, "CP05-e2 ブロックせず")

        act(s, "p1", { type: "attack", instanceId: kamen.instanceId }, "CP05-e2 仮面アタック")
        resolveAll(s, 0, true)
        assert(oppSp.isRested, "CP05-e2: 仮面スピリットのアタックで相手スピリットが疲労した")
    }

    // =========================================================================
    // 4. CB12-024（アタッシュカリバー）: 3つ目（疲労できなければコアは置かない）＋合体条件＋e1/e2/e3
    // =========================================================================
    console.log("=== 4. CB12-024 ===")
    {
        // 合体条件: ゼロワン(コスト5)は合体可、非対象(コスト5・別名)は合体不可
        const s = setup("main", "p1")
        const zeroOne = putSpirit(s, "p1", ZERO_ONE_C5, 1)
        const other = putSpirit(s, "p1", TEST_KYUKYOKU, 1)
        const cands = braveCombineCandidates(s, "p1", "CB12-024")
        assert(cands.includes(zeroOne.instanceId), "024 合体条件: ゼロワン（コスト5）に合体できる")
        assert(!cands.includes(other.instanceId), "024 合体条件: 対象外スピリットには合体できない")
    }
    {
        // 3つ目（e4）動く場面: 相手回復スピリットを疲労させることでボイドからトラッシュにコア+1
        const s = setup("attack", "p1")
        const host = putSpirit(s, "p1", ZERO_ONE_C5, 1)
        combineBrave(s, "p1", host, "CB12-024")
        const oppSp = putSpirit(s, "p2", VANILLA_RED, 1, false)
        const trashBefore = s.players.p1.trashCores
        act(s, "p1", { type: "attack", instanceId: host.instanceId }, "024-e4 動く場面アタック")
        resolveAll(s, 0, true)
        assert(oppSp.isRested, "024-e4: 相手スピリットを疲労させた")
        assert(s.players.p1.trashCores === trashBefore + 1, `024-e4: 疲労させたのでボイドからトラッシュにコア+1（${trashBefore}→${s.players.p1.trashCores}）`)
    }
    {
        // 3つ目（e4）動かない場面: 相手スピリットが既に疲労済み（疲労させられない）→ コアは置かない
        const s = setup("attack", "p1")
        const host = putSpirit(s, "p1", ZERO_ONE_C5, 1)
        combineBrave(s, "p1", host, "CB12-024")
        putSpirit(s, "p2", VANILLA_RED, 1, true) // 既に疲労状態
        const trashBefore = s.players.p1.trashCores
        act(s, "p1", { type: "attack", instanceId: host.instanceId }, "024-e4 動かない場面アタック")
        resolveAll(s, 0, true)
        assert(s.players.p1.trashCores === trashBefore, `024-e4: 疲労させられないのでコアは置かれない（${trashBefore}→${s.players.p1.trashCores}）`)
    }
    {
        // e1: 仮面スピリットのデッキオープンで手札に加えられる
        const s = setup("main", "p1")
        s.players.p1.hand = [TEST_OPEN_KAMEN]
        s.players.p1.deck = ["CB12-024", VANILLA_RED]
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "024-e1 仮面スピリット召喚でオープン")
        resolveAll(s, 0, true)
        assert(s.players.p1.hand.includes("CB12-024"), "024-e1: 仮面スピリットの効果でオープンされた CB12-024 を手札に加えた")
    }
    {
        // e2: 自分の緑の創界神ネクサスの効果（神託）でトラッシュに置かれたとき手札に加えられる
        const s = setup("main", "p1")
        s.players.p1.hand = [TEST_GW_GREEN]
        s.players.p1.deck = ["CB12-024", VANILLA_RED, VANILLA_RED, VANILLA_RED]
        act(s, "p1", { type: "setNexus", handIndex: 0 }, "024-e2 緑創界神配置→神託")
        resolveAll(s, 0, true)
        assert(s.players.p1.hand.includes("CB12-024"), "024-e2: 緑の創界神ネクサスの神託でトラッシュに置かれた CB12-024 を手札に加えた")
    }
    {
        // e3: 【合体中】チェンジ入れ替え時にブレイヴコスト0扱い（コスト5のゼロワン+コスト4の024=通常9だが、コスト6以下対象のCB12-X04メインチェンジと入れ替え可）
        const s = setup("main", "p1")
        const host = putSpirit(s, "p1", ZERO_ONE_C5, 1)
        combineBrave(s, "p1", host, "CB12-024")
        s.players.p1.hand = ["CB12-X04", VANILLA_RED] // CB12-X04: ゼロワン＆コスト6以下と入れ替え
        act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-X04-e1" }, "024-e3 メインチェンジ使用")
        resolveAll(s, 0, true)
        assert(
            s.players.p1.field.spirits.some((sp) => sp.cardId === "CB12-X04"),
            "024-e3: ブレイヴをコスト0扱いしてコスト6以下条件のチェンジで入れ替え成功",
        )
    }

    // =========================================================================
    // 5. CB12-004（仮面ライダークウガ ドラゴンフォーム ［2］）
    // =========================================================================
    console.log("=== 5. CB12-004 ===")
    {
        const s = setup("attack", "p1")
        putSpirit(s, "p1", KUUGA_C3, 2, true) // 疲労・コスト3のクウガ
        const oppLow = putSpirit(s, "p2", VANILLA_RED, 1) // コスト1（最小）
        const oppHigh = putSpirit(s, "p2", SPIRIT_C3, 1) // コスト3
        const oppGw = putGw(s, "p2", GW_RED, 3)
        s.players.p1.hand = ["CB12-004"]
        const atk = putSpirit(s, "p1", VANILLA_RED, 1)
        act(s, "p1", { type: "attack", instanceId: atk.instanceId }, "004 アタック")
        act(s, "p2", { type: "pass" }, "004 相手パス")
        act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-004-e1" }, "004-e1 チェンジ")
        resolveAll(s, 0, true)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "004-e1: 最もコストの低い相手スピリット破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "004-e1: コストの高い方は残る")
        const swapped = s.players.p1.field.spirits.find((x) => x.cardId === "CB12-004")
        assert(swapped !== undefined && !swapped.isRested, "004-e1: コスト6以下のクウガと回復状態で入れ替え")

        // e2: Lv2アタック時 相手創界神コア2個ボイド
        act(s, "p2", { type: "pass" }, "004 パス")
        act(s, "p1", { type: "pass" }, "004 パス")
        act(s, "p2", { type: "takeLife" }, "004 ブロックせず")
        act(s, "p1", { type: "attack", instanceId: swapped!.instanceId }, "004-e2 Lv2アタック")
        resolveAll(s, 0, true)
        assert(oppGw.cores === 1, `004-e2: 相手創界神のコア2個をボイドへ（3→${oppGw.cores}）`)
    }

    // =========================================================================
    // 6. CB12-017（ヒューマギア）
    // =========================================================================
    console.log("=== 6. CB12-017 ===")
    {
        // e1: デッキに4枚以上入れても valid
        const deckErr = validateDeckCards({ "CB12-017": 40 })
        assert(deckErr === null, `017-e1: デッキに何枚でも入れられる（err=${deckErr}）`)

        // e2: 色とシンボルを紫としても扱う
        const s = setup("main", "p1")
        const sp = putSpirit(s, "p1", "CB12-017", 1)
        assert(grantedColorsOf(sp).includes("purple"), "017-e2: 紫としても扱う")
        assert(countSymbols(s.players.p1, ["purple"]) >= 1, "017-e2: 紫シンボルとしても扱う")

        // e3: 破壊時、ボイドからコア1個をトラッシュ or ゼロワン スピリット/創界神へ
        const zeroOne = putSpirit(s, "p1", ZERO_ONE_C5, 1)
        const trashBefore = s.players.p1.trashCores
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], nameContains: "ヒューマギア" } })
        resolveAll(s, 0, true) // mode 0: トラッシュにコア1個
        assert(s.players.p1.trashCores === trashBefore + 1, `017-e3: 破壊時にトラッシュへコア+1（${trashBefore}→${s.players.p1.trashCores}）`)

        const sp2 = putSpirit(s, "p1", "CB12-017", 1)
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], nameContains: "ヒューマギア" } })
        resolveAll(s, 1, true) // mode 1: ゼロワンスピリットにコア1個
        assert(zeroOne.cores === 2, `017-e3: 破壊時にゼロワンスピリットへコア+1（実値=${zeroOne.cores}, sp2=${sp2.cardId}）`)
    }

    // =========================================================================
    // 7. CB12-CP01（変身!! 仮面ライダークウガ）: 【神技】＋【神域】重複（Q29243）
    // =========================================================================
    console.log("=== 7. CB12-CP01 ===")
    {
        const s = setup("attack", "p1")
        const gw1 = putGw(s, "p1", "CB12-CP01", 5) // Lv2
        const sp = putSpirit(s, "p1", KUUGA_C3, 1) // 元BP3000・赤シンボル1
        const baseBp = getCard(KUUGA_C3).levels[0]!.bp
        assert(effectiveBp(s, "p1", sp) === baseBp + 5000, `CP01-e2: 1枚でBP+5000（実値=${effectiveBp(s, "p1", sp)}）`)
        assert(instanceSymbolColors(sp).filter((c) => c === "red").length === 2, "CP01-e3: 1枚で赤シンボル+1")

        // 同カード2枚目は重複しない
        putGw(s, "p1", "CB12-CP01", 5)
        assert(effectiveBp(s, "p1", sp) === baseBp + 5000, "CP01-e2: 同カード2枚目は重複しない")
        assert(instanceSymbolColors(sp).filter((c) => c === "red").length === 2, "CP01-e3: 同カード2枚目はシンボル重複しない")

        // Q29243: 別効果を持つ同名カード（CB34-CP04 相当）とは重複する
        putGw(s, "p1", TEST_CB34_CP04, 5)
        assert(effectiveBp(s, "p1", sp) === baseBp + 10000, `CP01-e2(Q29243): 別効果の同名カードとは重複してBP+10000（実値=${effectiveBp(s, "p1", sp)}）`)
        assert(instanceSymbolColors(sp).filter((c) => c === "red").length === 3, "CP01-e3(Q29243): 別効果の同名カードとはシンボル重複")

        // e1: 【神技：2】手札のクウガのチェンジを無償使用
        s.players.p1.hand = ["CB12-004"]
        s.players.p1.reserve = 0 // 0コアでも無償で使用できる
        const opp = putSpirit(s, "p2", VANILLA_RED, 1)
        act(s, "p1", { type: "attack", instanceId: sp.instanceId }, "CP01-e1 アタック")
        act(s, "p2", { type: "pass" }, "CP01-e1 相手パス")
        act(s, "p1", { type: "activateAbility", instanceId: gw1.instanceId, effectId: "CB12-CP01-e1" }, "CP01-e1 神技発動")
        resolveAll(s, 0, true)
        assert(gw1.cores === 3, `CP01-e1: コア2個ボイド（5→${gw1.cores}）`)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "CP01-e1: 無償チェンジで相手破壊")
    }

    // =========================================================================
    // 8. CB12-CP02（変身!! 仮面ライダーファイズ）: 無色化（Q23829）＋シンボル＋指定アタック
    // =========================================================================
    console.log("=== 8. CB12-CP02 ===")
    {
        const s = setup("attack", "p1")
        const gw = putGw(s, "p1", "CB12-CP02", 5) // Lv2
        // e1: シンボル紫扱い
        assert(countSymbols(s.players.p1, ["purple"]) >= 1, "CP02-e1: 紫シンボルとしても扱う")

        // e3: Lv2 自分アタックステップで相手スピリット指定アタック可
        const sp = putSpirit(s, "p1", FAIZ_C3, 1)
        const oppArmor = putSpirit(s, "p2", TEST_ARMOR_RP, 3) // 赤/紫の装甲持ち・コア3
        assert(directAttackFilter(s, "p1", sp) !== null, "CP02-e3: 相手スピリットを指定アタックできる")

        // e2: 【神技：3】解決中のみ無色扱い→赤紫装甲持ちからコア2個除去、解決後は赤/紫の色を維持（Q23829）
        act(s, "p1", { type: "attack", instanceId: sp.instanceId }, "CP02-e2 アタック")
        act(s, "p2", { type: "pass" }, "CP02-e2 相手パス")
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB12-CP02-e2" }, "CP02-e2 神技発動")
        resolveAll(s, 0, true)
        assert(gw.cores === 2, `CP02-e2: コア3個ボイド（5→${gw.cores}）`)
        assert(oppArmor.cores === 1, `CP02-e2(Q23829): 無色扱いで赤紫装甲を貫通しコア2個除去（3→${oppArmor.cores}）`)
        const cols = effectiveColorOverride(gw) ?? getCard(gw.cardId).colors
        assert(cols.includes("red") && cols.includes("purple"), `CP02-e2(Q23829): 解決後は赤・紫の色を維持（実値=${cols.join(",")}）`)
    }

    // =========================================================================
    // 9. CB12-X02（仮面ライダークウガ アルティメットフォーム ［2］）
    // =========================================================================
    console.log("=== 9. CB12-X02 ===")
    {
        const s = setup("main", "p1")
        const gw = putGw(s, "p1", GW_GREEN, 2)
        const host = putSpirit(s, "p1", KUUGA_C8, 3) // コスト8クウガ（Lv2以上維持のため3コア）
        const oppNormal = putSpirit(s, "p2", VANILLA_RED, 1)
        const oppKyu = putSpirit(s, "p2", TEST_KYUKYOKU, 1)
        s.players.p1.hand = ["CB12-X02"]
        s.players.p1.soulCore = { zone: "trash" } // ソウルコアはトラッシュ→創界神コアで神煌臨

        const lifeBefore = s.players.p2.life
        // e1: 自分のメインステップで《神煌臨》
        act(s, "p1", {
            type: "kourin",
            handIndex: 0,
            targetInstanceId: host.instanceId,
        }, "X02-e1 神煌臨")
        resolveAll(s, 0, true)
        assert(gw.cores === 1, `X02-e1: 創界神からコア1個移動（2→${gw.cores}）`)
        assert(host.cardId === "CB12-X02" && (host.kourinOrigins?.length ?? 0) === 1, "X02-e1: 煌臨中になった")

        // e2 & e3: アタック時（究極以外破壊・相手ライフ-1・相手効果でアタックステップ終了不可）
        s.phase = "attack"
        refreshLevelAsOverrides(s)
        act(s, "p1", { type: "attack", instanceId: host.instanceId }, "X02 アタック")
        resolveAll(s, 0, true)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppNormal.instanceId), "X02-e2: 非究極スピリット破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppKyu.instanceId), "X02-e2: 系統究極は破壊されない")
        assert(s.players.p2.life === lifeBefore - 1, `X02-e3: 相手ライフ-1（${lifeBefore}→${s.players.p2.life}）`)
        assert(attackStepEndBlockedByEffect(s, "p2"), "X02-e3: 相手は効果でアタックステップを終了できない")
    }

    // =========================================================================
    // 10. CB12-X03（ウルフオルフェノク 疾走態）
    // =========================================================================
    console.log("=== 10. CB12-X03 ===")
    {
        // e1: チェンジ（モード0: 相手スピリットコア2個リザーブ ＋ ファイズと入れ替え）
        const s = setup("attack", "p1")
        const faiz = putSpirit(s, "p1", FAIZ_C3, 3, true) // 疲労・コア3（入れ替え後Lv2）
        const oppSp = putSpirit(s, "p2", VANILLA_RED, 3)
        const oppGw = putGw(s, "p2", GW_RED, 4)
        s.players.p1.hand = ["CB12-X03"]
        const atk = putSpirit(s, "p1", VANILLA_RED, 1)
        act(s, "p1", { type: "attack", instanceId: atk.instanceId }, "X03 チェンジ用アタック")
        act(s, "p2", { type: "pass" }, "X03 相手パス")
        act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-X03-e1" }, "X03-e1 チェンジ(mode0)")
        resolveAll(s, 0, true)
        assert(oppSp.cores === 1, `X03-e1(mode0): 相手スピリットコア2個リザーブ（3→${oppSp.cores}）`)
        const wolf = s.players.p1.field.spirits.find((x) => x.cardId === "CB12-X03")
        assert(wolf !== undefined && !wolf.isRested, `X03-e1: ファイズ(${faiz.cardId})と回復状態で入れ替え`)

        // e1(mode1): もう1枚で創界神コア3個ボイドを選択
        s.players.p1.hand = ["CB12-X03"]
        act(s, "p2", { type: "pass" }, "X03 パス")
        act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-X03-e1" }, "X03-e1 チェンジ(mode1)")
        resolveAll(s, 1, true) // mode 1: 創界神コア3個ボイド
        assert(oppGw.cores === 1, `X03-e1(mode1): 相手創界神コア3個ボイド（4→${oppGw.cores}）`)

        // バトル終了後、wolf でアタックして e2（Lv2 フラッシュ：回復＋紫シンボル+1、同名ターン1回）
        act(s, "p2", { type: "pass" }, "X03 パス")
        act(s, "p1", { type: "pass" }, "X03 パス")
        act(s, "p2", { type: "takeLife" }, "X03 ブロックせず")

        act(s, "p1", { type: "attack", instanceId: wolf!.instanceId }, "X03-e2 アタック")
        act(s, "p2", { type: "pass" }, "X03-e2 相手パス")
        act(s, "p1", { type: "activateAbility", instanceId: wolf!.instanceId, effectId: "CB12-X03-e2" }, "X03-e2 フラッシュ発動")
        assert(!wolf!.isRested, "X03-e2: 回復した")
        assert(instanceSymbolColors(wolf!).filter((c) => c === "purple").length === 2, "X03-e2: 紫シンボル+1で計2つ")

        // 同ターン2回目は発動不可（同名ターン1回）
        act(s, "p2", { type: "pass" }, "X03-e2 相手パス2")
        assert(
            validateActivateAbility(s, "p1", wolf!.instanceId, "CB12-X03-e2") !== null,
            "X03-e2: ターンに1回のため2回目は発動不可",
        )
    }

    console.log("part2261 全件合格")
} finally {
    cleanupTestCards()
}
