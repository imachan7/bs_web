// smoke パート1386（BS31 u22：BS31-096 千間観音堂 / BS31-X06 覇界明王ニルヴァーナ）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { battleBp } from "../../server/src/logic/stepTriggers"
import type { CardData } from "../../server/src/type"

const KANNONDOU = "BS31-096" // 千間観音堂（ネクサス・コスト4・Lv1:0/Lv2:1）
const NIRVANA = "BS31-X06" // 覇界明王ニルヴァーナ（スピリット・コスト9・闘神・Lv1:1/Lv2:3/Lv3:4/Lv4:10）
const SEIKAI = "BS31-064" // 青海童子（コスト3・闘神・【粉砕】）
const YARISQUID = "BS31-066" // ヤリスキッド（コスト3・異合・バニラ）
const SEKKEN = "BS31-067" // 赤剣明王（コスト4・闘神・Lv2-3アタック時3枚破棄）
const CHISUI = "BS31-068" // 智水明王（コスト4・闘神・デッキ破棄効果なし）
const VANILLA = "BS01-002" // ロクケラトプス（コスト1・非闘神・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KANNONDOU).name === "千間観音堂" && getCard(KANNONDOU).type === "nexus", "BS31-096は千間観音堂（ネクサス）")
    assert(getCard(NIRVANA).name === "覇界明王ニルヴァーナ" && getCard(NIRVANA).type === "spirit", "BS31-X06は覇界明王ニルヴァーナ（スピリット）")
    assert(getCard(SEIKAI).name === "青海童子", "BS31-064は青海童子")
    assert(getCard(YARISQUID).name === "ヤリスキッド" && getCard(YARISQUID).cost === 3, "BS31-066はコスト3のヤリスキッド")
    assert(getCard(SEKKEN).name === "赤剣明王", "BS31-067は赤剣明王")
    assert(getCard(CHISUI).name === "智水明王", "BS31-068は智水明王")
    assert(getCard(VANILLA).cost === 1, "BS01-002はコスト1")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s, { zone: "reserve" })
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

