// smoke パート2451（BS55 u01：F55A-1 ownSetBurstAlsoOn［BS55-001］・F55A-2 ownNexusIndestructible grandwalkersOnly［BS55-003］・F55A-5 TargetFilter face:"notBack"［BS55-005］、BS55-001・003・005・006・007・008。docs/design/TENSEI_PLAN_BS55A.md・TENSEI_PARTS_BS55A.md・BS55_QA.md）
import {
    answerCoreLevel,
    assert,
    createGame,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { applyDeclaredBursts, fireEventBursts } from "../../server/src/logic/keywords/burst"
import { attachBrave } from "../../server/src/logic/brave"
import { addCount } from "../../server/src/logic/count"

const BS55_001 = "BS55-001" // ウミヒコ・ドラゴン
const BS55_003 = "BS55-003" // サンダー・Z・ハスキー
const BS55_005 = "BS55-005" // 楽土の覇王アマクサ・ドラゴン（覇皇バースト：ライフ減少後）
const BS55_006 = "BS55-006" // 雷の四天王ウラベ・ドラゴン（起幻）
const BS55_007 = "BS55-007" // 輝龍シャイニング・ドラゴンX
const BS55_008 = "BS55-008" // 天魔王ゴッド・ゼクス -焔ノ型-（覇皇なしバースト）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000）
const ZEUS_GW = "BS46-X09" // 創界神ゼウス（創界神ネクサス・名前に「ゼウス」）
const ZEUS_NORMAL_NX = "BS46-087" // ゼウスの神鳴神殿（通常ネクサス・名前に「ゼウス」）
const OTHER_GW = "SD51-CP01" // ヴィオレ魔ゐ -魔族side-（創界神ネクサス・名前に「ゼウス」なし）
const RED_WORLD = "BS52-060" // 赤の世界（転醒前ネクサス・face:"front"）
const RED_REBIRTH_SP = "BS52-007" // ワイズドラゴン（赤の転醒スピリット・face:"front"）
const RED_BRAVE = "BS10-062" // 砲竜バル・ガンナー（赤のブレイヴ）
const UHAND_RED = "BS38-054" // 鋼極天バッファキャノン（Uハンド：赤/白）
const ROKUTEN_CARD = "SD57-001" // ロクテンヘイ（名前に「ロクテン」）

// テスト用の架空カード（本物と同じ必須欄をすべて備える）
const T_OPP_SUMMON_SP = "T2451-OPP-SUMMON-SP"
const T_OPP_SUMMON_BRAVE = "T2451-OPP-SUMMON-BRAVE"
const T_ARMOR_RED_SP = "T2451-ARMOR-RED-SP"
const T_BP10000_ON_DESTROY = "T2451-BP10000-ON-DESTROY"
const T_BP13000_SP = "T2451-BP13000-SP"
const T_BP15000_SP = "T2451-BP15000-SP"
const T_BP20000_ULT = "T2451-BP20000-ULT"
const T_TWO_SYM_SP = "T2451-TWO-SYM-SP"
const T_BLUE_SP = "T2451-BLUE-SP"
const T_GREEN_SP = "T2451-GREEN-SP"
const T_BRAVE_PLUS5000 = "T2451-BRAVE-PLUS5000"
const T_SINGLE_NX_ON_DESTROY = "T2451-SINGLE-NX-ON-DESTROY"
const T_BACK_NX = "T2451-BACK-NX"

const TEMP_CARDS: CardData[] = [
    {
        cardId: T_OPP_SUMMON_SP,
        name: "テスト召喚時スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 0,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_OPP_SUMMON_SP}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_OPP_SUMMON_BRAVE,
        name: "テスト召喚時ブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        colors: ["red"],
        cost: 0,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_OPP_SUMMON_BRAVE}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_ARMOR_RED_SP,
        name: "テスト装甲赤スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_ARMOR_RED_SP}-e1`,
                kind: "keyword",
                keyword: "armor",
                colors: ["red"],
                levels: [1],
            },
        ],
    },
    {
        cardId: T_BP10000_ON_DESTROY,
        name: "テスト破壊時ドローBP10000",
        type: "spirit",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 10000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_BP10000_ON_DESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_BP13000_SP,
        name: "テストBP13000",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 13000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BP15000_SP,
        name: "テストBP15000",
        type: "spirit",
        colors: ["white"],
        cost: 7,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 15000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BP20000_ULT,
        name: "テストBP20000アルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 7,
        reduction: [],
        family: [],
        levels: [{ level: 3, cores: 1, bp: 20000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_TWO_SYM_SP,
        name: "テストダブルシンボル",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red", "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BLUE_SP,
        name: "テスト青シンボル",
        type: "spirit",
        colors: ["blue"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_GREEN_SP,
        name: "テスト緑シンボル",
        type: "spirit",
        colors: ["green"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BRAVE_PLUS5000,
        name: "テストBP5000ブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 5000 }],
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_SINGLE_NX_ON_DESTROY,
        name: "テスト破壊時ドロー片面ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_SINGLE_NX_ON_DESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_BACK_NX,
        name: "テスト転醒後ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        face: "back",
        frontFace: RED_WORLD,
        countOnFlip: 1,
        effects: [],
    },
]

for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function acceptConfirm(s: GameState, pid: PlayerId): void {
    const opt = s.pendingChoice?.options?.[0]
    assert(handleAction(s, pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) }) === null, `${pid}の確認受諾が成功`)
}

try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(BS55_001).name === "ウミヒコ・ドラゴン", "BS55-001確認")
        assert(getCard(BS55_003).name === "サンダー・Z・ハスキー", "BS55-003確認")
        assert(getCard(BS55_005).name === "楽土の覇王アマクサ・ドラゴン" && getCard(BS55_005).family.includes("覇皇"), "BS55-005確認")
        assert(getCard(BS55_006).name === "雷の四天王ウラベ・ドラゴン" && getCard(BS55_006).family.includes("起幻"), "BS55-006確認")
        assert(getCard(BS55_007).name === "輝龍シャイニング・ドラゴンX", "BS55-007確認")
        assert(getCard(BS55_008).name === "天魔王ゴッド・ゼクス -焔ノ型-" && !getCard(BS55_008).family.includes("覇皇"), "BS55-008確認")
        assert(getCard(ZEUS_GW).nexusKind === "grandwalker" && getCard(ZEUS_GW).name.includes("ゼウス"), "創界神ゼウス確認")
        assert(getCard(ZEUS_NORMAL_NX).nexusKind === "normal" && getCard(ZEUS_NORMAL_NX).name.includes("ゼウス"), "ゼウスの神鳴神殿確認")
        assert(getCard(OTHER_GW).nexusKind === "grandwalker" && !getCard(OTHER_GW).name.includes("ゼウス"), "別名創界神確認")
        assert(getCard(RED_WORLD).face === "front" && getCard(RED_WORLD).type === "nexus", "赤の世界確認")
        assert(getCard(RED_REBIRTH_SP).face === "front" && getCard(RED_REBIRTH_SP).type === "spirit", "ワイズドラゴン確認")
    }

    console.log("=== 1. BS55-001 ウミヒコ・ドラゴン e1（アタックステップ開始時1ドロー・バースト有無・重複不可） ===")
    {
        // 動く：バーストセット中にアタックステップ開始で1ドロー（2体いても重複せず1枚）
        const s = game("001-e1-ok")
        s.turnPlayer = "p1"
        s.phase = "main"
        putOnField(s, "p1", BS55_001, 1)
        putOnField(s, "p1", BS55_001, 1)
        placeBurst(s, "p1", BS55_005)
        const handBefore = s.players.p1.hand.length
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
        assert((s.phase as string) === "attack", "アタックステップに到達")
        assert(s.players.p1.hand.length === handBefore + 1, "2体並べても重複せず1枚だけドロー")

        // 動かない：バースト未セットではドローしない
        const sNo = game("001-e1-noburst")
        sNo.turnPlayer = "p1"
        sNo.phase = "main"
        putOnField(sNo, "p1", BS55_001, 1)
        const handNo = sNo.players.p1.hand.length
        assert(handleAction(sNo, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
        assert(sNo.players.p1.hand.length === handNo, "バースト未セットではドローしない")
    }

    console.log("=== 2. F55A-1 / BS55-001 e2（動く・対話あり）：Lv2でセット中の覇皇バーストが相手スピリットの召喚時発揮後に発動 ===")
    {
        const s = game("f55a1-ok", true)
        s.turnPlayer = "p2"
        s.phase = "main"
        putOnField(s, "p1", BS55_001, 2) // Lv2
        placeBurst(s, "p1", BS55_005) // 覇皇バースト（本来は自分のライフ減少後）
        s.players.p2.hand = [T_OPP_SUMMON_SP]
        assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2が召喚時スピリットを召喚")
        answerCoreLevel(s, "p2")
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.burstActivate?.cardId === BS55_005, "相手スピリット召喚時発揮後に覇皇バーストの発動確認が出る")
        acceptConfirm(s, "p1")
        // 召喚時維持コア選択などがあれば受諾
        for (let i = 0; i < 10 && s.pendingChoice; i++) {
            const p = s.pendingChoice.pid
            if (s.pendingChoice.kind === "target") {
                const c0 = s.pendingChoice.candidates[0]
                if (c0 !== undefined && !(s.pendingChoice.selectedIds ?? []).includes(c0)) {
                    assert(handleAction(s, p, { type: "resolveChoice", instanceId: c0 }) === null, "対象選択を受諾")
                } else {
                    assert(handleAction(s, p, { type: "resolveChoice" }) === null, "対象選択を確定")
                }
            } else {
                acceptConfirm(s, p)
            }
        }
        assert(s.players.p1.burst === null, "バーストが発動・消費された")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === BS55_005), "アマクサ・ドラゴンが召喚された")
    }

    console.log("=== 3. F55A-1（動かない）：Lv1・別系統バースト・手札Uハンド（Q8582）・相手ブレイヴ召喚時 ===")
    {
        // (a) ウミヒコ Lv1 では発動しない
        const sLv1 = game("f55a1-lv1-ng")
        sLv1.turnPlayer = "p2"
        sLv1.phase = "main"
        putOnField(sLv1, "p1", BS55_001, 1) // Lv1
        placeBurst(sLv1, "p1", BS55_005)
        sLv1.players.p2.hand = [T_OPP_SUMMON_SP]
        assert(handleAction(sLv1, "p2", { type: "summon", handIndex: 0 }) === null, "Lv1相手召喚")
        assert(sLv1.players.p1.burst === BS55_005, "Lv1では覇皇バーストが発動しない")

        // (b) 系統「覇皇」を持たないセット中バースト（BS55-008）は発動しない
        const sFam = game("f55a1-fam-ng")
        sFam.turnPlayer = "p2"
        sFam.phase = "main"
        putOnField(sFam, "p1", BS55_001, 2) // Lv2
        placeBurst(sFam, "p1", BS55_008)
        sFam.players.p2.hand = [T_OPP_SUMMON_SP]
        assert(handleAction(sFam, "p2", { type: "summon", handIndex: 0 }) === null, "別系統相手召喚")
        assert(sFam.players.p1.burst === BS55_008, "覇皇を持たないバーストは発動しない")

        // (c) Q8582：手札にある「覇皇」バースト（Uハンド：赤/白あり）は発動できない
        const sUhand = game("f55a1-uhand-ng")
        sUhand.turnPlayer = "p2"
        sUhand.phase = "main"
        putOnField(sUhand, "p1", BS55_001, 2) // Lv2
        putOnField(sUhand, "p1", UHAND_RED, 3) // Lv4 で Uハンド：赤/白 有効
        sUhand.players.p1.hand = [BS55_005]
        sUhand.players.p2.hand = [T_OPP_SUMMON_SP]
        assert(handleAction(sUhand, "p2", { type: "summon", handIndex: 0 }) === null, "Uハンド相手召喚")
        assert(sUhand.players.p1.hand.includes(BS55_005), "手札の覇皇バーストはUハンドでも発動できない（Q8582）")

        // (d) 相手ブレイヴの『このブレイヴの召喚時』発揮後は発動しない
        const sBrv = game("f55a1-brave-ng")
        sBrv.turnPlayer = "p2"
        sBrv.phase = "main"
        putOnField(sBrv, "p1", BS55_001, 2) // Lv2
        placeBurst(sBrv, "p1", BS55_005)
        sBrv.players.p2.hand = [T_OPP_SUMMON_BRAVE]
        assert(handleAction(sBrv, "p2", { type: "summon", handIndex: 0 }) === null, "相手ブレイヴ召喚")
        assert(sBrv.players.p1.burst === BS55_005, "相手ブレイヴの召喚時発揮後は発動しない")
    }

    console.log("=== 4. F55A-1（動かない・Q8583）：宣言後・解決前にウミヒコが場を離れる／Lv1に下がると発動せずセットに戻る ===")
    {
        // (a) 宣言後・解決前に場を離れる
        const sLeave = game("f55a1-recheck-leave")
        sLeave.turnPlayer = "p2"
        sLeave.phase = "main"
        const umi = putOnField(sLeave, "p1", BS55_001, 2)
        placeBurst(sLeave, "p1", BS55_005)
        const oppSp = putOnField(sLeave, "p2", T_OPP_SUMMON_SP, 1)
        fireEventBursts(sLeave, [
            {
                pid: "p1",
                event: "opponentSummonEffectResolved",
                subject: { pid: "p2", cardId: oppSp.cardId },
            },
        ])
        assert((sLeave.declaredBursts ?? []).length === 1, "バースト発動が宣言済み")
        assert(sLeave.players.p1.burstRevealedCardId === BS55_005, "宣言時点で公開されている")
        destroySpirit(sLeave, "p1", umi.instanceId)
        applyDeclaredBursts(sLeave, true)
        assert(sLeave.players.p1.burst === BS55_005 && sLeave.players.p1.burstRevealedCardId === undefined, "場を離れたので発動せず非公開のセット状態に戻った（Q8583）")
        assert(!sLeave.players.p1.field.spirits.some((x) => x.cardId === BS55_005), "召喚されていない")
        assert(!sLeave.players.p1.trashCards.includes(BS55_005), "トラッシュにも置かれていない")

        // (b) 宣言後・解決前に Lv1 に下がる
        const sDrop = game("f55a1-recheck-lv1")
        sDrop.turnPlayer = "p2"
        sDrop.phase = "main"
        const umi2 = putOnField(sDrop, "p1", BS55_001, 2)
        placeBurst(sDrop, "p1", BS55_005)
        const oppSp2 = putOnField(sDrop, "p2", T_OPP_SUMMON_SP, 1)
        fireEventBursts(sDrop, [
            {
                pid: "p1",
                event: "opponentSummonEffectResolved",
                subject: { pid: "p2", cardId: oppSp2.cardId },
            },
        ])
        assert((sDrop.declaredBursts ?? []).length === 1, "バースト発動が宣言済み")
        umi2.cores = 1 // Lv1 に下がる
        refreshLevelAsOverrides(sDrop)
        applyDeclaredBursts(sDrop, true)
        assert(sDrop.players.p1.burst === BS55_005 && sDrop.players.p1.burstRevealedCardId === undefined, "Lv1に下がったので発動せず非公開のセット状態に戻った（Q8583）")
        assert(!sDrop.players.p1.field.spirits.some((x) => x.cardId === BS55_005), "召喚されていない")
    }

    console.log("=== 5. BS55-003 サンダー・Z・ハスキー e1a・e1b（アタック時1ドロー・装甲を貫通する指定アタック・疲労体も可：Q8588） ===")
    {
        const s = game("003-e1-ok")
        s.turnPlayer = "p1"
        s.phase = "attack"
        const husky = putOnField(s, "p1", BS55_003, 1) // Lv1
        const armorRested = putOnField(s, "p2", T_ARMOR_RED_SP, 1)
        armorRested.isRested = true
        const handBefore = s.players.p1.hand.length
        assert(
            handleAction(s, "p1", { type: "attack", instanceId: husky.instanceId, targetSpiritInstanceId: armorRested.instanceId }) === null,
            "装甲：赤を持つ疲労状態の相手スピリットを指定アタックできる（Q8588）",
        )
        assert(s.players.p1.hand.length === handBefore + 1, "アタック時に1枚ドロー")
        assert(s.battle?.directed === true && s.battle.blockerInstanceId === armorRested.instanceId, "指定アタック先がブロックに入った")
    }

    console.log("=== 6. F55A-2 / BS55-003 e2（創界神ゼウスのみ相手効果で破壊されない・Lv1/別名創界神/通常ネクサス/自効果では破壊される） ===")
    {
        // (a) 動く：Lv2 で創界神ゼウスは相手効果で破壊されない
        const s = game("f55a2-ok")
        putOnField(s, "p1", BS55_003, 3) // Lv2
        const zeus = putOnField(s, "p1", ZEUS_GW, 1)
        const otherGw = putOnField(s, "p1", OTHER_GW, 1)
        const zeusNormal = putOnField(s, "p1", ZEUS_NORMAL_NX, 0)
        const opp = putOnField(s, "p2", VANILLA, 1)

        // 相手効果で創界神破壊を試みる
        resolveAction(s, "p2", opp, { type: "destroyGrandwalker", side: "opponent", count: 2, filter: { familyExclude: "起幻" } })
        assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === zeus.instanceId), "Lv2で創界神ゼウスは相手効果で破壊されない")
        assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === otherGw.instanceId), "ゼウスを含まない創界神は相手効果で破壊される")

        // 相手効果で通常ネクサス破壊 → 名前に「ゼウス」を含む通常ネクサスは破壊される
        resolveAction(s, "p2", opp, { type: "destroy", nexus: "only", count: 1 })
        assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === zeusNormal.instanceId), "創界神でない通常ネクサス（ゼウスの神鳴神殿）は破壊される")

        // 自分の効果では創界神ゼウスも破壊される
        const ownSp = putOnField(s, "p1", VANILLA, 1)
        resolveAction(s, "p1", ownSp, { type: "destroyGrandwalker", side: "own", count: 1, filter: { familyExclude: "起幻" } })
        assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === zeus.instanceId), "自分の効果では創界神ゼウスも破壊される")

        // (b) 動かない：ハスキー Lv1 では創界神ゼウスも相手効果で破壊される
        const sLv1 = game("f55a2-lv1-ng")
        putOnField(sLv1, "p1", BS55_003, 1) // Lv1
        const zeusLv1 = putOnField(sLv1, "p1", ZEUS_GW, 1)
        const oppLv1 = putOnField(sLv1, "p2", VANILLA, 1)
        resolveAction(sLv1, "p2", oppLv1, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
        assert(!sLv1.players.p1.field.grandwalkers.some((g) => g.instanceId === zeusLv1.instanceId), "ハスキーLv1では創界神ゼウスは相手効果で破壊される")
    }

    console.log("=== 7. BS55-005 楽土の覇王アマクサ・ドラゴン e1（ライフ減少後バースト：ブレイヴBP+無視12000以下破壊・破壊時封じ・召喚） ===")
    {
        // (a) 動く：元BP10000 + ブレイヴBP+5000 = 合計BP15000 を元BP10000で破壊でき、破壊時ドローを発揮させず召喚
        const s = game("005-e1-ok")
        placeBurst(s, "p1", BS55_005)
        const oppSp = putOnField(s, "p2", T_BP10000_ON_DESTROY, 1) // 元BP10000・破壊時1ドロー
        const brv = putOnField(s, "p2", T_BRAVE_PLUS5000, 0)
        attachBrave(s, "p2", oppSp, brv)
        const oppHandBefore = s.players.p2.hand.length
        const oppAtt = putOnField(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", oppAtt, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(s.players.p1.burst === null, "ライフ減少後にアマクサ・ドラゴンが発動")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "ブレイヴBP+5000を無視して元BP10000の合体スピリットを破壊")
        assert(s.players.p2.hand.length === oppHandBefore, "破壊したスピリットの破壊時効果を発揮させない")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === BS55_005), "破壊後にコストを支払わず召喚された")

        // (b) 動かない：元BP13000 は破壊できない（召喚は行う）
        const sHigh = game("005-e1-high-bp")
        placeBurst(sHigh, "p1", BS55_005)
        const big = putOnField(sHigh, "p2", T_BP13000_SP, 1)
        const oppAtt2 = putOnField(sHigh, "p2", VANILLA, 1)
        resolveAction(sHigh, "p2", oppAtt2, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(sHigh.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "元BP13000は破壊されない")
        assert(sHigh.players.p1.field.spirits.some((x) => x.cardId === BS55_005), "破壊できなくても召喚は行われる")
    }

    console.log("=== 8. F55A-5 / BS55-005 e2（バーストセット時：片面・転醒前ネクサスは破壊＆効果封じ、転醒後・創界神は対象外、Lv1不可・ターン1回） ===")
    {
        // (a) 動く・対話あり：片面ネクサスと転醒前ネクサスだけが候補に出る（転醒後・創界神は除外）
        const s = game("f55a5-ok", true)
        s.turnPlayer = "p1"
        s.phase = "main"
        putOnField(s, "p1", BS55_005, 2) // Lv2
        const singleNx = putOnField(s, "p2", T_SINGLE_NX_ON_DESTROY, 0) // 片面・破壊時1ドロー
        const frontNx = putOnField(s, "p2", RED_WORLD, 0) // 転醒前ネクサス
        const backNx = putOnField(s, "p2", T_BACK_NX, 0) // 転醒後ネクサス
        const gwNx = putOnField(s, "p2", ZEUS_GW, 1) // 創界神ネクサス
        const oppHandBefore = s.players.p2.hand.length
        s.players.p1.hand = [BS55_008, BS55_005]

        assert(handleAction(s, "p1", { type: "setBurst", handIndex: 0 }) === null, "1回目のバーストセット")
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "target", "破壊対象ネクサスの選択が出る")
        const cands = s.pendingChoice!.candidates
        assert(cands.includes(singleNx.instanceId), "片面ネクサスは候補に含まれる")
        assert(cands.includes(frontNx.instanceId), "転醒前ネクサスは候補に含まれる")
        assert(!cands.includes(backNx.instanceId), "転醒後ネクサスは候補から除外される（F55A-5）")
        assert(!cands.includes(gwNx.instanceId), "創界神ネクサスは候補から除外される")

        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: singleNx.instanceId }) === null, "片面ネクサスを選択して破壊")
        assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === singleNx.instanceId), "片面ネクサスが破壊された")
        assert(s.players.p2.hand.length === oppHandBefore, "破壊したネクサスの破壊時効果を発揮させない")

        // ターンに1回：同ターン中にバーストを貼り替えても2回目は発火しない
        s.players.p1.burst = null
        s.players.p1.burstSet = false
        s.players.p1.burstSetThisTurn = false
        assert(handleAction(s, "p1", { type: "setBurst", handIndex: 0 }) === null, "同ターン2回目のバーストセット")
        assert(s.pendingChoice === null, "ターンに1回なので2回目は発火しない")
        assert(s.players.p2.field.nexuses.some((n) => n.instanceId === frontNx.instanceId), "転醒前ネクサスは残っている")

        // (b) 動く：転醒前ネクサス単体でも破壊できる
        const sFront = game("f55a5-front-ok")
        sFront.turnPlayer = "p1"
        sFront.phase = "main"
        putOnField(sFront, "p1", BS55_005, 2)
        const frontOnly = putOnField(sFront, "p2", RED_WORLD, 0)
        sFront.players.p1.hand = [BS55_008]
        assert(handleAction(sFront, "p1", { type: "setBurst", handIndex: 0 }) === null, "転醒前ネクサス破壊")
        assert(!sFront.players.p2.field.nexuses.some((n) => n.instanceId === frontOnly.instanceId), "転醒前ネクサスを破壊できた")

        // (c) 動かない：相手の場に転醒後ネクサスしかないときは破壊されない
        const sBackOnly = game("f55a5-back-only-ng")
        sBackOnly.turnPlayer = "p1"
        sBackOnly.phase = "main"
        putOnField(sBackOnly, "p1", BS55_005, 2)
        const backOnly = putOnField(sBackOnly, "p2", T_BACK_NX, 0)
        sBackOnly.players.p1.hand = [BS55_008]
        assert(handleAction(sBackOnly, "p1", { type: "setBurst", handIndex: 0 }) === null, "転醒後のみの場でバーストセット")
        assert(sBackOnly.players.p2.field.nexuses.some((n) => n.instanceId === backOnly.instanceId), "転醒後ネクサスは破壊されない")

        // (d) 動かない：Lv1 では発火しない
        const sLv1 = game("f55a5-lv1-ng")
        sLv1.turnPlayer = "p1"
        sLv1.phase = "main"
        putOnField(sLv1, "p1", BS55_005, 1) // Lv1
        const targetNx = putOnField(sLv1, "p2", RED_WORLD, 0)
        sLv1.players.p1.hand = [BS55_008]
        assert(handleAction(sLv1, "p1", { type: "setBurst", handIndex: 0 }) === null, "Lv1でバーストセット")
        assert(sLv1.players.p2.field.nexuses.some((n) => n.instanceId === targetNx.instanceId), "Lv1ではネクサス破壊が発火しない")
    }

    console.log("=== 9. BS55-006 雷の四天王ウラベ・ドラゴン e1・e2（カウント別BP破壊＆貫通、起幻スピリット破壊時ライフトラッシュ・重複不可・Q8595） ===")
    {
        // (a) カウント2以下：BP8000以下破壊（装甲貫通）・BP10000は不可。Lv2ウラベ2体でも重複せずライフ1個トラッシュ
        const s1 = game("006-c2-ok")
        s1.turnPlayer = "p1"
        s1.phase = "attack"
        addCount(s1, "p1", 2)
        const u1 = putOnField(s1, "p1", BS55_006, 2) // Lv2
        putOnField(s1, "p1", BS55_006, 2) // 2体目（重複不可確認）
        const armor5k = putOnField(s1, "p2", T_ARMOR_RED_SP, 1) // BP5000・装甲：赤
        const bp10k = putOnField(s1, "p2", T_BP10000_ON_DESTROY, 1) // BP10000
        const lifeBefore = s1.players.p2.life
        const trashBefore = s1.players.p2.trashCores
        assert(handleAction(s1, "p1", { type: "attack", instanceId: u1.instanceId }) === null, "カウント2でアタック")
        assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === armor5k.instanceId), "カウント2でBP5000（装甲赤）を貫通破壊")
        assert(s1.players.p2.field.spirits.some((x) => x.instanceId === bp10k.instanceId), "カウント2ではBP10000は破壊されない")
        assert(s1.players.p2.life === lifeBefore - 1 && s1.players.p2.trashCores === trashBefore + 1, "起幻スピリット効果破壊でライフ1個をトラッシュ（2体でも重複しない）")
        // 削除対象なし "起幻スピリット効果破壊でライフ1個���ラッシュ（2体でも重複しない）")

        // (b) カウント3以上：BP14000以下破壊（BP13000破壊可、BP15000不可）
        const s2 = game("006-c3-ok")
        s2.turnPlayer = "p1"
        s2.phase = "attack"
        addCount(s2, "p1", 3)
        const u2 = putOnField(s2, "p1", BS55_006, 1) // Lv1（e2は発火しない）
        const bp13k = putOnField(s2, "p2", T_BP13000_SP, 1)
        const bp15k = putOnField(s2, "p2", T_BP15000_SP, 1)
        const life2Before = s2.players.p2.life
        assert(handleAction(s2, "p1", { type: "attack", instanceId: u2.instanceId }) === null, "カウント3でLv1アタック")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === bp13k.instanceId), "カウント3でBP13000を破壊")
        assert(s2.players.p2.field.spirits.some((x) => x.instanceId === bp15k.instanceId), "カウント3でもBP15000は破壊されない")
        assert(s2.players.p2.life === life2Before, "Lv1ではe2のライフトラッシュが発火しない")

        // (c) Q8595：自分のアタックステップ中に起幻スピリットのバースト（BS55-005）で相手スピリット破壊 → ウラベe2が発火
        const s3 = game("006-q8595-ok")
        s3.turnPlayer = "p1"
        s3.phase = "attack"
        putOnField(s3, "p1", BS55_006, 2) // Lv2
        placeBurst(s3, "p1", BS55_005) // 起幻スピリットのバースト
        const oppTarget = putOnField(s3, "p2", VANILLA, 1)
        const oppDealer = putOnField(s3, "p2", VANILLA, 1)
        const life3Before = s3.players.p2.life
        resolveAction(s3, "p2", oppDealer, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "アマクサのバースト効果で相手スピリット破壊")
        assert(s3.players.p2.life === life3Before - 1, "起幻スピリットのバースト効果破壊でもウラベe2が発火（Q8595）")

        // (d) 動かない：起幻を持たないスピリットの効果破壊／メインステップ中の破壊では発火しない
        const s4 = game("006-e2-ng")
        s4.turnPlayer = "p1"
        s4.phase = "attack"
        putOnField(s4, "p1", BS55_006, 2) // Lv2
        const nonKigen = putOnField(s4, "p1", VANILLA, 1) // 起幻なし
        putOnField(s4, "p2", VANILLA, 1)
        const life4Before = s4.players.p2.life
        resolveAction(s4, "p1", nonKigen, { type: "destroy", count: 1 })
        assert(s4.players.p2.life === life4Before, "起幻を持たないスピリットの効果破壊では発火しない")

        s4.phase = "main"
        const kigen = putOnField(s4, "p1", BS55_006, 2)
        putOnField(s4, "p2", VANILLA, 1)
        resolveAction(s4, "p1", kigen, { type: "destroy", count: 1 })
        assert(s4.players.p2.life === life4Before, "メインステップ中では発火しない")
    }

    console.log("=== 10. BS55-007 輝龍シャイニング・ドラゴンX e1（ライフ4以下で赤ブレイヴ/転醒スピリット1コスト召喚＋BP15000以下破壊）・e2（カウント上限UP破壊＋ターン1回復） ===")
    {
        // (a) e1 動く：ライフ4で手札の赤ブレイヴを1コスト召喚 → BP15000以下破壊
        const s1 = game("007-e1-brave")
        s1.turnPlayer = "p1"
        s1.phase = "main"
        s1.players.p1.life = 4
        s1.players.p1.hand = [BS55_007, RED_BRAVE]
        const opp15k = putOnField(s1, "p2", T_BP15000_SP, 1)
        assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "シャイニングXを召喚")
        assert(
            s1.players.p1.field.spirits.some((sp) => sp.cardId === RED_BRAVE) ||
                s1.players.p1.field.combinedBraves.some((b) => b.cardId === RED_BRAVE),
            "赤ブレイヴを1コストで召喚できた",
        )
        assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp15k.instanceId), "召喚できたのでBP15000以下を破壊")

        // (b) e1 動く：ライフ4で手札の赤転醒スピリットを1コスト召喚 → BP15000以下破壊
        const s2 = game("007-e1-rebirth")
        s2.turnPlayer = "p1"
        s2.phase = "main"
        s2.players.p1.life = 4
        s2.players.p1.hand = [BS55_007, RED_REBIRTH_SP]
        const opp15k2 = putOnField(s2, "p2", T_BP15000_SP, 1)
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "シャイニングXを召喚（転醒スピリット）")
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === RED_REBIRTH_SP), "赤の転醒スピリットを1コストで召喚できた")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp15k2.instanceId), "召喚できたのでBP15000以下を破壊")

        // (c) e1 動かない：ライフ5では発動しない
        const s3 = game("007-e1-life5-ng")
        s3.turnPlayer = "p1"
        s3.phase = "main"
        s3.players.p1.life = 5
        s3.players.p1.hand = [BS55_007, RED_REBIRTH_SP]
        const opp3 = putOnField(s3, "p2", VANILLA, 1)
        assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "ライフ5でシャイニングXを召喚")
        assert(s3.players.p1.hand.includes(RED_REBIRTH_SP), "ライフ5では手札召喚が発動しない")
        assert(s3.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "ライフ5では破壊も起きない")

        // (d) e2 動く：Lv2アタック時、カウント2で上限BP20000のアルティメットを破壊し回復。同ターン2回目の破壊では回復しない
        const s4 = game("007-e2-ok")
        s4.turnPlayer = "p1"
        s4.phase = "attack"
        addCount(s4, "p1", 2) // 上限 10000 + 2*5000 = 20000
        const sd = putOnField(s4, "p1", BS55_007, 3) // Lv2
        const oppUlt = putOnField(s4, "p2", T_BP20000_ULT, 1)
        const oppSp2 = putOnField(s4, "p2", VANILLA, 1)
        assert(handleAction(s4, "p1", { type: "attack", instanceId: sd.instanceId }) === null, "1回目アタック")
        assert(!s4.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "カウント2でBP20000のアルティメットを破壊")
        assert(!sd.isRested, "破壊したので1回目は回復した")
        // バトル終了して2回目アタック（フラッシュは防御側p2から優先）
        assert(handleAction(s4, "p2", { type: "pass" }) === null, "フラッシュパス1（p2）")
        assert(handleAction(s4, "p1", { type: "pass" }) === null, "フラッシュパス2（p1）")
        assert(handleAction(s4, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(handleAction(s4, "p1", { type: "attack", instanceId: sd.instanceId }) === null, "2回目アタック")
        assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "2回目も相手スピリットを破壊")
        assert(sd.isRested, "回復はターンに1回なので2回目は回復しない")

        // (e) e2 動かない：Lv1ではアタック時破壊も回復もしない
        const s5 = game("007-e2-lv1-ng")
        s5.turnPlayer = "p1"
        s5.phase = "attack"
        const sdLv1 = putOnField(s5, "p1", BS55_007, 1) // Lv1
        const opp5 = putOnField(s5, "p2", VANILLA, 1)
        assert(handleAction(s5, "p1", { type: "attack", instanceId: sdLv1.instanceId }) === null, "Lv1アタック")
        assert(s5.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId), "Lv1では破壊しない")
        assert(sdLv1.isRested, "Lv1では回復しない")
    }

    console.log("=== 11. BS55-008 天魔王ゴッド・ゼクス -焔ノ型- e1（相手破壊/消滅後バースト・シンボル1破壊・六天連鎖3色回収・Q8599）・e2（Lv2アタック時2ドロー） ===")
    {
        // (a) 動く：相手による破壊後 → 召喚（赤シンボル確保：Q8599）＋シンボル1つ破壊＋青・緑・赤の3色でトラッシュのロクテン回収
        const s1 = game("008-e1-destroy-3colors")
        placeBurst(s1, "p1", BS55_008)
        const victim = putOnField(s1, "p1", VANILLA, 1)
        putOnField(s1, "p1", T_BLUE_SP, 1) // 青
        putOnField(s1, "p1", T_GREEN_SP, 1) // 緑（焔ノ型が召喚されて赤が加わり3色になる：Q8599）
        s1.players.p1.trashCards = [ROKUTEN_CARD]
        const opp1Sym = putOnField(s1, "p2", VANILLA, 1) // シンボル1つ
        const opp2Sym = putOnField(s1, "p2", T_TWO_SYM_SP, 1) // シンボル2つ（対象外）
        resolveAction(s1, "p2", opp2Sym, { type: "destroy", count: 1 })
        assert(s1.players.p1.burst === null, "相手効果破壊後にバースト発動")
        assert(s1.players.p1.field.spirits.some((x) => x.cardId === BS55_008), "焔ノ型が召喚された")
        assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp1Sym.instanceId), "シンボル1つの相手スピリットを破壊")
        assert(s1.players.p2.field.spirits.some((x) => x.instanceId === opp2Sym.instanceId), "シンボル2つの相手スピリットは破壊されない")
        assert(s1.players.p1.hand.includes(ROKUTEN_CARD), "自身の赤を含むシンボル3色でトラッシュのロクテンを回収（Q8599）")

        // (b) 動く：相手効果による消滅後にも発動。シンボル2色以下ではトラッシュ回収なし
        const s2 = game("008-e1-vanish-2colors")
        placeBurst(s2, "p1", BS55_008)
        putOnField(s2, "p1", VANILLA, 1)
        putOnField(s2, "p1", T_BLUE_SP, 1) // 青＋召喚した焔ノ型の赤＝2色のみ
        s2.players.p1.trashCards = [ROKUTEN_CARD]
        const oppRemover = putOnField(s2, "p2", VANILLA, 1)
        resolveAction(s2, "p2", oppRemover, { type: "removeCores", from: ["spirit"], count: 1, target: "spread", to: "trash" })
        assert(s2.players.p1.burst === null, "相手効果による消滅後にも発動")
        assert(s2.players.p1.field.spirits.some((x) => x.cardId === BS55_008), "消滅後バーストで召喚された")
        assert(!s2.players.p1.hand.includes(ROKUTEN_CARD), "シンボル2色では六天連鎖の回収は起きない")

        // (c) 動かない：自分の効果による破壊では発動しない
        const s3 = game("008-e1-own-ng")
        placeBurst(s3, "p1", BS55_008)
        putOnField(s3, "p1", VANILLA, 1)
        const ownKiller = putOnField(s3, "p1", VANILLA, 1)
        resolveAction(s3, "p1", ownKiller, { type: "destroy", side: "own", count: 1 })
        assert(s3.players.p1.burst === BS55_008, "自分の効果による破壊では発動しない")

        // (d) e2：Lv2アタック時2ドロー／Lv1ではドローしない
        const s4 = game("008-e2-ok")
        s4.turnPlayer = "p1"
        s4.phase = "attack"
        const zexLv2 = putOnField(s4, "p1", BS55_008, 3) // Lv2
        const hand4 = s4.players.p1.hand.length
        assert(handleAction(s4, "p1", { type: "attack", instanceId: zexLv2.instanceId }) === null, "Lv2アタック")
        assert(s4.players.p1.hand.length === hand4 + 2, "Lv2アタック時に2枚ドロー")

        const s5 = game("008-e2-lv1-ng")
        s5.turnPlayer = "p1"
        s5.phase = "attack"
        const zexLv1 = putOnField(s5, "p1", BS55_008, 1) // Lv1
        const hand5 = s5.players.p1.hand.length
        assert(handleAction(s5, "p1", { type: "attack", instanceId: zexLv1.instanceId }) === null, "Lv1アタック")
        assert(s5.players.p1.hand.length === hand5, "Lv1アタック時はドローしない")
    }
} finally {
    for (const c of TEMP_CARDS) CARD_DB.delete(c.cardId)
}

console.log("すべてのチェックに合格しました 🎉（part2451）")
