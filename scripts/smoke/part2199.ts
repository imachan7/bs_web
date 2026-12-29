// smoke パート2199（BS49-gw09：BS49-007 アバタードラゴン・イエロー・BS49-042 クリシュナーガ・アルターリース。W49-1・W49-2・BS49_QA Q7763/Q7764/Q7810）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const C_007 = "BS49-007" // アバタードラゴン・イエロー（赤・コスト4・Lv1(1):4000・古竜/創造）
const C_042 = "BS49-042" // クリシュナーガ・アルターリース（白・コスト4・Lv1(1):3000/Lv2(2):4000・甲竜）
const RED_OPEN = "BS44-005" // ゴッドシーカー・アルファレジオン（赤・召喚時4枚オープン）
const WHITE_OPEN = "BS44-040" // ゴッドシーカー・ネガズボック（白・召喚時4枚オープン）
const GW_DAN = "BS47-CP07" // 激突王ダン（赤・《神託》に古竜あり）
const WHITE_MAGIC = "BS33-079" // 白晶防壁（白マジック）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

// テスト補助用ダミーカード（未実装の創界神・効果検証用）
const D_GW_INDIDA_WHITE = "ZTEST2199-GW-IND-W" // インディーダ・白1色・創界神ネクサス
const D_GW_INDIDA_DUAL = "ZTEST2199-GW-IND-WR" // インディーダ・白/赤2色・創界神ネクサス
const D_GW_OTHER_WHITE = "ZTEST2199-GW-OTH-W" // 非インディーダ・白1色・創界神ネクサス
const D_FOE_BP4000 = "ZTEST2199-FOE-4000"
const D_FOE_BP5000 = "ZTEST2199-FOE-5000"
const D_FOE_BP6000 = "ZTEST2199-FOE-6000"
const D_ULT_BP4000 = "ZTEST2199-ULT-4000"
const D_DESTROY_BURST = "ZTEST2199-BURST-DEST" // 相手による自分のスピリットの消滅/破壊後バースト
const D_WHITE_SRC = "ZTEST2199-WHITE-SRC" // 白の発生源（BS49-007-e1の赤条件を外すためのオープン用）

