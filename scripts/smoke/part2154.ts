// smoke パート2154（BSC34-u08：F3435-7 / F3435-8 / F3435-13 と BSC34-018・BSC34-X01・SD48-007・P19-05）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { instHasColor } from "../../shared/rules/level"
import { instanceSymbolMarks } from "../../shared/rules/symbols"
import { unpayablePayReasonShared } from "../../shared/rules/payResolve"
import { activateBurstCard } from "../../server/src/logic/keywords/burst"

const GELEF = "BSC34-018" // 聖刻騎兵ディフェンダー・ゲレフ（白・アルティメット・コスト7・武装）
const GEN_SIEG = "BSC34-X01" // 創龍皇ジェネレイター・ジークフリード（赤・スピリット・コスト6・古竜）
const MAMMO = "SD48-007" // 古代象龍マンモ・ラーガ（赤・スピリット・コスト5・古竜）
const BATREY = "P19-05" // 輝石の竜玉使いバトレイ（紫・スピリット・コスト3・死竜）
const ZEBRA = "BS39-004" // シューティングゼブラー（移行確認：ultimate のみ BP+10000）
const GODZILLA = "BSC26-015" // ゴジラ［1989］（移行確認：highestBp のみ BP+10000）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED3 = "BS01-012" // 赤・コスト3以上
const RED_MAGIC = "BS01-116" // オフェンシブオーラ（赤・マジック・フラッシュ）
const WHITE_MAGIC = "BS01-146" // ドリームリボン（白・マジック・相手スピリット1体バウンス）
const WHITE_BURST_MAGIC = "BS14-105" // 氷河零刀斬（白・マジック・バースト：ライフ減少後）
const WHITE_ULT_BUSOU = "BS24-068" // アルティメット・エムブラ（白・アルティメット・武装）
const BRAVE = "BS10-068" // ビーム・ビートル（ブレイヴ・合体アタック時相手1体疲労）

// テスト用一時カード（finally で必ず削除する）
const TEST_SOZO = "TEST-2154-SOZO"
const TEST_WHITE_DRAW_MAGIC = "TEST-2154-WHITE-DRAW"
const TEST_WHITE_MULTI_MAGIC = "TEST-2154-WHITE-MULTI"
const TEST_WHITE_SPIRIT_BURST = "TEST-2154-WHITE-SP-BURST"
const TEST_WHITE_ULT_NON_BUSOU = "TEST-2154-WHITE-ULT-PLAIN"
const TEST_OPP_BOUNCE_DISCARD = "TEST-2154-OPP-BOUNCE-DISCARD"
const TEST_SELF_BOUNCE_DRAW = "TEST-2154-SELF-BOUNCE-DRAW"

