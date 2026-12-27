// smoke パート2116（BS51 u01：既存部品のみの11枚。028 はトラッシュ煌臨のライフ条件部品不足で除外）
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
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { countSymbols, instColors } from "../../shared/rules"

const C005 = "BS51-005" // 呪術武者シキョウ（赤・コスト4・天渡/家臣/武竜）
const C007 = "BS51-007" // ギョウフウドラゴン（赤・コスト4・家臣/武竜）
const C011 = "BS51-011" // 火武輝龍ケイジ・ドラゴン（赤・コスト6・天渡/主君/武竜）
const C012 = "BS51-012" // 51代目戦国龍ソウルドラゴン（赤・コスト6・天渡/主君/武竜）
const C014 = "BS51-014" // 爆心龍マ・オン -人態-（赤・コスト8・天渡/古竜）
const RV010 = "BS51-RV010" // ヴィクトリーファイア（赤・マジック・コスト4）
const C017 = "BS51-017" // 式鬼槍武者（紫・コスト3・魔影）
const C029 = "BS51-029" // 冥府骸導師オー・ブリオン（紫・コスト7・天渡/無魔）
const CP02 = "BS51-CP02" // 紫電の霊剣ライトニング・シオン（紫・ブレイヴ・コスト6・剣刃/天渡）
const RV002 = "BS51-RV002" // 冥府三巨頭ザンデ・ミリオン（紫・コスト8・天渡/無魔）
const RV003 = "BS51-RV003" // 冥府三巨頭バロック・ボルドー（紫・コスト8・天渡/魔神/無魔）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const WHITE_SP = "BS01-076" // レイ・ブレット（白・コスト2・白シンボル）
const YELLOW_SP = "BSC30-013" // 戦国姫 凪沙（黄・コスト3・黄シンボル）
const NEXUS1 = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const NEXUS2 = "BS01-101" // 古龍の縄張り（赤・ネクサス）
const ULT1 = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・BP6000）
const FENRIG = "BS43-X04" // 闇輝石六将 機械獣神フェンリグ（バースト：相手手札増加後）

// BS51 の他単位に属する「爆心龍マ・オン -龍態-」の仮カード（テスト終了時に削除）
const DUMMY_MAON = "ZTEST2116-MAON"
CARD_DB.set(DUMMY_MAON, {
    cardId: DUMMY_MAON,
    name: "爆心龍マ・オン -龍態-",
    type: "spirit",
    colors: ["red"],
    cost: 5,
    reduction: ["red"],
    family: ["天渡", "古竜"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
} as CardData)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C005).name === "呪術武者シキョウ" && getCard(C005).cost === 4, "C005確認")
    assert(getCard(C007).name === "ギョウフウドラゴン" && getCard(C007).cost === 4, "C007確認")
    assert(getCard(C011).name === "火武輝龍ケイジ・ドラゴン" && getCard(C011).cost === 6, "C011確認")
    assert(getCard(C012).name === "51代目戦国龍ソウルドラゴン" && getCard(C012).cost === 6, "C012確認")
    assert(getCard(C014).name === "爆心龍マ・オン -人態-" && getCard(C014).cost === 8, "C014確認")
    assert(getCard(RV010).name === "ヴィクトリーファイア" && getCard(RV010).type === "magic", "RV010確認")
    assert(getCard(C017).name === "式鬼槍武者" && getCard(C017).cost === 3, "C017確認")
    assert(getCard(C029).name === "冥府骸導師オー・ブリオン" && getCard(C029).cost === 7, "C029確認")
    assert(getCard(CP02).name === "紫電の霊剣ライトニング・シオン" && getCard(CP02).type === "brave", "CP02確認")
    assert(getCard(RV002).name === "冥府三巨頭ザンデ・ミリオン" && getCard(RV002).cost === 8, "RV002確認")
    assert(getCard(RV003).name === "冥府三巨頭バロック・ボルドー" && getCard(RV003).cost === 8, "RV003確認")
    assert(getCard(WHITE_SP).symbol.includes("white"), "WHITE_SPは白シンボル")
    assert(getCard(YELLOW_SP).symbol.includes("yellow"), "YELLOW_SPは黄シンボル")
    assert(getCard(ULT1).type === "ultimate", "ULT1はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

function passFlash(s: GameState): void {
    while (s.isFlashTiming) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) break
    }
}