const dummyOracle = getCard(GW_DAN).oracle!
const dummyCards: CardData[] = [
    {
        cardId: D_GW_INDIDA_WHITE,
        name: "テスト白1色インディーダ創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: dummyOracle,
        coreLimit: null,
        colors: ["white"],
        cost: 2,
        reduction: ["white"],
        family: ["創界神", "インディーダ"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_GW_INDIDA_DUAL,
        name: "テスト2色インディーダ創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: dummyOracle,
        coreLimit: null,
        colors: ["white", "red"],
        cost: 2,
        reduction: ["white"],
        family: ["創界神", "インディーダ"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_GW_OTHER_WHITE,
        name: "テスト白1色オリン創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: dummyOracle,
        coreLimit: null,
        colors: ["white"],
        cost: 2,
        reduction: ["white"],
        family: ["創界神", "オリン"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_FOE_BP4000,
        name: "テスト相手BP4000",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_FOE_BP5000,
        name: "テスト相手BP5000",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_FOE_BP6000,
        name: "テスト相手BP6000",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_ULT_BP4000,
        name: "テスト相手アルティメットBP4000",
        type: "ultimate",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 4000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_DESTROY_BURST,
        name: "テスト破壊消滅後バースト",
        type: "magic",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "【バースト：相手による自分のスピリットの消滅/破壊後】1枚ドローする。",
        effects: [
            {
                id: "z2199-burst-e1",
                kind: "burst",
                event: "ownSpiritDestroyed",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_WHITE_SRC,
        name: "テスト白バニラ",
        type: "spirit",
        colors: ["white"],
        cost: 1,
        reduction: [],
        family: ["甲竜"],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of dummyCards) CARD_DB.set(c.cardId, c)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C_007).name === "アバタードラゴン・イエロー" && getCard(C_007).type === "spirit", "C_007はアバタードラゴン・イエロー")
    assert(getCard(C_042).name === "クリシュナーガ・アルターリース" && getCard(C_042).type === "spirit", "C_042はクリシュナーガ・アルターリース")
    assert(getCard(RED_OPEN).name === "ゴッドシーカー・アルファレジオン" && getCard(RED_OPEN).colors.includes("red"), "RED_OPENは赤のオープン持ち")
    assert(getCard(WHITE_OPEN).name === "ゴッドシーカー・ネガズボック" && getCard(WHITE_OPEN).colors.includes("white"), "WHITE_OPENは白のオープン持ち")
    assert(getCard(GW_DAN).name === "激突王ダン" && getCard(GW_DAN).nexusKind === "grandwalker", "GW_DANは創界神ネクサス")
    assert(getCard(WHITE_MAGIC).name === "白晶防壁" && getCard(WHITE_MAGIC).type === "magic" && getCard(WHITE_MAGIC).colors.includes("white"), "WHITE_MAGICは白マジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS49-007-1 (W49-1前半): 自分の赤の効果でオープン→手元に置ける ===")
{
    // 1a: 自分の赤の効果でオープンされたとき表向きで手元に置かれる
    const s = game("007-1a")
    s.players.p1.hand = [RED_OPEN]
    s.players.p1.deck = [C_007, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `1a: 赤のゴッドシーカー召喚が通る (${err})`)
    assert(s.players.p1.tegamoto.includes(C_007), "1a: 自分の赤の効果でオープンされたBS49-007が手元に置かれた")
    assert(!s.players.p1.deck.includes(C_007), "1a: デッキには戻っていない")
}
{
    // 1b: 対話モードで「置かない」を選ぶと断れる・「手元に置く」を選ぶと手元に置かれる
    const sDecline = game("007-1b-decline", true)
    sDecline.players.p1.hand = [RED_OPEN]
    sDecline.players.p1.deck = [C_007, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    let err = handleAction(sDecline, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `1b-decline: 召喚が通る (${err})`)
    // ゴッドシーカー召喚時の任意確認 → 発動する
    assert(sDecline.pendingChoice !== null, "1b-decline: 召喚時確認が出る")
    err = handleAction(sDecline, "p1", { type: "resolveChoice", option: "発動する" })
    assert(err === null, `1b-decline: 召喚時確認に発動する (${err})`)
    // BS49-007の手元置き確認が出る
    assert(sDecline.pendingChoice !== null && sDecline.pendingChoice.options?.includes("手元に置く") === true && sDecline.pendingChoice.options?.includes("置かない") === true, "1b-decline: 手元に置く/置かないの選択が出る")
    err = handleAction(sDecline, "p1", { type: "resolveChoice", option: "置かない" })
    assert(err === null, `1b-decline: 置かないを選べる (${err})`)
    assert(!sDecline.players.p1.tegamoto.includes(C_007), "1b-decline: 断ったので手元に置かれない")

    const sAccept = game("007-1b-accept", true)
    sAccept.players.p1.hand = [RED_OPEN]
    sAccept.players.p1.deck = [C_007, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    err = handleAction(sAccept, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `1b-accept: 召喚が通る (${err})`)
    err = handleAction(sAccept, "p1", { type: "resolveChoice", option: "発動する" })
    assert(err === null, `1b-accept: 召喚時確認に発動する (${err})`)
    assert(sAccept.pendingChoice?.options?.includes("手元に置く") === true, "1b-accept: 手元に置くの選択が出る")
    err = handleAction(sAccept, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(err === null, `1b-accept: 手元に置くを選べる (${err})`)
    assert(sAccept.players.p1.tegamoto.includes(C_007), "1b-accept: 手元に置かれた")
}
{
    // 1c: 自分の白の効果（赤でない効果）でオープンされたときは手元に置けない
    const s = game("007-1c")
    s.players.p1.hand = [WHITE_OPEN]
    s.players.p1.deck = [C_007, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `1c: 白のゴッドシーカー召喚が通る (${err})`)
    assert(!s.players.p1.tegamoto.includes(C_007), "1c: 赤でない効果でオープンされたので手元に置かれない")
    assert(s.players.p1.deck.includes(C_007), "1c: デッキの下に戻っている")
}
{
    // 1d: 相手の赤の効果で自分のデッキからオープンされたときは手元に置けない
    const s = game("007-1d")
    const oppRed = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.deck = [C_007, VANILLA, VANILLA, VANILLA]
    resolveAction(s, "p2", oppRed, {
        type: "sequence",
        actions: [
            { type: "revealOpen", from: "opponentDeck", count: 2 },
            { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
        ],
    })
    assert(!s.players.p1.tegamoto.includes(C_007), "1d: 相手の赤の効果でオープンされたので手元に置かれない")
}

console.log("=== 2. BS49-007-2 (W49-1後半): 効果で召喚するとき《神託》は発揮されない ===")
{
    // 2a: 手札から通常の召喚では《神託》が発揮する
    const s = game("007-2a")
    const gw = putGw(s, "p1", GW_DAN, 0)
    s.players.p1.hand = [C_007]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `2a: 通常召喚が通る (${err})`)
    assert(gw.cores === 1, `2a: 通常召喚では《神託》が発揮してコア+1 (got ${gw.cores})`)
}
{
    // 2b: 手元から通常の召喚でも《神託》が発揮する
    const s = game("007-2b")
    const gw = putGw(s, "p1", GW_DAN, 0)
    s.players.p1.tegamoto = [C_007]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(err === null, `2b: 手元からの通常召喚が通る (${err})`)
    assert(gw.cores === 1, `2b: 手元からの通常召喚でも《神託》が発揮してコア+1 (got ${gw.cores})`)
}
{
    // 2c: 効果での召喚（手札・手元・トラッシュ・オープン）では《神託》が発揮されない
    const cases: { label: string; setup: (s: GameState) => void; action: Parameters<typeof resolveAction>[3] }[] = [
        {
            label: "手札から効果召喚",
            setup: (s) => { s.players.p1.hand = [C_007] },
            action: { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: { cardType: "spirit" } },
        },
        {
            label: "手元から効果召喚",
            setup: (s) => { s.players.p1.tegamoto = [C_007] },
            action: { type: "moveCards", from: "tegamoto", dest: "summon", count: 1, pay: "free", pick: { cardType: "spirit" } },
        },
        {
            label: "トラッシュから効果召喚",
            setup: (s) => { s.players.p1.trashCards = [C_007] },
            action: { type: "moveCards", from: "trash", dest: "summon", count: 1, pay: "free", pick: { cardType: "spirit" } },
        },
        {
            label: "オープンから効果召喚",
            setup: (s) => { s.players.p1.deck = [C_007, VANILLA, VANILLA] },
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 1 },
                    { type: "moveCards", from: "revealed", dest: "summon", count: 1, pay: "free", pick: { cardType: "spirit" } },
                ],
            },
        },
    ]
    for (const c of cases) {
        const s = game(`007-2c-${c.label}`)
        const gw = putGw(s, "p1", GW_DAN, 0)
        // オープン経由で BS49-007-e1（赤の効果で手元置き）に吸われないよう白のバニラを発生源にする
        const src = putSpirit(s, "p1", D_WHITE_SRC, 1)
        c.setup(s)
        resolveAction(s, "p1", src, c.action)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C_007), `2c(${c.label}): BS49-007が効果で召喚された`)
        assert(gw.cores === 0, `2c(${c.label}): 効果での召喚なので《神託》が発揮されない (got ${gw.cores})`)
    }
}

console.log("=== 3. BS49-007-3 (W49-2): 相手によって離れるとき手元に置く・相手の効果を受けない ===")
{
    // 3a: バトルでの破壊 → 手元に置かれる
    const s = game("007-3a")
    const sp = putSpirit(s, "p1", C_007, 1)
    const blocker = putSpirit(s, "p2", D_FOE_BP5000, 1)
    let err = handleAction(s, "p1", { type: "nextPhase" }) // attack
    assert(err === null, `3a: アタックステップ移行 (${err})`)
    err = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(err === null, `3a: アタック宣言 (${err})`)
    err = handleAction(s, "p2", { type: "pass" })
    assert(err === null, `3a: フラッシュ1 p2パス (${err})`)
    err = handleAction(s, "p1", { type: "pass" })
    assert(err === null, `3a: フラッシュ1 p1パス (${err})`)
    err = declareBlock(s, "p2", blocker.instanceId)
    assert(err === null, `3a: ブロック宣言 (${err})`)
    err = handleAction(s, "p2", { type: "pass" })
    assert(err === null, `3a: フラッシュ2 p2パス (${err})`)
    err = handleAction(s, "p1", { type: "pass" })
    assert(err === null, `3a: フラッシュ2 p1パス (${err})`)
    assert(s.players.p1.tegamoto.includes(C_007), "3a: バトル破壊で手元に置かれた")
    assert(!s.players.p1.trashCards.includes(C_007), "3a: トラッシュには置かれない")
}
{
    // 3b: Q7763「この効果で破壊したスピリットの効果は発揮されない」（suppressOwnEffects:true）＋効果無効状態でも手元に置かれる
    const s = game("007-3b")
    const sp = putSpirit(s, "p1", C_007, 1)
    sp.timedEffectsDisabled = true
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, suppressOwnEffects: true })
    assert(s.players.p1.tegamoto.includes(C_007), "3b: Q7763 suppressOwnEffects＋効果無効でも手元に置かれた")
    assert(!s.players.p1.trashCards.includes(C_007), "3b: トラッシュには置かれない")
}
{
    // 3c: 相手の効果による消滅 → 手元に置かれる
    const s = game("007-3c")
    putSpirit(s, "p1", C_007, 1)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "removeCores", from: ["spirit"], count: 1, to: "reserve" })
    assert(s.players.p1.tegamoto.includes(C_007), "3c: 相手の効果による消滅で手元に置かれた")
    assert(!s.players.p1.trashCards.includes(C_007), "3c: トラッシュには置かれない")
}
{
    // 3d: 相手の効果によるバウンス・デッキ戻し（suppressLeaveEffects:true でも） → 手元に置かれる
    const sHand = game("007-3d-hand")
    putSpirit(sHand, "p1", C_007, 1)
    const opp1 = putSpirit(sHand, "p2", VANILLA, 1)
    resolveAction(sHand, "p2", opp1, { type: "return", to: "hand", count: 1, suppressLeaveEffects: true })
    assert(sHand.players.p1.tegamoto.includes(C_007), "3d-hand: 相手の手札戻し(suppressLeaveEffects)でも手元に置かれた")
    assert(!sHand.players.p1.hand.includes(C_007), "3d-hand: 手札には戻らない")

    const sDeck = game("007-3d-deck")
    putSpirit(sDeck, "p1", C_007, 1)
    const opp2 = putSpirit(sDeck, "p2", VANILLA, 1)
    resolveAction(sDeck, "p2", opp2, { type: "return", to: "deckBottom", count: 1 })
    assert(sDeck.players.p1.tegamoto.includes(C_007), "3d-deck: 相手のデッキ戻しでも手元に置かれた")
    assert(!sDeck.players.p1.deck.includes(C_007), "3d-deck: デッキには戻らない")
}
{
    // 3e: Q7764「相手による自分のスピリットの消滅/破壊後」のバーストは発動できない
    const s = game("007-3e", true)
    putSpirit(s, "p1", C_007, 1)
    placeBurst(s, "p1", D_DESTROY_BURST)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 })
    assert(s.players.p1.tegamoto.includes(C_007), "3e: 相手の効果破壊で手元に置かれた")
    assert(s.players.p1.burst === D_DESTROY_BURST && s.pendingChoice === null, "3e: Q7764 破壊後バーストは発動確認が出ずセットされたまま")
}
{
    // 3f: 自分の効果で離れるときは手元に置かない
    const sDestroy = game("007-3f-destroy")
    const sp1 = putSpirit(sDestroy, "p1", C_007, 1)
    resolveAction(sDestroy, "p1", sp1, { type: "destroy", side: "own", count: 1 })
    assert(!sDestroy.players.p1.tegamoto.includes(C_007) && sDestroy.players.p1.trashCards.includes(C_007), "3f-destroy: 自分の効果破壊では手元に置かずトラッシュへ")

    const sBounce = game("007-3f-bounce")
    const sp2 = putSpirit(sBounce, "p1", C_007, 1)
    resolveAction(sBounce, "p1", sp2, { type: "return", side: "own", to: "hand", count: 1 })
    assert(!sBounce.players.p1.tegamoto.includes(C_007) && sBounce.players.p1.hand.includes(C_007), "3f-bounce: 自分の効果バウンスでは手元に置かず手札へ")
}