const TEST_CARDS: CardData[] = [
    {
        cardId: TEST_SOZO,
        name: "テスト創造スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: ["red"],
        family: ["創造"],
        levels: [
            { level: 1, cores: 1, bp: 2000 },
            { level: 2, cores: 3, bp: 5000 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: TEST_WHITE_DRAW_MAGIC,
        name: "テスト白ドローマジック",
        type: "magic",
        colors: ["white"],
        cost: 2,
        reduction: ["white"],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：デッキから1枚ドローする。",
        effects: [
            {
                id: "TEST-2154-WHITE-DRAW-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: TEST_WHITE_MULTI_MAGIC,
        name: "テスト白赤多色マジック",
        type: "magic",
        colors: ["white", "red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: TEST_WHITE_SPIRIT_BURST,
        name: "テスト白スピリットバースト",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: ["white"],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "TEST-2154-WHITE-SP-BURST-e1",
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "summon", from: "burst" },
            },
        ],
    },
    {
        cardId: TEST_WHITE_ULT_NON_BUSOU,
        name: "テスト白非武装アルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 5,
        reduction: ["white"],
        family: ["機獣"],
        levels: [{ level: 3, cores: 1, bp: 8000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: TEST_OPP_BOUNCE_DISCARD,
        name: "テスト相手バウンス時手札破棄",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "TEST-2154-OPP-BOUNCE-DISCARD-e1",
                kind: "fieldEvent",
                event: "ownSpiritReturnedToHand",
                levels: [1],
                action: { type: "discard", side: "opponent", from: "hand", count: 1 },
            },
        ],
    },
    {
        cardId: TEST_SELF_BOUNCE_DRAW,
        name: "テスト自分バウンス時ドロー",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "TEST-2154-SELF-BOUNCE-DRAW-e1",
                kind: "fieldEvent",
                event: "opponentSpiritReturned",
                source: { kind: "any" },
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
]

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackFlash(s: GameState, attackerId: string) {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
}

for (const c of TEST_CARDS) CARD_DB.set(c.cardId, c)
try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(GELEF).name === "聖刻騎兵ディフェンダー・ゲレフ" && getCard(GELEF).type === "ultimate", "GELEF 確認")
        assert(getCard(GEN_SIEG).name === "創龍皇ジェネレイター・ジークフリード" && getCard(GEN_SIEG).type === "spirit", "GEN_SIEG 確認")
        assert(getCard(MAMMO).name === "古代象龍マンモ・ラーガ" && getCard(MAMMO).type === "spirit", "MAMMO 確認")
        assert(getCard(BATREY).name === "輝石の竜玉使いバトレイ" && getCard(BATREY).type === "spirit", "BATREY 確認")
        assert(getCard(ZEBRA).name === "シューティングゼブラー", "ZEBRA 確認")
        assert(getCard(GODZILLA).deckName === "ゴジラ［1989］", "GODZILLA 確認")
        assert(getCard(VANILLA).cost === 1 && getCard(VANILLA).colors.includes("red"), "VANILLA 確認")
        assert(getCard(RED3).cost >= 3 && getCard(RED3).colors.includes("red"), "RED3 確認")
        assert(getCard(RED_MAGIC).type === "magic" && getCard(RED_MAGIC).colors.includes("red"), "RED_MAGIC 確認")
        assert(getCard(WHITE_MAGIC).type === "magic" && getCard(WHITE_MAGIC).colors.includes("white"), "WHITE_MAGIC 確認")
        assert(getCard(WHITE_BURST_MAGIC).type === "magic" && getCard(WHITE_BURST_MAGIC).colors.includes("white"), "WHITE_BURST_MAGIC 確認")
        assert(getCard(WHITE_ULT_BUSOU).type === "ultimate" && getCard(WHITE_ULT_BUSOU).family.includes("武装"), "WHITE_ULT_BUSOU 確認")
        assert(getCard(BRAVE).type === "brave", "BRAVE 確認")
    }

    console.log("=== 1a. F3435-7 / BSC34-018-e1: 手札の白マジック使用→1コスト召喚＋武装アルティメット3体回復 ===")
    {
        const s = game("gelef-hand-magic", true)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        const u1 = putUltimate(s, "p1", WHITE_ULT_BUSOU, 1, true)
        const u2 = putUltimate(s, "p1", WHITE_ULT_BUSOU, 1, true)
        const u3 = putUltimate(s, "p1", WHITE_ULT_BUSOU, 1, true)
        const u4 = putUltimate(s, "p1", WHITE_ULT_BUSOU, 1, true)
        const uPlain = putUltimate(s, "p1", TEST_WHITE_ULT_NON_BUSOU, 1, true)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.hand = [WHITE_MAGIC, GELEF]

        enterAttackFlash(s, atk.instanceId)
        const reserveBefore = s.players.p1.reserve
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "白マジック使用")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "相手スピリットが戻った")

        // 効果発揮後、ディフェンダー・ゲレフの1コスト召喚確認が出る
        assert(s.pendingChoice?.kind === "option", "BSC34-018-e1 の召喚確認が出る")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "召喚を承諾")
        assert(s.pendingChoice?.kind === "option", "維持コア数選択")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "コア1個で召喚")
        // 武装アルティメット3体を順に選択（非武装は候補に入らない）
        for (const u of [u1, u2, u3]) {
            assert(s.pendingChoice?.kind === "target", "武装アルティメット回復の対象選択")
            assert(!s.pendingChoice!.candidates.includes(uPlain.instanceId), "非武装アルティメットは回復候補に入らない")
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: u.instanceId }) === null, "武装アルティメットを選択")
        }
        assert(s.pendingChoice === null, "選択待ちが残らない")

        assert(s.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "ディフェンダー・ゲレフが召喚された")
        const refreshedBusou = [u1, u2, u3, u4].filter((u) => !u.isRested).length
        assert(refreshedBusou === 3, `武装アルティメットが3体回復（実際 ${refreshedBusou}）`)
        assert(u4.isRested === true, "4体目の武装アルティメットは疲労のまま")
        assert(uPlain.isRested === true, "非武装アルティメットは疲労のまま")
        // ドリームリボン（コスト4、軽減なし→4）＋ゲレフ1コスト＋維持コア1 = 6コア消費
        assert(s.players.p1.reserve === reserveBefore - 4 - 1 - 1, `支払い合計が一致（残 ${s.players.p1.reserve}）`)
    }

    console.log("=== 1b. F3435-7 / BSC34-018-e1: 白マジックの効果で引いたゲレフも召喚できる（Q19638） ===")
    {
        const s = game("gelef-drawn-by-magic", false)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        s.players.p1.hand = [TEST_WHITE_DRAW_MAGIC]
        s.players.p1.deck[0] = GELEF

        enterAttackFlash(s, atk.instanceId)
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "白ドローマジック使用")
        assert(s.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "効果で手札に加わったゲレフも召喚できた")
    }

    console.log("=== 1c. F3435-7 / BSC34-018-e1: バーストで白マジック発動→1コスト召喚＋武装アルティメット回復 ===")
    {
        const s = game("gelef-burst-magic", false)
        const oppAtk = putSpirit(s, "p2", VANILLA, 1)
        const uBusou = putUltimate(s, "p1", WHITE_ULT_BUSOU, 1, true)
        placeBurst(s, "p1", WHITE_BURST_MAGIC)
        s.players.p1.hand = [GELEF]
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.phase = "attack"
        assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス1")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス2")
        assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける→バースト発動")

        assert(s.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "白マジックのバースト発動後にゲレフが召喚された")
        assert(uBusou.isRested === false, "武装アルティメットが回復した")
    }

    console.log("=== 1d. F3435-7 / BSC34-018-e1: 派生タイミングで手札から無くなったら召喚不可／派生で引いても召喚不可（Q19638） ===")
    {
        // 相手の派生効果（バウンス時手札破棄）で手札のゲレフが破棄された場合は召喚できない
        const s1 = game("gelef-discarded-by-derived", false)
        const atk1 = putSpirit(s1, "p1", VANILLA, 1)
        putSpirit(s1, "p2", TEST_OPP_BOUNCE_DISCARD, 1)
        s1.players.p1.hand = [WHITE_MAGIC, GELEF]
        enterAttackFlash(s1, atk1.instanceId)
        assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "白マジック使用（派生で手札破棄）")
        assert(!s1.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "派生効果で手札から無くなったゲレフは召喚されない")
        assert(s1.players.p1.trashCards.includes(GELEF), "ゲレフはトラッシュにある")

        // 派生効果（バウンス時ドロー）で手札に加わったゲレフは、提示時点で手札に無かったため召喚できない
        const s2 = game("gelef-drawn-by-derived", false)
        const atk2 = putSpirit(s2, "p1", VANILLA, 1)
        putSpirit(s2, "p1", TEST_SELF_BOUNCE_DRAW, 1)
        putSpirit(s2, "p2", VANILLA, 1)
        s2.players.p1.hand = [WHITE_MAGIC]
        s2.players.p1.deck[0] = GELEF
        enterAttackFlash(s2, atk2.instanceId)
        assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "白マジック使用（派生でゲレフをドロー）")
        assert(!s2.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "派生効果で引いたゲレフは提示時点で手札に無いため召喚されない")
        assert(s2.players.p1.hand.includes(GELEF), "ゲレフは手札に残る")
    }

    console.log("=== 1e. F3435-7 / BSC34-018-e1: 成立しない場面（ライフ1・赤マジック・白スピリットバースト・手元使用・断る） ===")
    {
        // ライフ1（召喚条件：自分のライフ2以上 を満たさない）
        const sLife = game("gelef-life1", true)
        const atk = putSpirit(sLife, "p1", VANILLA, 1)
        const opp = putSpirit(sLife, "p2", VANILLA, 1)
        sLife.players.p1.life = 1
        sLife.players.p1.hand = [WHITE_MAGIC, GELEF]
        enterAttackFlash(sLife, atk.instanceId)
        assert(handleAction(sLife, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "白マジック使用")
        assert(!sLife.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "相手スピリットが戻った")
        assert(sLife.pendingChoice === null, "ライフ1では召喚確認が出ない")
        assert(!sLife.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "ライフ1では召喚されない")

        // 赤マジック使用では発動しない
        const sRed = game("gelef-red-magic", false)
        const atkR = putSpirit(sRed, "p1", VANILLA, 1)
        sRed.players.p1.hand = [RED_MAGIC, GELEF]
        enterAttackFlash(sRed, atkR.instanceId)
        assert(handleAction(sRed, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "赤マジック使用")
        assert(!sRed.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "赤マジックではゲレフは召喚されない")

        // 白スピリットのバースト発動では発動しない
        const sSpBurst = game("gelef-white-sp-burst", false)
        const oppAtk = putSpirit(sSpBurst, "p2", VANILLA, 1)
        placeBurst(sSpBurst, "p1", TEST_WHITE_SPIRIT_BURST)
        sSpBurst.players.p1.hand = [GELEF]
        sSpBurst.turnPlayer = "p2"
        sSpBurst.priorityPlayer = "p2"
        sSpBurst.phase = "attack"
        assert(handleAction(sSpBurst, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
        assert(handleAction(sSpBurst, "p1", { type: "pass" }) === null, "パス1")
        assert(handleAction(sSpBurst, "p2", { type: "pass" }) === null, "パス2")
        assert(handleAction(sSpBurst, "p1", { type: "takeLife" }) === null, "白スピリットバースト発動")
        assert(!sSpBurst.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "白スピリットバーストではゲレフは召喚されない")

        // 手元からの白マジック使用では発動しない（useFrom: "hand"）
        const sTega = game("gelef-tegamoto-magic", false)
        const atkT = putSpirit(sTega, "p1", VANILLA, 1)
        putSpirit(sTega, "p2", VANILLA, 1)
        sTega.players.p1.hand = [GELEF]
        sTega.players.p1.tegamoto = [WHITE_MAGIC]
        enterAttackFlash(sTega, atkT.instanceId)
        assert(handleAction(sTega, "p1", { type: "castMagic", handIndex: 0, fromTegamoto: true, timing: "flash" }) === null, "手元から白マジック使用")
        assert(!sTega.players.p1.field.ultimates.some((u) => u.cardId === GELEF), "手元からの使用ではゲレフは召喚されない")

        // 対話モードで断る
        const sDec = game("gelef-decline", true)
        const atkD = putSpirit(sDec, "p1", VANILLA, 1)
        const oppD = putSpirit(sDec, "p2", VANILLA, 1)
        sDec.players.p1.hand = [WHITE_MAGIC, GELEF]
        enterAttackFlash(sDec, atkD.instanceId)
        assert(handleAction(sDec, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "白マジック使用")
        assert(!sDec.players.p2.field.spirits.some((x) => x.instanceId === oppD.instanceId), "相手スピリットが戻った")
        assert(sDec.pendingChoice?.kind === "option", "確認が出る")
        const resBeforeDec = sDec.players.p1.reserve
        assert(handleAction(sDec, "p1", { type: "resolveChoice" }) === null, "召喚を断る")
        assert(sDec.pendingChoice === null, "選択待ちなし")
        assert(sDec.players.p1.hand.includes(GELEF), "断ったので手札に残る")
        assert(sDec.players.p1.reserve === resBeforeDec, "断ったのでコアが減らない")
    }

    console.log("=== 1f. BSC34-018-e2: Lv4 自分アタックステップ・トラッシュ白1色マジック3枚以上で白アルティメットに白シンボル+1（重複しない） ===")
    {
        const s = game("gelef-e2", false)
        const g1 = putUltimate(s, "p1", GELEF, 2) // Lv4
        const g2 = putUltimate(s, "p1", GELEF, 2) // 2体目（重複しない確認）
        const uWhite = putUltimate(s, "p1", WHITE_ULT_BUSOU, 1)
        s.players.p1.trashCards = [WHITE_MAGIC, WHITE_MAGIC, WHITE_BURST_MAGIC]
        refreshLevelAsOverrides(s)

        // メインステップでは増えない
        assert(instanceSymbolMarks(uWhite).filter((c) => c === "white").length === 0, "メインステップでは白シンボル追加なし")

        // 自分のアタックステップで+1（2体いても+1）
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(instanceSymbolMarks(uWhite).filter((c) => c === "white").length === 1, "Lv4・白1色マジック3枚で白シンボル+1（重複しない）")
        assert(instanceSymbolMarks(g1).filter((c) => c === "white").length === 1, "ゲレフ自身にも白シンボル+1")

        // 白1色マジック2枚＋多色（白/赤）1枚では条件を満たさない
        s.players.p1.trashCards = [WHITE_MAGIC, WHITE_MAGIC, TEST_WHITE_MULTI_MAGIC]
        refreshLevelAsOverrides(s)
        assert(instanceSymbolMarks(uWhite).filter((c) => c === "white").length === 0, "白1色マジック2枚＋多色1枚では追加なし")

        // Lv3 に下げると追加なし
        s.players.p1.trashCards = [WHITE_MAGIC, WHITE_MAGIC, WHITE_BURST_MAGIC]
        g1.cores = 1
        g2.cores = 1
        refreshLevelAsOverrides(s)
        assert(instanceSymbolMarks(uWhite).filter((c) => c === "white").length === 0, "Lv3 では追加なし")
    }

    console.log("=== 2a. BSC34-X01-e1/e2/e3: 煌臨（赤＆コスト3以上）と煌臨時・アタック時の創造シンボル+1（動的適用 Q12341） ===")
    {
        const s = game("gensieg-kourin", false)
        const hostRed3 = putSpirit(s, "p1", RED3, 2)
        const sozo1 = putSpirit(s, "p1", TEST_SOZO, 1)
        const nonSozo = putSpirit(s, "p1", VANILLA, 1)
        s.players.p1.hand = [GEN_SIEG]

        // メインステップでは煌臨できない
        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostRed3.instanceId }) !== null, "メインステップは煌臨不可")

        // アタックステップ・フラッシュで赤コスト3以上に煌臨
        enterAttackFlash(s, nonSozo.instanceId)
        // コスト1（赤）には煌臨できない
        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonSozo.instanceId }) !== null, "コスト3未満には煌臨不可")
        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostRed3.instanceId }) === null, "赤コスト3以上に煌臨")

        const sieg = s.players.p1.field.spirits.find((x) => x.cardId === GEN_SIEG)!
        assert(sieg !== undefined && sieg.kourinOrigins?.length === 1, "煌臨成功・煌臨元1枚")
        assert(instanceSymbolMarks(sozo1).filter((c) => c === "red").length === 2, "煌臨時：創造スピリットの赤シンボルが+1（計2）")
        assert(instanceSymbolMarks(nonSozo).filter((c) => c === "red").length === 1, "非創造には追加されない")

        // Q12341：後から出た創造スピリットにも付く
        const sozoLater = putSpirit(s, "p1", TEST_SOZO, 1)
        assert(instanceSymbolMarks(sozoLater).filter((c) => c === "red").length === 2, "後から出た創造スピリットにも赤シンボル+1")

        // アタック時（e3）でも追加される
        assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス（相手）")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス（自分）")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "バトル終了")
        assert(handleAction(s, "p1", { type: "attack", instanceId: sieg.instanceId }) === null, "ジェネレイター・ジークフリードがアタック")
        assert(instanceSymbolMarks(sozo1).filter((c) => c === "red").length === 3, "アタック時：創造スピリットの赤シンボルがさらに+1（計3）")
    }

    console.log("=== 2b. F3435-8 / BSC34-X01-e4: 両方払える（対話で選択肢2つ→手札破棄／煌臨元破棄） ===")
    {
        // 手札破棄を選ぶ
        const s1 = game("gensieg-e4-hand", true)
        const sieg1 = putSpirit(s1, "p1", GEN_SIEG, 2, true) // Lv2 疲労
        sieg1.kourinOrigins = [RED3]
        const sozo1 = putSpirit(s1, "p1", TEST_SOZO, 1, true)
        const sozo2 = putSpirit(s1, "p1", TEST_SOZO, 1, true)
        const sozo3 = putSpirit(s1, "p1", TEST_SOZO, 1, true)
        const sozo4 = putSpirit(s1, "p1", TEST_SOZO, 1, true)
        const nonSozo = putSpirit(s1, "p1", VANILLA, 1, true)
        const atk1 = putSpirit(s1, "p1", VANILLA, 1)
        s1.players.p1.hand = [VANILLA]

        enterAttackFlash(s1, atk1.instanceId)
        assert(handleAction(s1, "p1", { type: "activateAbility", instanceId: sieg1.instanceId, effectId: "BSC34-X01-e4" }) === null, "e4 起動")
        assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.options?.length === 2, "両方払えるので2択が出る")
        assert(handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) === null, "0: 手札1枚破棄を選択")
        // 回復対象（創造3体まで）を順に選択
        for (const sp of [sozo1, sozo2, sozo3]) {
            assert(s1.pendingChoice?.kind === "target", "創造スピリット回復対象選択")
            assert(!s1.pendingChoice!.candidates.includes(nonSozo.instanceId), "非創造は回復候補に入らない")
            assert(handleAction(s1, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "創造スピリットを選択")
        }
        assert(s1.pendingChoice === null, "選択待ちなし")
        assert(s1.players.p1.hand.length === 0 && s1.players.p1.trashCards.includes(VANILLA), "手札1枚が破棄された")
        assert(sieg1.kourinOrigins?.length === 1, "煌臨元は残る")
        assert(sieg1.isRested === false, "自身が回復した")
        assert(!sozo1.isRested && !sozo2.isRested && !sozo3.isRested && sozo4.isRested, "創造3体が回復し4体目は疲労のまま")
        assert(nonSozo.isRested === true, "非創造は疲労のまま")

        // ターンに1回（2回目は不可）
        assert(handleAction(s1, "p2", { type: "pass" }) === null, "相手パス")
        assert(handleAction(s1, "p1", { type: "activateAbility", instanceId: sieg1.instanceId, effectId: "BSC34-X01-e4" }) !== null, "同ターン2回目は不可")

        // 煌臨元破棄を選ぶ
        const s2 = game("gensieg-e4-origin", true)
        const sieg2 = putSpirit(s2, "p1", GEN_SIEG, 2, true)
        sieg2.kourinOrigins = [RED3]
        const atk2 = putSpirit(s2, "p1", VANILLA, 1)
        s2.players.p1.hand = [VANILLA]

        enterAttackFlash(s2, atk2.instanceId)
        assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: sieg2.instanceId, effectId: "BSC34-X01-e4" }) === null, "e4 起動")
        assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.length === 2, "2択が出る")
        assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! }) === null, "1: 煌臨元1枚破棄を選択")
        assert(s2.pendingChoice === null, "創造0体でも追加の選択待ち無しで完了")
        assert(s2.players.p1.hand.length === 1, "手札は残る")
        assert((sieg2.kourinOrigins?.length ?? 0) === 0 && s2.players.p1.trashCards.includes(RED3), "煌臨元1枚がトラッシュへ破棄された")
        assert(sieg2.isRested === false, "自身が回復した")
    }

    console.log("=== 2c. F3435-8 / BSC34-X01-e4: 片方しか払えないときは聞かずに払う／両方払えないときは使用不可 ===")
    {
        // 手札のみ（煌臨元なし）→ option 選択を出さずにそのまま手札破棄
        const sHandOnly = game("gensieg-e4-hand-only", true)
        const siegH = putSpirit(sHandOnly, "p1", GEN_SIEG, 2, true)
        const atkH = putSpirit(sHandOnly, "p1", VANILLA, 1)
        sHandOnly.players.p1.hand = [VANILLA]
        enterAttackFlash(sHandOnly, atkH.instanceId)
        assert(handleAction(sHandOnly, "p1", { type: "activateAbility", instanceId: siegH.instanceId, effectId: "BSC34-X01-e4" }) === null, "手札のみで起動")
        assert(sHandOnly.pendingChoice === null, "片方のみなのでコスト選択を聞かずに完了")
        assert(sHandOnly.players.p1.hand.length === 0 && siegH.isRested === false, "手札破棄＆回復")

        // 煌臨元のみ（手札0）→ option 選択を出さずにそのまま煌臨元破棄
        const sOriginOnly = game("gensieg-e4-origin-only", true)
        const siegO = putSpirit(sOriginOnly, "p1", GEN_SIEG, 2, true)
        siegO.kourinOrigins = [RED3]
        const atkO = putSpirit(sOriginOnly, "p1", VANILLA, 1)
        sOriginOnly.players.p1.hand = []
        enterAttackFlash(sOriginOnly, atkO.instanceId)
        assert(handleAction(sOriginOnly, "p1", { type: "activateAbility", instanceId: siegO.instanceId, effectId: "BSC34-X01-e4" }) === null, "煌臨元のみで起動")
        assert(sOriginOnly.pendingChoice === null, "片方のみなのでコスト選択を聞かずに完了")
        assert((siegO.kourinOrigins?.length ?? 0) === 0 && siegO.isRested === false, "煌臨元破棄＆回復")

        // 両方払えない（手札0 かつ 煌臨元0）→ 画面側判定もサーバも不可
        const sNone = game("gensieg-e4-unpayable", true)
        const siegN = putSpirit(sNone, "p1", GEN_SIEG, 2, true)
        const atkN = putSpirit(sNone, "p1", VANILLA, 1)
        sNone.players.p1.hand = []
        enterAttackFlash(sNone, atkN.instanceId)
        const e4Def = getCard(GEN_SIEG).effects.find((e) => e.id === "BSC34-X01-e4")!
        if (e4Def.kind !== "activated" || e4Def.action.type !== "pay") throw new Error("e4 定義確認")
        assert(unpayablePayReasonShared(sNone, "p1", e4Def.action, getCard(GEN_SIEG), siegN) !== null, "画面側判定で払えないと判定")
        assert(handleAction(sNone, "p1", { type: "activateAbility", instanceId: siegN.instanceId, effectId: "BSC34-X01-e4" }) !== null, "サーバ側でも使用不可")

        // Lv1 では不可
        const sLv1 = game("gensieg-e4-lv1", false)
        const sieg1 = putSpirit(sLv1, "p1", GEN_SIEG, 1, true)
        const atk1 = putSpirit(sLv1, "p1", VANILLA, 1)
        sLv1.players.p1.hand = [VANILLA]
        enterAttackFlash(sLv1, atk1.instanceId)
        assert(handleAction(sLv1, "p1", { type: "activateAbility", instanceId: sieg1.instanceId, effectId: "BSC34-X01-e4" }) !== null, "Lv1では使用不可")
    }

    console.log("=== 3a. F3435-13 / SD48-007-e1: 指定アタックでBP+10000（スピリット/アルティメット）・通常ブロックでは付かない ===")
    {
        // 相手スピリットを指定アタック
        const s1 = game("mammo-direct-sp", false)
        const mammo = putSpirit(s1, "p1", MAMMO, 1) // Lv1 BP5000
        const oppSp = putSpirit(s1, "p2", VANILLA, 1, true) // 疲労状態でも指定可能（Q17047）
        assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s1, "p1", { type: "attack", instanceId: mammo.instanceId, targetSpiritInstanceId: oppSp.instanceId }) === null, "疲労スピリットを指定アタック")
        assert(effectiveBp(s1, "p1", mammo) === 15000, `指定アタック中 BP+10000（実際 ${effectiveBp(s1, "p1", mammo)}）`)
        assert(handleAction(s1, "p2", { type: "pass" }) === null, "パス1")
        assert(handleAction(s1, "p1", { type: "pass" }) === null, "パス2（バトル解決）")
        assert(effectiveBp(s1, "p1", mammo) === 5000, "バトル終了後に BP+10000 が戻る")

        // 相手アルティメットを指定アタック
        const s2 = game("mammo-direct-ult", false)
        const mammo2 = putSpirit(s2, "p1", MAMMO, 1)
        const oppUlt = putUltimate(s2, "p2", WHITE_ULT_BUSOU, 1)
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: mammo2.instanceId, targetSpiritInstanceId: oppUlt.instanceId }) === null, "アルティメットを指定アタック")
        assert(effectiveBp(s2, "p1", mammo2) === 15000, `アルティメット指定アタック中 BP+10000（実際 ${effectiveBp(s2, "p1", mammo2)}）`)

        // 通常アタックをブロックされた場合は BP+10000 が付かない
        const s3 = game("mammo-normal-block", false)
        const mammo3 = putSpirit(s3, "p1", MAMMO, 1) // BP5000
        const oppBlk = putSpirit(s3, "p2", RED3, 1)
        assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s3, "p1", { type: "attack", instanceId: mammo3.instanceId }) === null, "通常アタック")
        assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス1")
        assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス2")
        assert(handleAction(s3, "p2", { type: "block", instanceId: oppBlk.instanceId }) === null, "ブロック宣言")
        assert(effectiveBp(s3, "p1", mammo3) === 5000, `通常アタックのブロックでは BP+10000 されない（実際 ${effectiveBp(s3, "p1", mammo3)}）`)
    }

    console.log("=== 3b. SD48-007-e2: 【合体中】Lv2 アタックのバトル終了時に相手ライフ1個を相手リザーブへ ===")
    {
        // 合体中 Lv2 → バトル終了時に相手ライフ-1（ブロックされても発動）
        const s1 = game("mammo-e2-combined", false)
        const mammo = putSpirit(s1, "p1", MAMMO, 3) // Lv2
        const brv = putSpirit(s1, "p1", BRAVE, 1)
        assert(handleAction(s1, "p1", { type: "combineBrave", braveInstanceId: brv.instanceId, hostInstanceId: mammo.instanceId }) === null, "ブレイヴ合体")
        putSpirit(s1, "p2", GODZILLA, 1) // ビーム・ビートルの疲労対象（BP高）
        const oppBlk = putSpirit(s1, "p2", VANILLA, 1) // ブロッカー
        const oppLifeBefore = s1.players.p2.life
        const oppResBefore = s1.players.p2.reserve
        assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s1, "p1", { type: "attack", instanceId: mammo.instanceId }) === null, "合体Lv2アタック")
        assert(handleAction(s1, "p2", { type: "pass" }) === null, "パス1")
        assert(handleAction(s1, "p1", { type: "pass" }) === null, "パス2")
        assert(handleAction(s1, "p2", { type: "block", instanceId: oppBlk.instanceId }) === null, "ブロック")
        assert(handleAction(s1, "p2", { type: "pass" }) === null, "ブロック後パス1")
        assert(handleAction(s1, "p1", { type: "pass" }) === null, "ブロック後パス2（バトル終了）")
        assert(s1.players.p2.life === oppLifeBefore - 1, "バトル終了時に相手ライフが1減る")
        assert(s1.players.p2.reserve === oppResBefore + 2, "ライフ1個＋破壊スピリット1個が相手リザーブへ")

        // 非合体 Lv2 → 発動しない
        const s2 = game("mammo-e2-uncombined", false)
        const mammo2 = putSpirit(s2, "p1", MAMMO, 3)
        const oppBlk2 = putSpirit(s2, "p2", VANILLA, 1)
        const oppLife2 = s2.players.p2.life
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: mammo2.instanceId }) === null, "非合体Lv2アタック")
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス1")
        assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス2")
        assert(handleAction(s2, "p2", { type: "block", instanceId: oppBlk2.instanceId }) === null, "ブロック")
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "ブロック後パス1")
        assert(handleAction(s2, "p1", { type: "pass" }) === null, "ブロック後パス2")
        assert(s2.players.p2.life === oppLife2, "非合体では相手ライフは減らない")

        // 合体中 Lv1 → 発動しない
        const s3 = game("mammo-e2-lv1", false)
        const mammo3 = putSpirit(s3, "p1", MAMMO, 1) // Lv1
        const brv3 = putSpirit(s3, "p1", BRAVE, 1)
        assert(handleAction(s3, "p1", { type: "combineBrave", braveInstanceId: brv3.instanceId, hostInstanceId: mammo3.instanceId }) === null, "ブレイヴ合体")
        putSpirit(s3, "p2", GODZILLA, 1)
        const oppBlk3 = putSpirit(s3, "p2", VANILLA, 1)
        const oppLife3 = s3.players.p2.life
        assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s3, "p1", { type: "attack", instanceId: mammo3.instanceId }) === null, "合体Lv1アタック")
        assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス1")
        assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス2")
        assert(handleAction(s3, "p2", { type: "block", instanceId: oppBlk3.instanceId }) === null, "ブロック")
        assert(handleAction(s3, "p2", { type: "pass" }) === null, "ブロック後パス1")
        assert(handleAction(s3, "p1", { type: "pass" }) === null, "ブロック後パス2")
        assert(s3.players.p2.life === oppLife3, "Lv1では相手ライフは減らない")
    }

    console.log("=== 4. F3435-13 / P19-05 輝石の竜玉使いバトレイ（e1:赤/黄扱い・e2:アタック時無色・e3:コア3以下指定BP+5000・e4:Lv3ボトムドロー） ===")
    {
        const s = game("batrey-all", false)
        const bat = putSpirit(s, "p1", BATREY, 3) // Lv3 BP5000
        const opp3 = putSpirit(s, "p2", VANILLA, 3)
        const opp4 = putSpirit(s, "p2", VANILLA, 4)
        s.players.p1.deck[s.players.p1.deck.length - 1] = RED_MAGIC // ボトムを固定

        // e1: 非アタック時は紫・赤・黄として扱う
        assert(instHasColor(bat, "purple") && instHasColor(bat, "red") && instHasColor(bat, "yellow"), "e1: 紫/赤/黄として扱う")
        assert(!instHasColor(bat, "white"), "e1: 白ではない")

        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        // e3: コア4個以上には指定アタック不可
        assert(handleAction(s, "p1", { type: "attack", instanceId: bat.instanceId, targetSpiritInstanceId: opp4.instanceId }) !== null, "e3: コア4個以上は指定不可")
        // e3: コア3個以下には指定アタック可能 → BP+5000 & e2: 無色 & e4: デッキ下から1枚ドロー
        assert(handleAction(s, "p1", { type: "attack", instanceId: bat.instanceId, targetSpiritInstanceId: opp3.instanceId }) === null, "e3: コア3個以下を指定アタック")
        assert(effectiveBp(s, "p1", bat) === 10000, `e3: 指定アタックで BP+5000（実際 ${effectiveBp(s, "p1", bat)}）`)
        assert(!instHasColor(bat, "purple") && !instHasColor(bat, "red") && !instHasColor(bat, "yellow"), "e2: アタック中は無色扱い")
        assert(s.players.p1.hand.includes(RED_MAGIC), "e4: Lv3 アタック時にデッキの下から1枚ドロー")

        // Lv2 ではボトムドローしない・通常アタックをブロックされた場合は BP+5000 が付かない
        const s2 = game("batrey-lv2-normal", false)
        const bat2 = putSpirit(s2, "p1", BATREY, 2) // Lv2 BP3000
        const oppBlk = putSpirit(s2, "p2", VANILLA, 2)
        s2.players.p1.hand = []
        s2.players.p1.deck[s2.players.p1.deck.length - 1] = RED_MAGIC
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: bat2.instanceId }) === null, "Lv2通常アタック")
        assert(s2.players.p1.hand.length === 0, "e4: Lv2ではドローしない")
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス1")
        assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス2")
        assert(handleAction(s2, "p2", { type: "block", instanceId: oppBlk.instanceId }) === null, "ブロック")
        assert(effectiveBp(s2, "p1", bat2) === 3000, `通常アタックのブロックでは BP+5000 されない（実際 ${effectiveBp(s2, "p1", bat2)}）`)

        // Lv1 では指定アタック不可＆アタック中も無色にならない
        const s1 = game("batrey-lv1", false)
        const bat1 = putSpirit(s1, "p1", BATREY, 1)
        const opp1 = putSpirit(s1, "p2", VANILLA, 1)
        assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s1, "p1", { type: "attack", instanceId: bat1.instanceId, targetSpiritInstanceId: opp1.instanceId }) !== null, "Lv1では指定アタック不可")
        assert(handleAction(s1, "p1", { type: "attack", instanceId: bat1.instanceId }) === null, "Lv1通常アタック")
        assert(instHasColor(bat1, "red") && instHasColor(bat1, "yellow"), "Lv1アタック時は無色にならない")
    }

    console.log("=== 5. F3435-13 移行確認: BS39-004（ultimate のみ）と BSC26-015（highestBp のみ） ===")
    {
        // BS39-004: アルティメット指定で BP+10000、スピリット指定では付かない
        const sZ1 = game("zebra-ult", false)
        const z1 = putSpirit(sZ1, "p1", ZEBRA, 1) // BP4000
        const oppU = putUltimate(sZ1, "p2", WHITE_ULT_BUSOU, 1)
        assert(handleAction(sZ1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(sZ1, "p1", { type: "attack", instanceId: z1.instanceId, targetSpiritInstanceId: oppU.instanceId }) === null, "アルティメット指定")
        assert(effectiveBp(sZ1, "p1", z1) === 14000, `BS39-004 アルティメット指定で BP+10000（実際 ${effectiveBp(sZ1, "p1", z1)}）`)

        const sZ2 = game("zebra-sp", false)
        const z2 = putSpirit(sZ2, "p1", ZEBRA, 1)
        const oppS = putSpirit(sZ2, "p2", VANILLA, 1)
        assert(handleAction(sZ2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(sZ2, "p1", { type: "attack", instanceId: z2.instanceId, targetSpiritInstanceId: oppS.instanceId }) === null, "スピリット指定")
        assert(effectiveBp(sZ2, "p1", z2) === 4000, `BS39-004 スピリット指定では BP+ なし（実際 ${effectiveBp(sZ2, "p1", z2)}）`)

        // BSC26-015: 最もBPの高い相手スピリット指定で BP+10000、それ以外では付かない
        const sG1 = game("godzilla-high", false)
        const g1 = putSpirit(sG1, "p1", GODZILLA, 1) // BP7000
        const oppLow = putSpirit(sG1, "p2", VANILLA, 1) // BP1000
        const oppHigh = putSpirit(sG1, "p2", MAMMO, 1) // BP5000
        assert(handleAction(sG1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(sG1, "p1", { type: "attack", instanceId: g1.instanceId, targetSpiritInstanceId: oppHigh.instanceId }) === null, "最高BP指定")
        assert(effectiveBp(sG1, "p1", g1) === 17000, `BSC26-015 最高BP指定で BP+10000（実際 ${effectiveBp(sG1, "p1", g1)}）`)

        const sG2 = game("godzilla-low", false)
        const g2 = putSpirit(sG2, "p1", GODZILLA, 1)
        const oppLow2 = putSpirit(sG2, "p2", VANILLA, 1)
        putSpirit(sG2, "p2", MAMMO, 1)
        assert(handleAction(sG2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(sG2, "p1", { type: "attack", instanceId: g2.instanceId, targetSpiritInstanceId: oppLow2.instanceId }) === null, "低いBP指定")
        assert(effectiveBp(sG2, "p1", g2) === 7000, `BSC26-015 低いBP指定では BP+ なし（実際 ${effectiveBp(sG2, "p1", g2)}）`)
        void oppLow
    }

    console.log("=== 6a. バースト出口（スピリットバースト）: [ソウルコア]トラッシュ→派生解決後にトウドウ召喚（選択待ちなし・あり） ===")
    {
        const TODO = "BS34-X03" // 異牙忍頭首トウドウ（相手ソウルコアトラッシュで手札から無償召喚）
        const CHAOTIC = "BS14-X02" // 呪の覇王カオティック・セイメイ（スピリットバースト：相手スピリットのコア1個をトラッシュへ）
        const EMPTIED_NEXUS = "BS21-068" // 相手スピリット消滅（コア0）時に1ドロー（アタックステップ・Lv2）
        assert(getCard(TODO).name === "異牙忍頭首トウドウ", "BS34-X03 確認")
        assert(getCard(CHAOTIC).type === "spirit" && getCard(CHAOTIC).effects.some((e) => e.kind === "burst"), "BS14-X02 確認")
        assert(getCard(EMPTIED_NEXUS).type === "nexus", "BS21-068 確認")

        // 選択待ちなし（相手スピリット1体、コア1＝ソウルコア）
        const sNoChoice = game("burst-exit-sp-nochoice", true)
        sNoChoice.phase = "attack"
        const nx1 = createInstance(EMPTIED_NEXUS, sNoChoice.turn, 2)
        sNoChoice.players.p1.field.nexuses.push(nx1)
        const oppSp1 = putSpirit(sNoChoice, "p2", VANILLA, 1)
        sNoChoice.players.p2.soulCore = { zone: "instance", instanceId: oppSp1.instanceId }
        sNoChoice.players.p1.hand = [TODO]
        const deckBefore1 = sNoChoice.players.p1.deck.length
        assert(activateBurstCard(sNoChoice, "p1", CHAOTIC, "set", true), "スピリットバースト発動（選択待ちなし）")
        // 派生（BS21-068 の1ドロー）が先に解決し、その後にトウドウ召喚確認が出る
        assert(sNoChoice.players.p1.deck.length === deckBefore1 - 1, "派生（相手消滅時1ドロー）がトウドウ召喚確認より先に解決")
        assert(sNoChoice.pendingChoice?.kind === "option" && sNoChoice.pendingChoice.pid === "p1", "派生後にトウドウ召喚確認が出る")
        assert(handleAction(sNoChoice, "p1", { type: "resolveChoice", option: sNoChoice.pendingChoice!.options![0]! }) === null, "トウドウ召喚を承諾")
        if (sNoChoice.pendingChoice?.kind === "option") {
            assert(handleAction(sNoChoice, "p1", { type: "resolveChoice", option: sNoChoice.pendingChoice!.options![0]! }) === null, "維持コア選択")
        }
        assert(sNoChoice.pendingChoice === null, "選択待ちが残らない")
        assert(sNoChoice.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "トウドウが召喚された")

        // 選択待ちあり（相手スピリット2体 → 対象選択を挟む）
        const sChoice = game("burst-exit-sp-choice", true)
        sChoice.phase = "attack"
        const nx2 = createInstance(EMPTIED_NEXUS, sChoice.turn, 2)
        sChoice.players.p1.field.nexuses.push(nx2)
        const oppSoul = putSpirit(sChoice, "p2", VANILLA, 1)
        putSpirit(sChoice, "p2", VANILLA, 2)
        sChoice.players.p2.soulCore = { zone: "instance", instanceId: oppSoul.instanceId }
        sChoice.players.p1.hand = [TODO]
        const deckBefore2 = sChoice.players.p1.deck.length
        assert(activateBurstCard(sChoice, "p1", CHAOTIC, "set", true), "スピリットバースト発動（選択待ちあり）")
        assert(sChoice.pendingChoice?.kind === "target" && sChoice.pendingChoice.pid === "p1", "バースト本体で対象選択待ちになる")
        assert(handleAction(sChoice, "p1", { type: "resolveChoice", instanceId: oppSoul.instanceId }) === null, "ソウルコア持ちスピリットを選択")
        // 派生（1ドロー）が先に解決し、その後にトウドウ召喚確認が出る
        assert(sChoice.players.p1.deck.length === deckBefore2 - 1, "選択再開後：派生（1ドロー）がトウドウより先に解決")
        assert(sChoice.pendingChoice?.kind === "option" && sChoice.pendingChoice.pid === "p1", "選択再開後：トウドウ召喚確認が出る")
        assert(handleAction(sChoice, "p1", { type: "resolveChoice", option: sChoice.pendingChoice!.options![0]! }) === null, "トウドウ召喚を承諾")
        if (sChoice.pendingChoice?.kind === "option") {
            assert(handleAction(sChoice, "p1", { type: "resolveChoice", option: sChoice.pendingChoice!.options![0]! }) === null, "維持コア選択")
        }
        assert(sChoice.pendingChoice === null, "選択待ちが残らない")
        assert(sChoice.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "選択再開後もトウドウが召喚された")
    }

    console.log("=== 6b. バースト出口（マジックバースト）: [ソウルコア]トラッシュ→派生解決後にトウドウ召喚（選択待ちなし・あり） ===")
    {
        const TODO = "BS34-X03"
        const MAGIC_TRASH_BURST = "BS28-074" // マジックバースト：相手スピリットのコア2個をトラッシュへ＋thenPay:flash
        const EMPTIED_NEXUS = "BS21-068"
        assert(getCard(MAGIC_TRASH_BURST).type === "magic" && getCard(MAGIC_TRASH_BURST).effects.some((e) => e.kind === "burst"), "BS28-074 確認")

        // 選択待ちなし（相手スピリット1体、コア1＝ソウルコア）
        const sNoChoice = game("burst-exit-mg-nochoice", true)
        sNoChoice.phase = "attack"
        sNoChoice.players.p1.reserve = 1 // thenPay(コスト5)は払えない状態
        const nx1 = createInstance(EMPTIED_NEXUS, sNoChoice.turn, 2)
        sNoChoice.players.p1.field.nexuses.push(nx1)
        const oppSp1 = putSpirit(sNoChoice, "p2", VANILLA, 1)
        sNoChoice.players.p2.soulCore = { zone: "instance", instanceId: oppSp1.instanceId }
        sNoChoice.players.p1.hand = [TODO]
        const deckBefore1 = sNoChoice.players.p1.deck.length
        assert(activateBurstCard(sNoChoice, "p1", MAGIC_TRASH_BURST, "set", true), "マジックバースト発動（選択待ちなし）")
        assert(sNoChoice.players.p1.deck.length === deckBefore1 - 1, "マジックバースト：派生（1ドロー）が先に解決")
        assert(sNoChoice.pendingChoice?.kind === "option" && sNoChoice.pendingChoice.pid === "p1", "マジックバースト：派生後にトウドウ召喚確認が出る")
        assert(handleAction(sNoChoice, "p1", { type: "resolveChoice", option: sNoChoice.pendingChoice!.options![0]! }) === null, "トウドウ召喚を承諾")
        if (sNoChoice.pendingChoice?.kind === "option") {
            assert(handleAction(sNoChoice, "p1", { type: "resolveChoice", option: sNoChoice.pendingChoice!.options![0]! }) === null, "維持コア選択")
        }
        // トウドウ召喚後に BS28-074 の thenPay 確認が出るので断る
        if (sNoChoice.pendingChoice?.kind === "option") {
            assert(handleAction(sNoChoice, "p1", { type: "resolveChoice" }) === null, "thenPay を断る")
        }
        assert(sNoChoice.pendingChoice === null, "選択待ちが残らない")
        assert(sNoChoice.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "マジックバースト：トウドウが召喚された")

        // 選択待ちあり（相手スピリット2体 → コア除去対象選択を挟む）
        const sChoice = game("burst-exit-mg-choice", true)
        sChoice.phase = "attack"
        sChoice.players.p1.reserve = 1
        const nx2 = createInstance(EMPTIED_NEXUS, sChoice.turn, 2)
        sChoice.players.p1.field.nexuses.push(nx2)
        const oppSoul = putSpirit(sChoice, "p2", VANILLA, 1)
        putSpirit(sChoice, "p2", VANILLA, 2)
        sChoice.players.p2.soulCore = { zone: "instance", instanceId: oppSoul.instanceId }
        sChoice.players.p1.hand = [TODO]
        const deckBefore2 = sChoice.players.p1.deck.length
        assert(activateBurstCard(sChoice, "p1", MAGIC_TRASH_BURST, "set", true), "マジックバースト発動（選択待ちあり）")
        assert(sChoice.pendingChoice?.kind === "target" && sChoice.pendingChoice.pid === "p1", "マジックバースト：対象選択待ち（1個目）")
        assert(handleAction(sChoice, "p1", { type: "resolveChoice", instanceId: oppSoul.instanceId }) === null, "1個目をソウルコア持ちから")
        assert(sChoice.players.p1.deck.length === deckBefore2 - 1, "マジックバースト選択再開後：派生（1ドロー）が先に解決")
        assert(sChoice.pendingChoice?.kind === "option" && sChoice.pendingChoice.pid === "p1", "マジックバースト選択再開後：トウドウ召喚確認が出る")
        assert(handleAction(sChoice, "p1", { type: "resolveChoice", option: sChoice.pendingChoice!.options![0]! }) === null, "トウドウ召喚を承諾")
        if (sChoice.pendingChoice?.kind === "option") {
            assert(handleAction(sChoice, "p1", { type: "resolveChoice", option: sChoice.pendingChoice!.options![0]! }) === null, "維持コア選択")
        }
        if (sChoice.pendingChoice?.kind === "option") {
            assert(handleAction(sChoice, "p1", { type: "resolveChoice" }) === null, "thenPay を断る")
        }
        assert(sChoice.pendingChoice === null, "選択待ちが残らない")
        assert(sChoice.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "マジックバースト選択再開後もトウドウが召喚された")
    }

    console.log("=== 6c. バースト出口: 派生（破壊時効果）が thenPay と『自分のバースト発動後』より先に解決される ===")
    {
        const REKKOU = "BS14-092" // 烈光閃刃（マジックバースト：BP3000以下全破壊＋thenPay:main）
        const ON_DESTROY_EXHAUST = "BS14-013" // BP1000・破壊時：相手スピリット1体を疲労させる
        const OWN_BURST_NEXUS = "BS46-CP01" // ネクサス：自分のバースト発動後ボイドから自身へコア+1
        assert(getCard(REKKOU).name === "烈光閃刃", "BS14-092 確認")
        assert(getCard(ON_DESTROY_EXHAUST).effects.some((e) => e.kind === "triggered" && e.trigger === "onDestroy"), "BS14-013 確認")
        assert(getCard(OWN_BURST_NEXUS).effects.some((e) => e.kind === "fieldEvent" && e.event === "ownBurstActivated"), "BS46-CP01 確認")

        const s = game("burst-exit-order-derived-before-thenpay", true)
        const own1 = putSpirit(s, "p1", MAMMO, 1) // BP5000（破壊されない）
        putSpirit(s, "p1", MAMMO, 1) // 2体目（p2の破壊時疲労で選択待ちを発生させる）
        const nx = createInstance(OWN_BURST_NEXUS, s.turn, 0)
        s.players.p1.field.grandwalkers.push(nx)
        s.players.p1.trashCards.push(RED3) // thenPay の回収対象
        putSpirit(s, "p2", ON_DESTROY_EXHAUST, 1) // BP1000（破壊される）

        assert(activateBurstCard(s, "p1", REKKOU, "set", true), "烈光閃刃バースト発動")
        // 1. まず派生（BS14-013 の破壊時効果）が p2 の選択待ちとして出る（thenPay・ownBurstActivated より先）
        assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p2", "1番目：破壊時効果（派生）の選択待ちが thenPay より先に出る")
        assert(nx.cores === 0, "派生解決前なので『自分のバースト発動後』はまだ発火していない")
        assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: own1.instanceId }) === null, "破壊時効果の対象を選択")
        assert(own1.isRested === true, "破壊時効果が解決して対象が疲労した")

        // 2. 次に thenPay（コスト支払い確認）が出る（ownBurstActivated はまだ）
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "2番目：派生解決後に thenPay の確認が出る")
        assert(nx.cores === 0, "thenPay 確認時点でも『自分のバースト発動後』はまだ発火していない")
        assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "thenPay を断る")

        // 3. 最後に『自分のバースト発動後』が発火する
        assert(s.pendingChoice === null, "選択待ちが残らない")
        assert(nx.cores === 1, "3番目：thenPay 後に『自分のバースト発動後』が発火してコア+1")
    }

    console.log("すべてのチェックに合格しました 🎉（part2154）")
} finally {
    for (const c of TEST_CARDS) CARD_DB.delete(c.cardId)
}