// 合体時アタック時デッキ破棄テスト用の合成ブレイヴ
const TEST_MILL_BRAVE = "ZZ-U22-MILL-BRAVE"
const testMillBraveCard: CardData = {
    cardId: TEST_MILL_BRAVE,
    name: "テスト破棄ブレイヴ",
    type: "brave",
    colors: ["blue"],
    cost: 4,
    reduction: ["blue"],
    family: ["異魔神"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "合体時『このスピリットのアタック時』相手のデッキを上から2枚破棄する。",
    braveKind: "normal", braveCondition: { minCost: 3 },
    effects: [
        {
            id: "ZZ-U22-MILL-BRAVE-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            whileCombined: true,
            optional: false,
            action: { type: "discard", from: "deck", side: "opponent", count: 2 },
        },
    ],
} as CardData

CARD_DB.set(TEST_MILL_BRAVE, testMillBraveCard)
try {
    console.log("=== 1. BS31-096 千間観音堂 e1（お互いのアタックステップ中・闘神BP+2000） ===")
    {
        const s = game("u22-096-e1")
        putNexus(s, "p1", KANNONDOU, 0) // Lv1
        const sekken = putSpirit(s, "p1", SEKKEN, 1) // 闘神・Lv1 BP4000
        const vanilla = putSpirit(s, "p1", VANILLA, 1) // 非闘神・Lv1 BP1000
        const baseSekken = getCard(SEKKEN).levels[0]!.bp
        const baseVanilla = getCard(VANILLA).levels[0]!.bp

        s.phase = "main"
        assert(battleBp(s, "p1", sekken) === baseSekken, "096-e1効かない(メイン): メインステップではBP+2000されない")

        s.phase = "attack"
        s.turnPlayer = "p1"
        assert(battleBp(s, "p1", sekken) === baseSekken + 2000, `096-e1効く(自分アタック): 闘神がBP+2000される（実際: ${battleBp(s, "p1", sekken)}）`)
        assert(battleBp(s, "p1", vanilla) === baseVanilla, "096-e1効かない(非闘神): 非闘神はBP+2000されない")

        s.turnPlayer = "p2"
        assert(battleBp(s, "p1", sekken) === baseSekken + 2000, "096-e1効く(相手アタック): 相手アタックステップでも闘神がBP+2000される")
    }

    console.log("=== 2. BS31-096 千間観音堂 e2（ソウルコア持ちスピリットの『このスピリットのアタック時』破棄で+5枚） ===")
    {
        // 効く1: 通常 onAttack（赤剣明王 Lv2＋ソウルコア） → 3枚＋千間観音堂5枚＝計8枚破棄（ネクサス自身では連鎖しない）
        const s1 = game("u22-096-e2-onatk")
        s1.phase = "attack"
        putNexus(s1, "p1", KANNONDOU, 1) // Lv2
        const sekken = putSpirit(s1, "p1", SEKKEN, 2)
        setSoulCoreOn(s1, "p1", sekken)
        const before = s1.players.p2.deck.length
        handleAction(s1, "p1", { type: "attack", instanceId: sekken.instanceId })
        assert(before - s1.players.p2.deck.length === 8, `096-e2効く(通常onAttack): 3+5=8枚破棄・連鎖なし（実際: ${before - s1.players.p2.deck.length}枚）`)

        // 効く2: 【粉砕】（青海童子 Lv1＋ソウルコア） → 1枚＋千間観音堂5枚＝計6枚破棄
        const s2 = game("u22-096-e2-funsai")
        s2.phase = "attack"
        putNexus(s2, "p1", KANNONDOU, 1) // Lv2
        const seikai = putSpirit(s2, "p1", SEIKAI, 1)
        setSoulCoreOn(s2, "p1", seikai)
        const before2 = s2.players.p2.deck.length
        handleAction(s2, "p1", { type: "attack", instanceId: seikai.instanceId })
        assert(before2 - s2.players.p2.deck.length === 6, `096-e2効く(【粉砕】): 1+5=6枚破棄（実際: ${before2 - s2.players.p2.deck.length}枚）`)

        // 効く3: 合体ブレイヴの【合体時】onAttack破棄（ソウルコア付きホストに合体） → 2枚＋千間観音堂5枚＝計7枚破棄
        const s3 = game("u22-096-e2-brave")
        s3.phase = "attack"
        putNexus(s3, "p1", KANNONDOU, 1) // Lv2
        const host = putSpirit(s3, "p1", CHISUI, 1)
        setSoulCoreOn(s3, "p1", host)
        combineBrave(s3, "p1", host, TEST_MILL_BRAVE)
        const before3 = s3.players.p2.deck.length
        handleAction(s3, "p1", { type: "attack", instanceId: host.instanceId })
        assert(before3 - s3.players.p2.deck.length === 7, `096-e2効く(合体ブレイヴonAttack): 2+5=7枚破棄（実際: ${before3 - s3.players.p2.deck.length}枚）`)

        // 効かない1: ソウルコアなし
        const s4 = game("u22-096-e2-nosoul")
        s4.phase = "attack"
        putNexus(s4, "p1", KANNONDOU, 1) // Lv2
        const sekken4 = putSpirit(s4, "p1", SEKKEN, 2)
        const before4 = s4.players.p2.deck.length
        handleAction(s4, "p1", { type: "attack", instanceId: sekken4.instanceId })
        assert(before4 - s4.players.p2.deck.length === 3, `096-e2効かない(ソウルコアなし): 3枚のみ破棄（実際: ${before4 - s4.players.p2.deck.length}枚）`)

        // 効かない2: 千間観音堂がLv1
        const s5 = game("u22-096-e2-lv1")
        s5.phase = "attack"
        putNexus(s5, "p1", KANNONDOU, 0) // Lv1
        const sekken5 = putSpirit(s5, "p1", SEKKEN, 2)
        setSoulCoreOn(s5, "p1", sekken5)
        const before5 = s5.players.p2.deck.length
        handleAction(s5, "p1", { type: "attack", instanceId: sekken5.instanceId })
        assert(before5 - s5.players.p2.deck.length === 3, `096-e2効かない(Lv1): 3枚のみ破棄（実際: ${before5 - s5.players.p2.deck.length}枚）`)

        // 効かない3: onAttack 以外のデッキ破棄（millSourceOnAttackOnly で弾かれる）
        const s6 = game("u22-096-e2-non-onatk")
        s6.phase = "attack"
        putNexus(s6, "p1", KANNONDOU, 1) // Lv2
        const sekken6 = putSpirit(s6, "p1", SEKKEN, 2)
        setSoulCoreOn(s6, "p1", sekken6)
        const before6 = s6.players.p2.deck.length
        resolveAction(s6, "p1", sekken6, { type: "discard", from: "deck", side: "opponent", count: 2 })
        assert(before6 - s6.players.p2.deck.length === 2, `096-e2効かない(非onAttack): 2枚のみ破棄（実際: ${before6 - s6.players.p2.deck.length}枚）`)
    }

    console.log("=== 3. BS31-X06 覇界明王ニルヴァーナ e1（最高コスト破壊＋そのコスト分デッキ破棄） ===")
    {
        const s = game("u22-x06-e1")
        s.phase = "attack"
        const nirvana = putSpirit(s, "p1", NIRVANA, 1) // Lv1
        const low = putSpirit(s, "p2", VANILLA, 1) // コスト1
        const high = putSpirit(s, "p2", SEKKEN, 1) // コスト4
        const before = s.players.p2.deck.length
        handleAction(s, "p1", { type: "attack", instanceId: nirvana.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === high.instanceId), "X06-e1効く: 最もコストの高い相手スピリット（コスト4）が破壊された")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "X06-e1効く: コストの低い相手スピリット（コスト1）は残る")
        assert(before - s.players.p2.deck.length === 4, `X06-e1効く: 破壊したコスト4ぶん相手デッキ4枚破棄（実際: ${before - s.players.p2.deck.length}枚）`)
    }

    console.log("=== 4. BS31-X06 覇界明王ニルヴァーナ e2（ソウルコアあり・明王の破棄でコスト3が落ちたら発生源回復） ===")
    {
        // 効く1: 他の「明王」スピリット（赤剣明王）のデッキ破棄でコスト3が破棄 → 発生源の赤剣明王のみ回復
        const s1 = game("u22-x06-e2-other-myoo")
        s1.phase = "attack"
        const nirvana1 = putSpirit(s1, "p1", NIRVANA, 3) // Lv2
        setSoulCoreOn(s1, "p1", nirvana1)
        const bystander = putSpirit(s1, "p1", VANILLA, 1)
        bystander.isRested = true
        const sekken1 = putSpirit(s1, "p1", SEKKEN, 2) // Lv2（アタック時3枚破棄）
        s1.players.p2.deck[0] = YARISQUID // コスト3をトップに仕込む
        handleAction(s1, "p1", { type: "attack", instanceId: sekken1.instanceId })
        assert(!sekken1.isRested, "X06-e2効く(他の明王): コスト3破棄で発生源の赤剣明王が回復した")
        assert(bystander.isRested, "X06-e2効く(eventSourceAsTarget): 発生源以外の疲労スピリットは回復しない")

        // 効く2: ニルヴァーナ自身の e1 破棄でコスト3が破棄 → ニルヴァーナ自身が回復
        const s2 = game("u22-x06-e2-self")
        s2.phase = "attack"
        const nirvana2 = putSpirit(s2, "p1", NIRVANA, 3) // Lv2
        setSoulCoreOn(s2, "p1", nirvana2)
        putSpirit(s2, "p2", SEKKEN, 1) // コスト4を破壊して4枚破棄
        s2.players.p2.deck[1] = YARISQUID // 2枚目にコスト3
        handleAction(s2, "p1", { type: "attack", instanceId: nirvana2.instanceId })
        assert(!nirvana2.isRested, "X06-e2効く(自身): ニルヴァーナ自身の破棄効果でコスト3が破棄され自身が回復した")

        // 効く3: 合体ブレイヴの【合体時】破棄（「明王」ホストに合体）でコスト3破棄 → ホストスピリットが回復する
        const s3 = game("u22-x06-e2-brave-host")
        s3.phase = "attack"
        const nirvana3 = putSpirit(s3, "p1", NIRVANA, 3) // Lv2
        setSoulCoreOn(s3, "p1", nirvana3)
        const chisui3 = putSpirit(s3, "p1", CHISUI, 1) // 智水明王（自身は破棄効果なし）
        combineBrave(s3, "p1", chisui3, TEST_MILL_BRAVE)
        s3.players.p2.deck[0] = YARISQUID // コスト3
        handleAction(s3, "p1", { type: "attack", instanceId: chisui3.instanceId })
        assert(!chisui3.isRested, "X06-e2効く(合体ブレイヴ破棄→ホスト回復): 明王ホストに合体したブレイヴの破棄でホストの智水明王が回復した")

        // 効かない1: コスト3が含まれない破棄（すべてコスト1）
        const s4 = game("u22-x06-e2-no-cost3")
        s4.phase = "attack"
        const nirvana4 = putSpirit(s4, "p1", NIRVANA, 3)
        setSoulCoreOn(s4, "p1", nirvana4)
        const sekken4 = putSpirit(s4, "p1", SEKKEN, 2)
        handleAction(s4, "p1", { type: "attack", instanceId: sekken4.instanceId })
        assert(sekken4.isRested, "X06-e2効かない(コスト3なし): コスト3が破棄されなければ回復しない")

        // 効かない2: ニルヴァーナにソウルコアが置かれていない
        const s5 = game("u22-x06-e2-nosoul")
        s5.phase = "attack"
        putSpirit(s5, "p1", NIRVANA, 3) // ソウルコアなし
        const sekken5 = putSpirit(s5, "p1", SEKKEN, 2)
        s5.players.p2.deck[0] = YARISQUID
        handleAction(s5, "p1", { type: "attack", instanceId: sekken5.instanceId })
        assert(sekken5.isRested, "X06-e2効かない(ソウルコアなし): ニルヴァーナにソウルコアがなければ回復しない")

        // 効かない3: カード名に「明王」を含まないスピリット（青海童子）の破棄
        const s6 = game("u22-x06-e2-non-myoo")
        s6.phase = "attack"
        const nirvana6 = putSpirit(s6, "p1", NIRVANA, 3)
        setSoulCoreOn(s6, "p1", nirvana6)
        const seikai6 = putSpirit(s6, "p1", SEIKAI, 1) // 青海童子（【粉砕】1枚破棄・非「明王」）
        s6.players.p2.deck[0] = YARISQUID
        handleAction(s6, "p1", { type: "attack", instanceId: seikai6.instanceId })
        assert(seikai6.isRested, "X06-e2効かない(非明王): 「明王」を持たないスピリットの破棄では回復しない")
    }
} finally {
    CARD_DB.delete(TEST_MILL_BRAVE)
}

summary()