console.log("=== 4. BS49-007-4: アタック時 このスピリットのBP以下の相手スピリット/アルティメット1体破壊 ===")
{
    // 4a: BP4000以下のアルティメットを破壊でき、BP5000は残る
    const s = game("007-4a")
    const sp = putSpirit(s, "p1", C_007, 1)
    const ult4000 = putUltimate(s, "p2", D_ULT_BP4000, 1)
    const foe5000 = putSpirit(s, "p2", D_FOE_BP5000, 1)
    let err = handleAction(s, "p1", { type: "nextPhase" })
    assert(err === null, `4a: アタックステップ (${err})`)
    err = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(err === null, `4a: アタック宣言 (${err})`)
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === ult4000.instanceId), "4a: BP4000アルティメットが破壊された")
    assert(s.players.p2.field.spirits.some((u) => u.instanceId === foe5000.instanceId), "4a: BP5000スピリットは残った")
}
{
    // 4b: BPを上げてアタックしたときは上げた後のBPで判定
    const s = game("007-4b")
    const sp = putSpirit(s, "p1", C_007, 1)
    resolveAction(s, "p1", sp, { type: "bpBuffAll", amount: 3000 })
    assert(effectiveBp(s, "p1", sp) === 7000, `4b: BP+3000で7000 (got ${effectiveBp(s, "p1", sp)})`)
    const foe6000 = putSpirit(s, "p2", D_FOE_BP6000, 1)
    let err = handleAction(s, "p1", { type: "nextPhase" })
    assert(err === null, `4b: アタックステップ (${err})`)
    err = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(err === null, `4b: アタック宣言 (${err})`)
    assert(!s.players.p2.field.spirits.some((u) => u.instanceId === foe6000.instanceId), "4b: BP7000以下なのでBP6000相手スピリットを破壊できた")
}