function pickOption(s: GameState, pid: PlayerId, index = 0): void {
    const opts = s.pendingChoice?.options
    if (!opts || opts[index] === undefined) throw new Error(`選択肢[${index}]がありません: ${JSON.stringify(s.pendingChoice)}`)
    handleAction(s, pid, { type: "resolveChoice", option: opts[index] })
}

function pickAllTargets(s: GameState): void {
    while (s.pendingChoice && s.pendingChoice.kind === "target") {
        const pid = s.pendingChoice.pid
        const cand = s.pendingChoice.candidates[0]
        if (!cand) break
        handleAction(s, pid, { type: "resolveChoice", instanceId: cand })
    }
}

try {
    console.log("=== 1. BS51-005 呪術武者シキョウ（e1召喚時・e2アタック時＋ソウルコア＋白連鎖・Q8029/Q8030） ===")
    {
        // 1a: 召喚時ネクサス破壊 + アタック時2ドロー＋白連鎖で相手バースト破棄
        const s = game("c005-a")
        putNexus(s, "p2", NEXUS1)
        putSpirit(s, "p1", WHITE_SP, 1)
        placeBurst(s, "p2", VANILLA)
        s.players.p1.hand = [C005]
        s.phase = "main"
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
        assert(s.players.p2.field.nexuses.length === 0, "005-e1: 召喚時に相手ネクサス1つを破壊")
        const sp = s.players.p1.field.spirits.find((u) => u.cardId === C005)!
        putSoulOn(s, "p1", sp)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p1.hand.length === 2, "005-e2: 1ドロー＋ソウルコアトラッシュで計2枚ドロー")
        assert(s.players.p1.soulCore?.zone === "trash", "005-e2: ソウルコアがトラッシュに置かれる")
        assert(s.players.p2.burst === null, "005-e2(連鎖): 白シンボルありで相手バーストを破棄")
    }
    {
        // 1b: 白シンボル無しでは連鎖しない
        const s = game("c005-b")
        const sp = putSpirit(s, "p1", C005, 2)
        putSoulOn(s, "p1", sp)
        placeBurst(s, "p2", VANILLA)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p1.hand.length === 2, "005-e2: 白シンボル無しでも2ドロー")
        assert(s.players.p2.burst !== null, "005-e2(連鎖): 白シンボル無しで相手バーストは残る")
    }
    {
        // 1c: Q8030 デッキ残り1枚でアタック → 1ドロー後デッキ0枚のためソウルコアを置けない
        const s = game("c005-c")
        s.players.p1.deck = [VANILLA]
        const sp = putSpirit(s, "p1", C005, 2)
        putSoulOn(s, "p1", sp)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p1.hand.length === 1, "005-e2(Q8030): 1枚だけドロー")
        assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === sp.instanceId, "005-e2(Q8030): デッキ0枚ではソウルコアを置けない")
    }
    {
        // 1d: Q8028/Q8029 1つの効果で2枚増えた扱いになり、相手のフェンリグのバーストが2枚以上増加を満たす
        const s = game("c005-d", true)
        const sp = putSpirit(s, "p1", C005, 2)
        putSoulOn(s, "p1", sp)
        placeBurst(s, "p2", FENRIG)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.pendingChoice !== null, "005-e2(Q8029): 支払い確認が出る")
        pickOption(s, "p1", 0)
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "005-e2(Q8029): 1効果で2枚増加によりフェンリグが誘発")
    }

    console.log("=== 2. BS51-007 ギョウフウドラゴン（e1アタック時＋白連鎖のターン1回回復） ===")
    {
        // 2a: 白シンボルありで1回目は回復、2回目はドロー＆破壊は出るが回復しない
        const s = game("c007-a")
        const sp = putSpirit(s, "p1", C007, 1)
        putSpirit(s, "p1", WHITE_SP, 1)
        putSpirit(s, "p2", VANILLA, 1)
        putSpirit(s, "p2", VANILLA, 1)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p1.hand.length === 1, "007-e1(1回目): 1ドロー")
        assert(s.players.p2.field.spirits.length === 1, "007-e1(1回目): BP5000以下を1体破壊")
        assert(sp.isRested === false, "007-e1(1回目): 白連鎖で回復")
        passFlash(s)
        takeLifeAndResolve(s, "p2")
        // 2回目アタック
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p1.hand.length === 2, "007-e1(2回目): ドローは毎回出る")
        assert(s.players.p2.field.spirits.length === 0, "007-e1(2回目): 破壊も毎回出る")
        assert(sp.isRested === true, "007-e1(2回目): 回復はターンに1回のみ")
    }
    {
        // 2b: 白シンボル無しでは1回目でも回復しない
        const s = game("c007-b")
        const sp = putSpirit(s, "p1", C007, 1)
        putSpirit(s, "p2", VANILLA, 1)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p1.hand.length === 1, "007-e1(白なし): 1ドロー")
        assert(s.players.p2.field.spirits.length === 0, "007-e1(白なし): 1体破壊")
        assert(sp.isRested === true, "007-e1(白なし): 白シンボル無しで回復しない")
    }

    console.log("=== 3. BS51-011 火武輝龍ケイジ・ドラゴン（e1煌臨・e2a召喚時・e2b煌臨時・e3Lv2常時BP+） ===")
    {
        // 3a: 通常召喚（e2a）：ネクサス2つ破壊、煌臨していないので煌臨元召喚なし。Lv1ではBP+なし、Lv2で相手手札×5000
        const s = game("c011-a")
        putNexus(s, "p2", NEXUS1)
        putNexus(s, "p2", NEXUS2)
        s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
        s.players.p1.hand = [C011]
        s.phase = "main"
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p2.field.nexuses.length === 0, "011-e2a: 召喚時に相手ネクサス2つを破壊")
        const sp = s.players.p1.field.spirits.find((u) => u.cardId === C011)!
        assert(effectiveBp(s, "p1", sp) === 5000, "011-e3(Lv1): Lv1ではBP+なし")
        sp.cores = 3
        refreshLevelAsOverrides(s)
        assert(effectiveBp(s, "p1", sp) === 10000 + 3 * 5000, "011-e3(Lv2): 相手手札3枚でBP+15000")
    }
    {
        // 3b: 煌臨（e1＋e2b）：武竜コスト4（C005）に煌臨→ネクサス2つ破壊＋煌臨元を1コスト支払って召喚
        const s = game("c011-b")
        const base = putSpirit(s, "p1", C005, 3)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        putNexus(s, "p2", NEXUS1)
        putNexus(s, "p2", NEXUS2)
        s.players.p1.hand = [C011]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
        assert(s.players.p2.field.nexuses.length === 0, "011-e2b: 煌臨時に相手ネクサス2つを破壊")
        assert(s.players.p1.field.spirits.some((u) => u.cardId === C011), "011-e1: 煌臨成功")
        assert(s.players.p1.field.spirits.some((u) => u.cardId === C005), "011-e2b: 煌臨元カード(C005)を1コスト支払って召喚")
    }

    console.log("=== 4. BS51-012 51代目戦国龍ソウルドラゴン（e1Sバースト・e2召喚時・e3アタック時＋Q8043） ===")
    {
        // 4a: 相手によるバトル破壊でSバースト発動→召喚時トラッシュ回収（同名は除外）
        const s = game("c012-a")
        const weak = putSpirit(s, "p1", VANILLA, 1)
        const strong = putSpirit(s, "p2", C014, 1) // BP10000
        placeBurst(s, "p1", C012)
        s.players.p1.trashCards = [C012, C005]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: weak.instanceId })
        passFlash(s)
        declareBlock(s, "p2", strong.instanceId)
        passFlash(s)
        assert(s.players.p1.field.spirits.some((u) => u.cardId === C012), "012-e1: バトル破壊後にSバーストで召喚")
        assert(s.players.p1.hand.includes(C005), "012-e2: 召喚時にトラッシュの武竜(C005)を手札に戻す")
        assert(s.players.p1.trashCards.includes(C012), "012-e2: 同名カードは対象外でトラッシュに残る")
    }
    {
        // 4b: アタック時（Lv2以上・Q8043）：1体でも破壊すれば相手ライフ1個をトラッシュへ
        const s = game("c012-b")
        const sp = putSpirit(s, "p1", C012, 3) // Lv2 BP10000
        putUltimate(s, "p2", ULT1, 1) // BP6000（アルティメット1体のみ）
        const lifeBefore = s.players.p2.life
        const trashBefore = s.players.p2.trashCores
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p2.field.ultimates.length === 0, "012-e3: BP以下の相手アルティメットを破壊")
        assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.trashCores === trashBefore + 1, "012-e3(Q8043): 1体破壊でも相手ライフ1個をトラッシュへ")
    }
    {
        // 4c: 破壊対象0体なら相手ライフを減らさない、またLv1では発揮しない
        const s = game("c012-c")
        const sp = putSpirit(s, "p1", C012, 3) // Lv2 BP10000
        putSpirit(s, "p2", C014, 3) // Lv2 BP16000（破壊不可）
        const lifeBefore = s.players.p2.life
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p2.life === lifeBefore, "012-e3: 破壊できなければライフを減らさない")

        const s2 = game("c012-c2")
        const spLv1 = putSpirit(s2, "p1", C012, 1) // Lv1
        putSpirit(s2, "p2", VANILLA, 1)
        s2.phase = "attack"
        handleAction(s2, "p1", { type: "attack", instanceId: spLv1.instanceId })
        assert(s2.players.p2.field.spirits.length === 1, "012-e3(Lv1): Lv1では発揮しない")
    }

    console.log("=== 5. BS51-014 爆心龍マ・オン -人態-（e1煌臨・e2煌臨時・e3a/e3b煌臨中ゲーム中1回） ===")
    {
        // 5a: 相手のアタックステップに煌臨→古竜全回復＋このターン相手効果耐性＋ブロック時(e3b)発揮→2回目はゲーム中1回で不発
        const s = game("c014-a")
        s.turnPlayer = "p2"
        const maon = putSpirit(s, "p1", DUMMY_MAON, 3)
        maon.isRested = true
        const oppAtk = putSpirit(s, "p2", C014, 1) // BP10000
        putUltimate(s, "p2", ULT1, 1) // BP6000
        s.players.p1.hand = [C014]
        s.phase = "attack"
        handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        // 防御側(p1)のフラッシュで煌臨
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: maon.instanceId })
        assert(maon.cardId === C014, "014-e1: 「爆心龍マ・オン -龍態-」に煌臨")
        assert((maon.isRested as boolean) === false, "014-e2: 煌臨時に古竜の自分スピリットが回復")
        assert(
            s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === maon.instanceId && t.content.some((c) => c.type === "immune")),
            "014-e2: 相手アタックステップなら相手の効果を受けない",
        )
        resolveAction(s, "p2", null, { type: "destroy", count: 1 })
        assert(s.players.p1.field.spirits.some((u) => u.instanceId === maon.instanceId), "014-e2: 相手の破壊効果を受けない")
        passFlash(s)
        declareBlock(s, "p1", maon.instanceId)
        assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "014-e3b: 煌臨中Lv2ブロック時にBP30000以下全破壊")

        // 同ゲーム中に別ターンでアタックしてもゲーム中1回済みで不発
        s.turnPlayer = "p1"
        s.battle = null
        maon.isRested = false
        putSpirit(s, "p2", VANILLA, 1)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: maon.instanceId })
        assert(s.players.p2.field.spirits.length === 1, "014-e3a: ゲーム中1回制限のため2回目は発動しない")
    }
    {
        // 5b: 自分のアタックステップに煌臨→耐性は付かない。その後アタック時(e3a)で全破壊
        const s = game("c014-b")
        const maon = putSpirit(s, "p1", DUMMY_MAON, 3)
        maon.isRested = true
        const atk1 = putSpirit(s, "p1", VANILLA, 1)
        putSpirit(s, "p2", VANILLA, 1)
        putUltimate(s, "p2", ULT1, 1)
        s.players.p1.hand = [C014]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: atk1.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: maon.instanceId })
        assert((maon.isRested as boolean) === false, "014-e2(自ターン): 古竜は回復する")
        assert(
            !s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === maon.instanceId && t.content.some((c) => c.type === "immune")),
            "014-e2(自ターン): 自分のアタックステップでは耐性が付かない",
        )
        passFlash(s)
        takeLifeAndResolve(s, "p2")
        // 煌臨した maon でアタック → e3a 発揮
        handleAction(s, "p1", { type: "attack", instanceId: maon.instanceId })
        assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "014-e3a: 煌臨中Lv2アタック時にBP30000以下全破壊")
    }
    {
        // 5c: 煌臨していない通常召喚の C014(Lv2) はアタック時(e3a)が出ない
        const s = game("c014-c")
        const sp = putSpirit(s, "p1", C014, 3)
        putSpirit(s, "p2", VANILLA, 1)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p2.field.spirits.length === 1, "014-e3a(非煌臨): 煌臨していなければ発動しない")
    }

    console.log("=== 6. BS51-RV010 ヴィクトリーファイア（e1ゼロカウンター・e2フラッシュ2モード） ===")
    {
        // 6a: ゼロカウンター（相手がバースト以外で無償召喚→相手スピリット1体をデッキ下＋1コスト支払いで手札へ）
        const s = game("rv010-a", true)
        s.players.p1.hand = [RV010]
        s.players.p2.hand = [VANILLA]
        const oppDeckBefore = s.players.p2.deck.length
        s.turnPlayer = "p2"
        s.phase = "main"
        resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        // 召喚対象・コア数選択があれば答える
        while (s.pendingChoice && s.pendingChoice.pid === "p2") {
            if (s.pendingChoice.kind === "card") {
                const idx = s.pendingChoice.cardIndices?.[0]
                if (idx === undefined) break
                handleAction(s, "p2", { type: "resolveChoice", cardIndex: idx })
            } else if (s.pendingChoice.kind === "option") {
                pickOption(s, "p2", 0)
            } else {
                break
            }
        }
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "RV010-e1: 無償召喚に対しゼロカウンター確認が出る")
        pickOption(s, "p1", 0)
        pickAllTargets(s)
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "RV010-e1: 1コスト支払いで手札に戻す確認が出る")
        pickOption(s, "p1", 0)
        // コア支払い元選択があれば答える
        while (s.pendingChoice && s.pendingChoice.pid === "p1") {
            if (s.pendingChoice.kind === "option") {
                pickOption(s, "p1", 0)
            } else if (s.pendingChoice.kind === "target") {
                pickAllTargets(s)
            } else {
                break
            }
        }
        assert(s.players.p2.field.spirits.length === 0 && s.players.p2.deck.length === oppDeckBefore + 1, "RV010-e1: 相手スピリットをデッキの下に戻す")
        assert(s.players.p1.hand.includes(RV010), "RV010-e1: 1コスト支払いでヴィクトリーファイアが手札に戻る")
    }
    {
        // 6b: フラッシュ（モード0：スピリット2体破壊、モード1：スピリット1体＋ネクサス1つ破壊）
        const s1 = game("rv010-b1", true)
        putSpirit(s1, "p2", VANILLA, 1)
        putSpirit(s1, "p2", VANILLA, 1)
        s1.players.p1.hand = [RV010]
        s1.phase = "main"
        handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(s1.pendingChoice !== null && s1.pendingChoice.kind === "option", "RV010-e2: モード選択が出る")
        pickOption(s1, "p1", 0)
        pickAllTargets(s1)
        assert(s1.players.p2.field.spirits.length === 0, "RV010-e2(モード0): BP5000以下2体を破壊")

        const s2 = game("rv010-b2", true)
        putSpirit(s2, "p2", VANILLA, 1)
        putNexus(s2, "p2", NEXUS1)
        s2.players.p1.hand = [RV010]
        s2.phase = "main"
        handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        pickOption(s2, "p1", 1)
        pickAllTargets(s2)
        assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.field.nexuses.length === 0, "RV010-e2(モード1): スピリット1体とネクサス1つを破壊")
    }

    console.log("=== 7. BS51-017 式鬼槍武者（e1疲労指定アタック・e2黄連鎖ブロック不可） ===")
    {
        // 7a: 疲労スピリットを指定アタック可、回復スピリットは不可。黄シンボルありで相手スピリット1体ブロック不可
        const s = game("c017-a")
        const sp = putSpirit(s, "p1", C017, 1)
        putSpirit(s, "p1", YELLOW_SP, 1)
        const oppFresh = putSpirit(s, "p2", VANILLA, 1)
        const oppRested = putSpirit(s, "p2", VANILLA, 1)
        oppRested.isRested = true
        s.phase = "attack"
        const badDirect = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId, targetSpiritInstanceId: oppFresh.instanceId })
        assert(badDirect !== null, "017-e1: 回復状態の相手スピリットは指定アタック不可")
        const okDirect = handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId, targetSpiritInstanceId: oppRested.instanceId })
        assert(okDirect === null && s.battle?.directed === true && s.battle?.blockerInstanceId === oppRested.instanceId, "017-e1: 疲労状態の相手スピリットを指定アタック可")
        const timedHasCantBlock = s.timedEffects.some((t) => t.content.some((c) => c.type === "cantBlock"))
        assert(timedHasCantBlock, "017-e2: 黄シンボルありでブロック不可を付与")
    }
    {
        // 7b: 黄シンボル無しではブロック不可が付かない
        const s = game("c017-b")
        const sp = putSpirit(s, "p1", C017, 1)
        putSpirit(s, "p2", VANILLA, 1)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(!s.timedEffects.some((t) => t.content.some((c) => c.type === "cantBlock")), "017-e2(黄なし): 黄シンボル無しでは連鎖しない")
    }

    console.log("=== 8. BS51-029 冥府骸導師オー・ブリオン（e1煌臨・e2a召喚時・e2b煌臨時） ===")
    {
        // 8a: 召喚時（e2a）：手札＋トラッシュから「冥府」コスト8以上を2体召喚→2枚ドロー
        const s = game("c029-a")
        s.players.p1.hand = [C029, RV002]
        s.players.p1.trashCards = [RV003]
        s.phase = "main"
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.field.spirits.some((u) => u.cardId === RV002), "029-e2a: 手札から冥府コスト8以上を召喚")
        assert(s.players.p1.field.spirits.some((u) => u.cardId === RV003), "029-e2a: トラッシュから冥府コスト8以上を召喚")
        assert(s.players.p1.hand.length === 2, "029-e2a: 召喚した2体ぶん2枚ドロー")
    }
    {
        // 8b: 召喚対象0体ならドローしない
        const s = game("c029-b")
        s.players.p1.hand = [C029]
        s.players.p1.trashCards = [C005]
        s.phase = "main"
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.hand.length === 0, "029-e2a(0体): 召喚0体ならドローしない")
    }
    {
        // 8c: 煌臨（e1＋e2b）：無魔コスト5以上（RV002）に煌臨→トラッシュからRV003を召喚→1枚ドロー
        const s = game("c029-c")
        const base = putSpirit(s, "p1", RV002, 1)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        s.players.p1.hand = [C029]
        s.players.p1.trashCards = [RV003]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
        assert(base.cardId === C029, "029-e1: 無魔コスト5以上に煌臨")
        assert(s.players.p1.field.spirits.some((u) => u.cardId === RV003), "029-e2b: 煌臨時にトラッシュから冥府コスト8以上を召喚")
        assert(s.players.p1.hand.length === 1, "029-e2b: 召喚した1体ぶん1枚ドロー")
    }

    console.log("=== 9. BS51-CP02 紫電の霊剣ライトニング・シオン（e1アクセル・e2a無色化・e2b合体アタック時） ===")
    {
        // 9a: フラッシュ【アクセル】：相手フィールドのコア2個をリザーブ＋1ドロー＋手元へ
        const s = game("cp02-a")
        const oppSp = putSpirit(s, "p2", VANILLA, 3)
        const oppResBefore = s.players.p2.reserve
        s.players.p1.hand = [CP02]
        s.phase = "main"
        handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP02-e1" })
        assert(oppSp.cores === 1 && s.players.p2.reserve === oppResBefore + 2, "CP02-e1: 相手フィールドのコア2個を相手リザーブへ")
        assert(s.players.p1.hand.length === 1, "CP02-e1: 1枚ドロー")
        assert(s.players.p1.tegamoto.includes(CP02), "CP02-e1: 効果発揮後に手元へ置かれる")
    }
    {
        // 9b: 合体中アタック時（e2a無色化＋e2bコア1個リザーブ）
        const s = game("cp02-b")
        const host = putSpirit(s, "p1", C029, 2) // 紫・コスト7
        const brave = createInstance(CP02, s.turn, 0)
        attachBrave(s, "p1", host, brave)
        const oppSp = putSpirit(s, "p2", VANILLA, 3)
        assert(instColors(host).includes("purple"), "CP02-e2a(アタック前): 紫を持つ")
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
        assert(instColors(host).length === 0, "CP02-e2a(アタック中): 色が無色になる")
        assert(countSymbols(s.players.p1, ["purple"]) === 0, "CP02-e2a(アタック中): シンボルも無色（紫0）になる")
        assert(oppSp.cores === 2, "CP02-e2b: 合体アタック時に相手フィールドのコア1個をリザーブへ")
        passFlash(s)
        takeLifeAndResolve(s, "p2")
        assert(instColors(host).includes("purple"), "CP02-e2a(バトル後): アタック終了後は色が戻る")
    }
    {
        // 9c: スピリット状態（非合体）では e2b は発揮しない
        const s = game("cp02-c")
        const brSp = putSpirit(s, "p1", CP02, 1)
        const oppSp = putSpirit(s, "p2", VANILLA, 3)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: brSp.instanceId })
        assert(oppSp.cores === 3, "CP02-e2b(非合体): 合体していなければ発揮しない")
    }

    console.log("=== 10. BS51-RV002 冥府三巨頭ザンデ・ミリオン（e1ブロックコスト・e2相手破壊時召喚） ===")
    {
        // 10a: 相手スピリット1体のみではブロック不可、2体いれば1体破壊でブロック可
        const s1 = game("rv002-a1")
        const zande = putSpirit(s1, "p1", RV002, 1)
        const soleBlocker = putSpirit(s1, "p2", VANILLA, 1)
        s1.phase = "attack"
        handleAction(s1, "p1", { type: "attack", instanceId: zande.instanceId })
        passFlash(s1)
        assert(handleAction(s1, "p2", { type: "block", instanceId: soleBlocker.instanceId }) !== null, "RV002-e1: 他に破壊できるスピリットがいなければブロック不可")

        const s2 = game("rv002-a2")
        const zande2 = putSpirit(s2, "p1", RV002, 1)
        const blocker = putSpirit(s2, "p2", VANILLA, 1)
        putSpirit(s2, "p2", VANILLA, 1)
        s2.phase = "attack"
        handleAction(s2, "p1", { type: "attack", instanceId: zande2.instanceId })
        passFlash(s2)
        assert(handleAction(s2, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "RV002-e1: 他に破壊できるスピリットがいればブロック可")
        assert(s2.players.p2.field.spirits.length === 1, "RV002-e1: ブロック時に別の相手スピリット1体が破壊される")
    }
    {
        // 10b: Lv2以上・自分のアタックステップで相手によって破壊→よりコストの低いスピリットを1コストで召喚（同コストは不可）
        const s = game("rv002-b")
        const zande = putSpirit(s, "p1", RV002, 3) // Lv2・コスト8・無魔
        const allyMuma = putSpirit(s, "p1", C029, 1) // コスト7・無魔
        const oppBig = putSpirit(s, "p2", C014, 3) // BP16000
        s.players.p1.trashCards = [C029, RV003, C005] // コスト7(同コスト不可)・コスト8(高くて不可)・コスト4(可)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: allyMuma.instanceId })
        passFlash(s)
        putSpirit(s, "p2", VANILLA, 1)
        declareBlock(s, "p2", oppBig.instanceId)
        passFlash(s)
        assert(s.players.p1.field.spirits.some((u) => u.cardId === C005), "RV002-e2: バトル破壊時にコスト7未満のC005を1コストで召喚")
        assert(!s.players.p1.field.spirits.some((u) => u.cardId === RV003), "RV002-e2: コスト8のRV003は召喚できない")
        assert(zande.cores === 3, "RV002-e2: ザンデ自身は場に残る")
    }

    console.log("=== 11. BS51-RV003 冥府三巨頭バロック・ボルドー（e1下置き・e2離脱耐性・e3アタック時） ===")
    {
        // 11a: 召喚時にデッキ上から3枚を裏向きで下に置く（煌臨元カードではない）
        const s = game("rv003-a")
        s.players.p1.hand = [RV003]
        const deckBefore = s.players.p1.deck.length
        s.phase = "main"
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
        const barok = s.players.p1.field.spirits.find((u) => u.cardId === RV003)!
        assert((barok.underCards?.length ?? 0) === 3, "RV003-e1: デッキ上から3枚を下に置く")
        assert((barok.kourinOrigins?.length ?? 0) === 0, "RV003-e1(Q8125): 下のカードは煌臨元カードではない")
        assert(s.players.p1.deck.length === deckBefore - 3, "RV003-e1: デッキが3枚減る")

        // 11b: 相手効果で破壊されるとき下のカード1枚破棄で回復状態で残る（疲労状態からでも回復）
        barok.isRested = true
        resolveAction(s, "p2", null, { type: "destroy", count: 1 })
        assert(s.players.p1.field.spirits.some((u) => u.instanceId === barok.instanceId), "RV003-e2: 下のカード1枚破棄で場に残る")
        assert((barok.isRested as boolean) === false, "RV003-e2: 回復状態で残る")
        assert((barok.underCards?.length ?? 0) === 2, "RV003-e2: 下のカードが1枚減る")

        // 11c: 相手効果でバウンスされるときも下のカード1枚破棄で回復状態で残る
        barok.isRested = true
        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
        assert(s.players.p1.field.spirits.some((u) => u.instanceId === barok.instanceId), "RV003-e2(バウンス): 下のカード1枚破棄で場に残る")
        assert((barok.isRested as boolean) === false && (barok.underCards?.length ?? 0) === 1, "RV003-e2(バウンス): 回復状態で残り下のカードが1枚減る")

        // 11d: Lv2アタック時に下のカード1枚破棄で相手スピリット1体破壊＋相手ライフ1個ボイド（ソウルコア除外）
        putSpirit(s, "p2", VANILLA, 1)
        const lifeBefore = s.players.p2.life
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: barok.instanceId })
        assert((barok.underCards?.length ?? 0) === 0, "RV003-e3: アタック時に下のカード1枚を破棄")
        assert(s.players.p2.field.spirits.length === 0, "RV003-e3: 相手スピリット1体を破壊")
        assert(s.players.p2.life === lifeBefore - 1, "RV003-e3: 相手ライフの通常コア1個をボイドへ")

        // 11e: 下のカード0枚では残れない
        resolveAction(s, "p2", null, { type: "destroy", count: 1 })
        assert(!s.players.p1.field.spirits.some((u) => u.instanceId === barok.instanceId), "RV003-e2(0枚): 下のカードが無ければ残れない")
    }
    {
        // 11f: 相手ライフがソウルコア1個のみのとき、RV003-e3はライフをボイドに置けない（ソウルコアはボイド不可）
        const s = game("rv003-f")
        const barok = putSpirit(s, "p1", RV003, 3)
        barok.underCards = [VANILLA]
        putSpirit(s, "p2", VANILLA, 1)
        s.players.p2.life = 1
        s.players.p2.soulCore = { zone: "life" }
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: barok.instanceId })
        assert(s.players.p2.life === 1 && s.players.p2.soulCore?.zone === "life", "RV003-e3(ソウルコア): ソウルコアのみのライフはボイドに置けない")
    }
} finally {
    CARD_DB.delete(DUMMY_MAON)
}

console.log("すべてのチェックに合格しました 🎉（part2116）")