console.log("=== 5. BS49-042: Lv1/Lv2召喚時＋Lv2自分のメインステップ白マジック全回収 ===")
{
    // 5a: Lv1ではインディーダ白1色創界神があっても白マジックを回収せず、1枚配置して残りはデッキの下
    const s = game("042-5a")
    putGw(s, "p1", D_GW_INDIDA_WHITE, 0)
    s.players.p1.hand = [C_042]
    s.players.p1.deck = [D_GW_INDIDA_WHITE, WHITE_MAGIC, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `5a: Lv1召喚が通る (${err})`)
    assert(s.players.p1.field.grandwalkers.length === 2, `5a: インディーダ白1色創界神を1枚配置できた (got ${s.players.p1.field.grandwalkers.length})`)
    assert(!s.players.p1.hand.includes(WHITE_MAGIC), "5a: Lv1なので白マジックは手札に加わらない")
}
{
    // 5b: 2色創界神・非インディーダ白創界神は配置されない／対話モードで配置を断れる
    const sNoMatch = game("042-5b-nomatch")
    sNoMatch.players.p1.hand = [C_042]
    sNoMatch.players.p1.deck = [D_GW_INDIDA_DUAL, D_GW_OTHER_WHITE, VANILLA, VANILLA, VANILLA]
    let err = handleAction(sNoMatch, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `5b-nomatch: 召喚が通る (${err})`)
    assert(sNoMatch.players.p1.field.grandwalkers.length === 0, "5b-nomatch: 2色や非インディーダの創界神は配置されない")

    const sDecline = game("042-5b-decline", true)
    sDecline.players.p1.hand = [C_042]
    sDecline.players.p1.deck = [D_GW_INDIDA_WHITE, VANILLA, VANILLA, VANILLA, VANILLA]
    err = handleAction(sDecline, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `5b-decline: 召喚が通る (${err})`)
    err = handleAction(sDecline, "p1", { type: "resolveChoice", option: "発動する" })
    assert(err === null, `5b-decline: オープンする (${err})`)
    assert(sDecline.pendingChoice !== null, "5b-decline: 配置の選択が出る")
    err = handleAction(sDecline, "p1", { type: "resolveChoice" })
    assert(err === null, `5b-decline: 配置を断れる (${err})`)
    assert(sDecline.players.p1.field.grandwalkers.length === 0, "5b-decline: 配置を断ったので創界神は増えない")
}
{
    // 5c: Lv2＋自分のメインステップ＋インディーダ白1色創界神が先にある → 白マジック全部回収＋創界神1枚配置
    const s = game("042-5c")
    putGw(s, "p1", D_GW_INDIDA_WHITE, 0)
    s.players.p1.hand = [C_042]
    s.players.p1.deck = [D_GW_INDIDA_WHITE, WHITE_MAGIC, WHITE_MAGIC, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(err === null, `5c: Lv2召喚が通る (${err})`)
    assert(s.players.p1.hand.filter((id) => id === WHITE_MAGIC).length === 2, `5c: 白マジック2枚すべてが手札に加わった (got ${s.players.p1.hand.filter((id) => id === WHITE_MAGIC).length})`)
    assert(s.players.p1.field.grandwalkers.length === 2, `5c: インディーダ白1色創界神も1枚配置できた (got ${s.players.p1.field.grandwalkers.length})`)
}
{
    // 5d: Q7810 配置する前にはインディーダ白1色創界神が無い → 配置しても白マジックは回収しない
    const s = game("042-5d")
    s.players.p1.hand = [C_042]
    s.players.p1.deck = [D_GW_INDIDA_WHITE, WHITE_MAGIC, WHITE_MAGIC, WHITE_MAGIC, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(err === null, `5d: Lv2召喚が通る (${err})`)
    assert(s.players.p1.field.grandwalkers.length === 1, "5d: オープンした創界神は配置された")
    assert(s.players.p1.hand.filter((id) => id === WHITE_MAGIC).length === 0, "5d: Q7810 配置前は条件未達なので白マジックは手札に加わらない")
}
{
    // 5e: 相手のターンにLv2で効果召喚したときは白マジックを回収しない
    const s = game("042-5e", true)
    putGw(s, "p1", D_GW_INDIDA_WHITE, 0)
    const src = putSpirit(s, "p1", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.hand = [C_042]
    s.players.p1.deck = [D_GW_INDIDA_WHITE, WHITE_MAGIC, WHITE_MAGIC, VANILLA, VANILLA]
    resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: { name: "クリシュナーガ・アルターリース" } })
    // 対話モードで Lv2（2コア）を選んで召喚→召喚時発動→配置を選ぶ
    for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.orderPick) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", order: [...pc.orderPick.keys] }) === null, "5e: デッキ下順")
        } else if (pc.kind === "option" && pc.options?.some((o) => o.includes("コア2個"))) {
            const opt = pc.options.find((o) => o.includes("コア2個"))!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, "5e: コア2個（Lv2）で召喚")
        } else if (pc.kind === "option" && pc.options?.includes("発動する")) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: "発動する" }) === null, "5e: 召喚時を発動")
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "5e: 創界神を配置")
        } else {
            break
        }
    }
    const c042Inst = s.players.p1.field.spirits.find((sp) => sp.cardId === C_042)
    assert(c042Inst !== undefined && c042Inst.cores === 2, `5e: Lv2(2コア)で召喚されている (got ${c042Inst?.cores})`)
    assert(s.players.p1.hand.filter((id) => id === WHITE_MAGIC).length === 0, "5e: 相手のターンなので白マジックは手札に加わらない")
    assert(s.players.p1.field.grandwalkers.length === 2, "5e: 相手ターンでも創界神の配置自体はできる")
}

// ダミーカードを片付ける
for (const c of dummyCards) CARD_DB.delete(c.cardId)

console.log("すべてのチェックに合格しました 🎉（part2199）")
