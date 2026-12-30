// smoke パート2267（BS50-gw06 5枚：BS50-013・071・X13・CB10-064・CB09-CP03。部品4つ＝atBattleEnd withLast／step oncePerGameByName／G50-5 トラッシュ系統枚数／G50-6 onlySagaBrave。docs/design/BS50_PLAN_gw.md・REST_GW_PLAN.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { Color, EffectDef } from "../../server/src/type"
import { symbolUnitsForInstance, countSymbols } from "../../shared/rules/symbols"
import { canBlock } from "../../shared/block"
import { braveCombineCandidates } from "../../shared/summon"
import { isTenshin } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const C013 = "BS50-013" // 冥界の巨竜人ディプロ
const C071 = "BS50-071" // ザーフィア・ゴレム
const CX13 = "BS50-X13" // 創界神ヘファイストス
const C064 = "CB10-064" // 仮面ライダータイガ
const CCP03 = "CB09-CP03" // 変身!! 仮面ライダー鎧武
const SAGA_GREEN = "BS50-076" // 陽天懐剣フェデク・ダガー（緑・神話ブレイヴ・合体条件コスト4以上）
const SAGA_BLUE = "BS49-085" // 荒波霊刃アラナミ（青1色・神話ブレイヴ）
const SAGA_RED = "BS49-079" // 地獄金棒ゴクソツ（赤1色・神話ブレイヴ）
const NORMAL_BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・通常ブレイヴ・合体条件コスト3以上）
const IMAJIN_BRAVE = "BS35-067" // 武龍魔神（赤・異魔神ブレイヴ・右合体条件コスト4以上）
const KOURIN = "BS51-010" // 黒き獣ゼルクタイガー（煌臨：コスト4以上）

const D_CHIRYU = "ZTEST2267-CHIRYU"
const D_ZOHEI = "ZTEST2267-ZOHEI4"
const D_ZOHEI2 = "ZTEST2267-ZOHEI2"
const D_ZOHEI9 = "ZTEST2267-ZOHEI9"
const D_ZOHEI10 = "ZTEST2267-ZOHEI10"
const D_BIG = "ZTEST2267-BIG"
const D_IMMUNE = "ZTEST2267-IMMUNE1"
const D_ULT = "ZTEST2267-ULT1"
const D_SUMMON_DRAW = "ZTEST2267-SUMMONDRAW"
const D_ATTACK_DRAW = "ZTEST2267-ATTACKDRAW"
const D_BRAVE_DRAW = "ZTEST2267-BRAVEDRAW"
const D_KAMEN_SENKI = "ZTEST2267-KAMENSENKI"
const D_KAMEN = "ZTEST2267-KAMEN"
const D_SENKI = "ZTEST2267-SENKI"
const D_ARMS7 = "ZTEST2267-ARMS7"
const D_ARMS8 = "ZTEST2267-ARMS8"
const D_ARMS_NF = "ZTEST2267-ARMSNF"
const D_ARMOR_BLUE = "ZTEST2267-ARMORBLUE"
const D_RED_REDUCTION = "ZTEST2267-REDRED"
const D_GW = "ZTEST2267-GW"
const DUMMY_IDS = [D_CHIRYU, D_ZOHEI, D_ZOHEI2, D_ZOHEI9, D_ZOHEI10, D_BIG, D_IMMUNE, D_ULT, D_SUMMON_DRAW, D_ATTACK_DRAW, D_BRAVE_DRAW, D_KAMEN_SENKI, D_KAMEN, D_SENKI, D_ARMS7, D_ARMS8, D_ARMS_NF, D_ARMOR_BLUE, D_RED_REDUCTION, D_GW]

function regSp(cardId: string, name: string, color: Color, cost: number, bp: number, family: string[], effects: EffectDef[] = [], reduction: Color[] = []): void {
    CARD_DB.set(cardId, {
        cardId, name, type: "spirit", colors: [color], cost, reduction, family,
        levels: [{ level: 1, cores: 1, bp }, { level: 2, cores: 3, bp: bp + 2000 }],
        symbol: [color], flash: false, rarity: "C", limited: false, effect: "", effects,
    })
}

function registerTestCards(): void {
    regSp(D_CHIRYU, "テスト地竜", "red", 3, 3000, ["地竜"])
    regSp(D_ZOHEI, "テスト造兵4", "blue", 4, 4000, ["造兵"])
    regSp(D_ZOHEI2, "テスト造兵2", "blue", 2, 2000, ["造兵"])
    regSp(D_ZOHEI9, "テスト造兵9", "blue", 9, 9000, ["造兵"])
    regSp(D_ZOHEI10, "テスト造兵10", "blue", 10, 10000, ["造兵"])
    regSp(D_BIG, "テスト大型", "white", 8, 20000, ["武装"])
    regSp(D_IMMUNE, "テスト効果耐性1", "white", 1, 1000, ["武装"], [
        { id: `${D_IMMUNE}-e1`, kind: "constraint", levels: [1, 2], constraint: { type: "immuneToEffects", from: "opponent" } },
    ])
    CARD_DB.set(D_ULT, {
        cardId: D_ULT, name: "テストアルティメット1", type: "ultimate", colors: ["white"], cost: 1, reduction: [], family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 1000 }], symbol: ["white"], flash: false, rarity: "C", limited: false, effect: "", effects: [],
    })
    regSp(D_SUMMON_DRAW, "テスト召喚時ドロー", "green", 3, 3000, ["武装"], [
        { id: `${D_SUMMON_DRAW}-e1`, kind: "triggered", trigger: "onSummon", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } },
    ])
    regSp(D_ATTACK_DRAW, "テストアタック時ドロー", "green", 3, 3000, ["武装"], [
        { id: `${D_ATTACK_DRAW}-e1`, kind: "triggered", trigger: "onAttack", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } },
    ])
    CARD_DB.set(D_BRAVE_DRAW, {
        cardId: D_BRAVE_DRAW, name: "テストブレイヴ召喚時ドロー", type: "brave", colors: ["green"], cost: 3, reduction: [], family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["green"], flash: false, rarity: "C", limited: false, effect: "",
        braveKind: "normal", braveLevels: [{ level: 1, cores: 0, bp: 3000 }], braveCondition: { minCost: 1 },
        effects: [{ id: `${D_BRAVE_DRAW}-e1`, kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    })
    regSp(D_KAMEN_SENKI, "テスト仮面戦騎", "blue", 4, 4000, ["仮面", "戦騎"])
    regSp(D_KAMEN, "テスト仮面のみ", "blue", 4, 4000, ["仮面"])
    regSp(D_SENKI, "テスト戦騎のみ", "blue", 4, 4000, ["戦騎"])
    regSp(D_ARMS7, "テストアームズ7", "yellow", 7, 7000, ["仮面"])
    regSp(D_ARMS8, "テストアームズ8", "yellow", 8, 8000, ["仮面"])
    regSp(D_ARMS_NF, "テストアームズ非仮面", "yellow", 5, 5000, ["武装"])
    regSp(D_ARMOR_BLUE, "テスト装甲青", "white", 4, 4000, ["武装"], [
        { id: `${D_ARMOR_BLUE}-e1`, kind: "keyword", keyword: "armor", levels: [1, 2], colors: ["blue"] },
    ])
    regSp(D_RED_REDUCTION, "テスト赤軽減", "red", 3, 3000, ["武装"], [], ["red", "red"])
    CARD_DB.set(D_GW, {
        cardId: D_GW, name: "テスト創界神", type: "nexus", nexusKind: "grandwalker", coreLimit: null,
        colors: ["white"], cost: 2, reduction: [], family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 4, bp: 0 }],
        symbol: ["god"], flash: false, rarity: "X", limited: false, effect: "",
        oracle: { targets: [], limit: null }, effects: [],
    })
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label} (${err})`)
}

function drainChoices(s: GameState, accept = true): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.orderPick) {
            act(s, c.pid, { type: "resolveChoice", order: c.orderPick.keys }, "order選択")
        } else if (c.kind === "option" && c.options && c.options.length > 0) {
            if (!accept && c.optional && c.options.length === 1) act(s, c.pid, { type: "resolveChoice" }, "option辞退")
            else act(s, c.pid, { type: "resolveChoice", option: accept ? c.options[0]! : c.options[c.options.length - 1]! }, "option選択")
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            act(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }, "card選択")
        } else if (c.candidates && c.candidates.length > 0) {
            act(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }, "target選択")
        } else break
    }
}

registerTestCards()
try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(C013).name === "冥界の巨竜人ディプロ" && getCard(C013).cost === 9, "BS50-013")
        assert(getCard(C071).name === "ザーフィア・ゴレム" && getCard(C071).cost === 6, "BS50-071")
        assert(getCard(CX13).name === "創界神ヘファイストス" && getCard(CX13).type === "nexus", "BS50-X13")
        assert(getCard(C064).name === "仮面ライダータイガ" && getCard(C064).cost === 6, "CB10-064")
        assert(getCard(CCP03).name === "変身!! 仮面ライダー鎧武" && getCard(CCP03).type === "nexus", "CB09-CP03")
        assert(getCard(SAGA_GREEN).braveKind === "saga" && getCard(SAGA_BLUE).colors.length === 1 && getCard(SAGA_BLUE).colors[0] === "blue", "神話ブレイヴ手本")
        assert(getCard(NORMAL_BRAVE).type === "brave" && getCard(IMAJIN_BRAVE).type === "brave", "通常/異魔神ブレイヴ手本")
    }

    console.log("=== 1. BS50-013 e1 フラッシュ召喚（G50-5）／e2 破壊／e3 合体制限（G50-6） ===")
    {
        // 動く：相手アタックステップ、トラッシュ地竜3枚で1コスト召喚。召喚時破壊でアタッカーも破壊
        const s = game("013-flash")
        s.turnPlayer = "p2"
        s.phase = "attack"
        const attacker = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.hand = [C013]
        s.players.p1.trashCards = [D_CHIRYU, D_CHIRYU, D_CHIRYU]
        const reserveBefore = s.players.p1.reserve
        act(s, "p2", { type: "attack", instanceId: attacker.instanceId }, "013 相手アタック")
        act(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS50-013-e1" }, handIndex: 0, cores: 1 }, "013-e1 フラッシュ召喚")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C013), "013-e1: 召喚できた")
        assert(s.players.p1.reserve === reserveBefore - 2, `013-e1: 固定1コスト＋維持コア1（リザーブ=${s.players.p1.reserve}）`)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === attacker.instanceId), "013-e2a: 召喚時にBP以下のアタッカーを破壊")

        // 動かない：地竜2枚では召喚できない
        const s2 = game("013-flash-no")
        s2.turnPlayer = "p2"
        s2.phase = "attack"
        const attacker2 = putSpirit(s2, "p2", VANILLA, 1)
        s2.players.p1.hand = [C013]
        s2.players.p1.trashCards = [D_CHIRYU, D_CHIRYU, D_BIG]
        act(s2, "p2", { type: "attack", instanceId: attacker2.instanceId }, "013 相手アタック(2枚)")
        const err2 = handleAction(s2, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS50-013-e1" }, handIndex: 0, cores: 1 })
        assert(err2 !== null && !s2.players.p1.field.spirits.some((x) => x.cardId === C013), "013-e1: 地竜2枚では召喚できない")

        // 動かない：自分のアタックステップでは使えない
        const s3 = game("013-flash-own")
        s3.phase = "attack"
        const own = putSpirit(s3, "p1", VANILLA, 1)
        s3.players.p1.hand = [C013]
        s3.players.p1.trashCards = [D_CHIRYU, D_CHIRYU, D_CHIRYU]
        act(s3, "p1", { type: "attack", instanceId: own.instanceId }, "013 自分アタック")
        act(s3, "p2", { type: "pass" }, "013 相手パス")
        const err3 = handleAction(s3, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS50-013-e1" }, handIndex: 0, cores: 1 })
        assert(err3 !== null, "013-e1: 自分のアタックステップでは召喚できない")
    }
    {
        // e2a 召喚時：BP5000以下だけ破壊（BP20000は残る）。e2b アタック時も同じ
        const s = game("013-destroy")
        const small = putSpirit(s, "p2", D_ZOHEI, 1) // BP4000
        const big = putSpirit(s, "p2", D_BIG, 1) // BP20000
        s.players.p1.hand = [C013]
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "013 召喚")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === small.instanceId), "013-e2a: BP以下の相手を破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "013-e2a: BPより大きい相手は残る")
        const small2 = putSpirit(s, "p2", D_ZOHEI, 1)
        act(s, "p1", { type: "nextPhase" }, "013 アタックステップへ")
        const dipro = s.players.p1.field.spirits.find((x) => x.cardId === C013)!
        act(s, "p1", { type: "attack", instanceId: dipro.instanceId }, "013 アタック")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === small2.instanceId), "013-e2b: アタック時にBP以下を破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "013-e2b: BPより大きい相手は残る")
    }
    {
        // e3：通常ブレイヴ・異魔神ブレイヴは合体候補に出ず、神話ブレイヴは出る。実際の合体操作でも同じ
        const s = game("013-combine")
        const dipro = putSpirit(s, "p1", C013, 1)
        const host = putSpirit(s, "p1", D_BIG, 1)
        assert(!braveCombineCandidates(s, "p1", NORMAL_BRAVE).includes(dipro.instanceId), "013-e3: 通常ブレイヴの合体先に出ない")
        assert(braveCombineCandidates(s, "p1", NORMAL_BRAVE).includes(host.instanceId), "013-e3: 通常ブレイヴは他のホストには出る")
        assert(!braveCombineCandidates(s, "p1", IMAJIN_BRAVE).includes(dipro.instanceId), "013-e3: 異魔神ブレイヴの合体先に出ない")
        assert(braveCombineCandidates(s, "p1", SAGA_GREEN).includes(dipro.instanceId), "013-e3: 神話ブレイヴの合体先に出る")
        const normal = putSpirit(s, "p1", NORMAL_BRAVE, 1)
        const errN = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: normal.instanceId, hostInstanceId: dipro.instanceId })
        assert(errN !== null && (dipro.braveRefs ?? []).length === 0, "013-e3: 通常ブレイヴは実際に合体できない")
        const saga = putSpirit(s, "p1", SAGA_GREEN, 1)
        act(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: dipro.instanceId }, "013 神話ブレイヴ合体")
        assert((dipro.braveRefs ?? []).length === 1, "013-e3: 神話ブレイヴは実際に合体できる")
    }

    console.log("=== 2. BS50-071 e1 トラッシュ回収（G50-5）／e2 最低コスト破壊／e3 シンボル追加 ===")
    {
        // 動く：造兵4枚（自身含む）でエンドステップに手札へ戻せる
        const s = game("071-return", true)
        s.players.p1.trashCards = [C071, D_ZOHEI, D_ZOHEI, D_ZOHEI]
        act(s, "p1", { type: "endTurn" }, "071 エンドステップへ")
        assert(s.pendingChoice !== null, "071-e1: 戻すか確認が出る")
        drainChoices(s, true)
        assert(s.players.p1.hand.includes(C071) && !s.players.p1.trashCards.includes(C071), "071-e1: 手札に戻った")

        // 動かない：造兵3枚（自身含む）では戻らない
        const s2 = game("071-return-no", true)
        s2.players.p1.trashCards = [C071, D_ZOHEI, D_ZOHEI]
        act(s2, "p1", { type: "endTurn" }, "071 エンドステップへ(3枚)")
        assert(s2.pendingChoice === null && s2.players.p1.trashCards.includes(C071), "071-e1: 造兵3枚では戻らない")

        // 断る：トラッシュに残る
        const s3 = game("071-return-decline", true)
        s3.players.p1.trashCards = [C071, D_ZOHEI, D_ZOHEI, D_ZOHEI]
        act(s3, "p1", { type: "endTurn" }, "071 エンドステップへ(断る)")
        drainChoices(s3, false)
        assert(s3.players.p1.trashCards.includes(C071) && !s3.players.p1.hand.includes(C071), "071-e1: 断ればトラッシュに残る")
    }
    {
        // e2：効果を受けないスピリットとアルティメットを除いた最低コストを破壊
        const s = game("071-lowest")
        const golem = putSpirit(s, "p1", C071, 1)
        const immune = putSpirit(s, "p2", D_IMMUNE, 1) // コスト1・効果耐性
        const ult = putSpirit(s, "p2", D_ULT, 1) // コスト1・アルティメット
        const zohei = putSpirit(s, "p2", D_ZOHEI, 1) // コスト4
        act(s, "p1", { type: "nextPhase" }, "071 アタックステップへ")
        act(s, "p1", { type: "attack", instanceId: golem.instanceId }, "071 アタック")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === zohei.instanceId), "071-e2: 耐性とアルティメットを除いた最低コストを破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === immune.instanceId), "071-e2: 効果を受けないスピリットは残る")
        assert(s.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId), "071-e2: アルティメットは残る")
    }
    {
        // e3：Lv2アタック時、青1色の神話ブレイヴがあるときだけ青シンボル+1
        const s = game("071-symbol")
        const golem = putSpirit(s, "p1", C071, 3) // Lv2
        putSpirit(s, "p1", SAGA_BLUE, 1)
        act(s, "p1", { type: "nextPhase" }, "071 アタックステップへ(青神話)")
        act(s, "p1", { type: "attack", instanceId: golem.instanceId }, "071 Lv2アタック")
        assert(symbolUnitsForInstance(golem).flat().filter((c) => c === "blue").length === 2, "071-e3: 青シンボルが2つになった")

        const s2 = game("071-symbol-red")
        const golem2 = putSpirit(s2, "p1", C071, 3)
        putSpirit(s2, "p1", SAGA_RED, 1)
        act(s2, "p1", { type: "nextPhase" }, "071 アタックステップへ(赤神話)")
        act(s2, "p1", { type: "attack", instanceId: golem2.instanceId }, "071 Lv2アタック(赤神話)")
        assert(symbolUnitsForInstance(golem2).flat().filter((c) => c === "blue").length === 1, "071-e3: 赤の神話ブレイヴでは増えない")

        const s3 = game("071-symbol-lv1")
        const golem3 = putSpirit(s3, "p1", C071, 1) // Lv1
        putSpirit(s3, "p1", SAGA_BLUE, 1)
        act(s3, "p1", { type: "nextPhase" }, "071 アタックステップへ(Lv1)")
        act(s3, "p1", { type: "attack", instanceId: golem3.instanceId }, "071 Lv1アタック")
        assert(symbolUnitsForInstance(golem3).flat().filter((c) => c === "blue").length === 1, "071-e3: Lv1では増えない")
    }

    console.log("=== 3. BS50-X13 神託／e1 青シンボル／e2 神技／e3 神域（G50-5） ===")
    {
        // 神託：配置時3枚中、造兵コスト3以上と神話ブレイヴの2枚ぶんコア+2
        const s = game("x13-oracle", true)
        s.players.p1.hand = [CX13]
        s.players.p1.deck = [D_ZOHEI, SAGA_GREEN, VANILLA, ...s.players.p1.deck]
        act(s, "p1", { type: "setNexus", handIndex: 0 }, "X13 配置")
        drainChoices(s, true)
        const gw = s.players.p1.field.grandwalkers.find((x) => x.cardId === CX13)!
        assert(gw.cores === 2, `X13神託: 対象2枚でコア2個（実値=${gw.cores}）`)
        // e1：シンボルは青としても扱う
        assert(symbolUnitsForInstance(gw).flat().includes("blue"), "X13-e1: 青シンボルとしても扱う")
        assert(countSymbols(s.players.p1, ["blue"]) >= 1, "X13-e1: 青シンボルとして数える")

        // 神託：造兵コスト4召喚で+1、造兵コスト2では増えない、神話ブレイヴ召喚で+1
        const s2 = game("x13-oracle-summon")
        const gw2 = putGw(s2, "p1", CX13, 0)
        s2.players.p1.reserve = 20
        s2.players.p1.hand = [D_ZOHEI]
        act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }, "X13 造兵4召喚")
        assert(gw2.cores === 1, `X13神託: 造兵コスト4で+1（実値=${gw2.cores}）`)
        s2.players.p1.hand = [D_ZOHEI2]
        act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }, "X13 造兵2召喚")
        assert(gw2.cores === 1, "X13神託: 造兵コスト2では増えない")
        s2.players.p1.hand = [SAGA_GREEN]
        act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }, "X13 神話ブレイヴ召喚")
        assert(gw2.cores === 2, `X13神託: 神話ブレイヴで+1（実値=${gw2.cores}）`)
    }
    {
        // e2 神技：造兵コスト10を回復させ、このバトルはブロックされない。ターンに1回
        const s = game("x13-skill")
        const gw = putGw(s, "p1", CX13, 3)
        const zohei10 = putSpirit(s, "p1", D_ZOHEI10, 1)
        const blocker = putSpirit(s, "p2", D_BIG, 1)
        act(s, "p1", { type: "nextPhase" }, "X13 アタックステップへ")
        act(s, "p1", { type: "attack", instanceId: zohei10.instanceId }, "X13 造兵10アタック")
        act(s, "p2", { type: "pass" }, "X13 相手パス")
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X13-e2" }, "X13-e2 神技")
        assert(gw.cores === 0, "X13-e2: コア3個をボイドへ")
        assert(zohei10.isRested === false, "X13-e2: 造兵スピリットが回復した")
        assert(canBlock(s, "p2", blocker, "p1", zohei10) !== null, "X13-e2: 回復したコスト10はブロックされない")
        const errAgain = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X13-e2" })
        assert(errAgain !== null, "X13-e2: ターンに1回まで")

        // 動かない：コスト9を回復してもブロックされる
        const s2 = game("x13-skill-c9")
        const gw2 = putGw(s2, "p1", CX13, 3)
        const zohei9 = putSpirit(s2, "p1", D_ZOHEI9, 1)
        const blocker2 = putSpirit(s2, "p2", D_BIG, 1)
        act(s2, "p1", { type: "nextPhase" }, "X13 アタックステップへ(コスト9)")
        act(s2, "p1", { type: "attack", instanceId: zohei9.instanceId }, "X13 造兵9アタック")
        act(s2, "p2", { type: "pass" }, "X13 相手パス(コスト9)")
        act(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BS50-X13-e2" }, "X13-e2 神技(コスト9)")
        assert(zohei9.isRested === false, "X13-e2: コスト9も回復はする")
        assert(canBlock(s2, "p2", blocker2, "p1", zohei9) === null, "X13-e2: コスト9はブロックされる")

        // 動かない：造兵でないスピリットしかいなければ回復対象なし
        const s3 = game("x13-skill-nozohei")
        const gw3 = putGw(s3, "p1", CX13, 3)
        const vanilla = putSpirit(s3, "p1", VANILLA, 1)
        act(s3, "p1", { type: "nextPhase" }, "X13 アタックステップへ(非造兵)")
        act(s3, "p1", { type: "attack", instanceId: vanilla.instanceId }, "X13 非造兵アタック")
        act(s3, "p2", { type: "pass" }, "X13 相手パス(非造兵)")
        const err3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: gw3.instanceId, effectId: "BS50-X13-e2" })
        assert(err3 !== null || vanilla.isRested === true, "X13-e2: 造兵でないスピリットは回復しない")
    }
    {
        // e3 神域：トラッシュ造兵3枚でお互いの『召喚時』が止まる。ブレイヴの『召喚時』と『アタック時』は止まらない
        const s = game("x13-domain")
        putGw(s, "p1", CX13, 0)
        s.players.p1.trashCards = [D_ZOHEI, D_ZOHEI, D_ZOHEI]
        s.players.p1.hand = [D_SUMMON_DRAW]
        const handBefore = s.players.p1.hand.length
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "X13 自分召喚時ドロー召喚")
        assert(s.players.p1.hand.length === handBefore - 1, "X13-e3: 自分の『召喚時』が止まる")
        s.players.p1.hand = [D_BRAVE_DRAW]
        const handBeforeBrave = s.players.p1.hand.length
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "X13 ブレイヴ召喚")
        assert(s.players.p1.hand.length === handBeforeBrave, "X13-e3: ブレイヴの『召喚時』は止まらない（召喚1枚減・ドロー1枚増）")
        const atk = putSpirit(s, "p1", D_ATTACK_DRAW, 1)
        const handBeforeAtk = s.players.p1.hand.length
        act(s, "p1", { type: "nextPhase" }, "X13 アタックステップへ(神域)")
        act(s, "p1", { type: "attack", instanceId: atk.instanceId }, "X13 アタック時ドロー")
        assert(s.players.p1.hand.length === handBeforeAtk + 1, "X13-e3: 『アタック時』は止まらない")

        // 相手の『召喚時』も止まる
        const s2 = game("x13-domain-opp")
        putGw(s2, "p1", CX13, 0)
        s2.players.p1.trashCards = [D_ZOHEI, D_ZOHEI, D_ZOHEI]
        s2.turnPlayer = "p2"
        s2.players.p2.hand = [D_SUMMON_DRAW]
        const oppHandBefore = s2.players.p2.hand.length
        act(s2, "p2", { type: "summon", handIndex: 0, cores: 1 }, "X13 相手召喚時ドロー召喚")
        assert(s2.players.p2.hand.length === oppHandBefore - 1, "X13-e3: 相手の『召喚時』も止まる")

        // 動かない：造兵2枚では止まらない
        const s3 = game("x13-domain-no")
        putGw(s3, "p1", CX13, 0)
        s3.players.p1.trashCards = [D_ZOHEI, D_ZOHEI]
        s3.players.p1.hand = [D_SUMMON_DRAW]
        const handBefore3 = s3.players.p1.hand.length
        act(s3, "p1", { type: "summon", handIndex: 0, cores: 1 }, "X13 造兵2枚で召喚")
        assert(s3.players.p1.hand.length === handBefore3, "X13-e3: 造兵2枚では止まらない（召喚1枚減・ドロー1枚増）")
    }

    console.log("=== 4. CB10-064 e1 赤シンボル／e2 疲労＋バトル終了時破壊（withLast）／e3 創界神コア ===")
    {
        const s = game("064-symbol")
        const taiga = putSpirit(s, "p1", C064, 1)
        const syms = symbolUnitsForInstance(taiga).flat()
        assert(syms.includes("blue") && syms.includes("red"), `064-e1: シンボルは青と赤（実際=${syms.join(",")}）`)
        assert(getCard(C064).colors.length === 1, "064-e1: カードの色は青1色のまま")
        assert(effectiveCost(s, "p1", getCard(D_RED_REDUCTION)) === 2, "064-e1: 赤軽減にも数える（コスト3→2）")
        const s2 = game("064-symbol-no")
        assert(effectiveCost(s2, "p1", getCard(D_RED_REDUCTION)) === 3, "064-e1: タイガがいなければ赤軽減なし")
        // e1a：手札のタイガ自身の軽減シンボル（青）は赤としても数える
        const s3 = game("064-reduction-also")
        putSpirit(s3, "p1", VANILLA, 1) // 赤シンボル1
        putSpirit(s3, "p1", D_ZOHEI, 1) // 青シンボル1
        assert(effectiveCost(s3, "p1", getCard(C064)) === 4, `064-e1a: 青軽減に赤シンボルも数える（コスト6→4、実値=${effectiveCost(s3, "p1", getCard(C064))}）`)
    }
    {
        // e2 基本：疲労させた相手をバトル終了時に破壊
        const s = game("064-basic")
        const taiga = putSpirit(s, "p1", C064, 1)
        const target = putSpirit(s, "p2", VANILLA, 1)
        const other = putSpirit(s, "p2", D_BIG, 1)
        act(s, "p1", { type: "nextPhase" }, "064 アタックステップへ")
        act(s, "p1", { type: "attack", instanceId: taiga.instanceId }, "064 アタック")
        assert(target.isRested === true || other.isRested === true, "064-e2: 相手スピリット1体を疲労させた")
        const exhausted = target.isRested ? target : other
        const survivor = target.isRested ? other : target
        act(s, "p2", { type: "pass" }, "064 相手パス")
        act(s, "p1", { type: "pass" }, "064 自分パス")
        act(s, "p2", { type: "takeLife" }, "064 ブロックせず")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === exhausted.instanceId), "064-e2: 疲労させたスピリットをバトル終了時に破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === survivor.instanceId), "064-e2: 疲労させていないスピリットは残る")

        // 対象が先にフィールドを離れたら破壊せず、他のスピリットにも当たらない
        const s2 = game("064-left")
        const taiga2 = putSpirit(s2, "p1", C064, 1)
        const target2 = putSpirit(s2, "p2", VANILLA, 1)
        const other2 = putSpirit(s2, "p2", D_BIG, 1)
        act(s2, "p1", { type: "nextPhase" }, "064 アタックステップへ(離脱)")
        act(s2, "p1", { type: "attack", instanceId: taiga2.instanceId }, "064 アタック(離脱)")
        const exhausted2 = target2.isRested ? target2 : other2
        const survivor2 = target2.isRested ? other2 : target2
        resolveAction(s2, "p2", exhausted2, { type: "destroy", side: "own", count: 1 })
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === exhausted2.instanceId), "064-e2: 対象は先にフィールドを離れた")
        act(s2, "p2", { type: "pass" }, "064 相手パス(離脱)")
        act(s2, "p1", { type: "pass" }, "064 自分パス(離脱)")
        act(s2, "p2", { type: "takeLife" }, "064 ブロックせず(離脱)")
        assert(s2.players.p2.field.spirits.some((x) => x.instanceId === survivor2.instanceId), "064-e2: 離れた対象の代わりに他を破壊しない")

        // 対話で選んだ対象だけがバトル終了時に破壊される
        const s3 = game("064-interactive", true)
        const taiga3 = putSpirit(s3, "p1", C064, 1)
        const first = putSpirit(s3, "p2", VANILLA, 1)
        const second = putSpirit(s3, "p2", D_ZOHEI, 1)
        act(s3, "p1", { type: "nextPhase" }, "064 アタックステップへ(対話)")
        act(s3, "p1", { type: "attack", instanceId: taiga3.instanceId }, "064 アタック(対話)")
        assert(s3.pendingChoice !== null, "064-e2: 疲労させる対象の選択が出る")
        act(s3, "p1", { type: "resolveChoice", instanceId: second.instanceId }, "064-e2 対象に2体目を選ぶ")
        assert(second.isRested === true && first.isRested === false, "064-e2: 選んだスピリットだけ疲労")
        act(s3, "p2", { type: "pass" }, "064 相手パス(対話)")
        act(s3, "p1", { type: "pass" }, "064 自分パス(対話)")
        act(s3, "p2", { type: "takeLife" }, "064 ブロックせず(対話)")
        assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === second.instanceId), "064-e2: 選んだ対象をバトル終了時に破壊")
        assert(s3.players.p2.field.spirits.some((x) => x.instanceId === first.instanceId), "064-e2: 選ばなかったスピリットは残る")

        // 装甲：青の効果を受けない相手は疲労も破壊もされない
        const s4 = game("064-armor")
        const taiga4 = putSpirit(s4, "p1", C064, 1)
        const armor = putSpirit(s4, "p2", D_ARMOR_BLUE, 1)
        act(s4, "p1", { type: "nextPhase" }, "064 アタックステップへ(装甲)")
        act(s4, "p1", { type: "attack", instanceId: taiga4.instanceId }, "064 アタック(装甲)")
        assert(armor.isRested === false, "064-e2: 装甲：青で疲労しない")
        act(s4, "p2", { type: "pass" }, "064 相手パス(装甲)")
        act(s4, "p1", { type: "pass" }, "064 自分パス(装甲)")
        act(s4, "p2", { type: "takeLife" }, "064 ブロックせず(装甲)")
        assert(s4.players.p2.field.spirits.some((x) => x.instanceId === armor.instanceId), "064-e2: 装甲の相手はバトル終了時も破壊されない")

        // アルティメットしかいなければ疲労も破壊もしない
        const s5 = game("064-ult")
        const taiga5 = putSpirit(s5, "p1", C064, 1)
        const ult = putSpirit(s5, "p2", D_ULT, 1)
        act(s5, "p1", { type: "nextPhase" }, "064 アタックステップへ(アルティメット)")
        act(s5, "p1", { type: "attack", instanceId: taiga5.instanceId }, "064 アタック(アルティメット)")
        assert(ult.isRested === false, "064-e2: アルティメットは疲労させない")
        act(s5, "p2", { type: "pass" }, "064 相手パス(アルティメット)")
        act(s5, "p1", { type: "pass" }, "064 自分パス(アルティメット)")
        act(s5, "p2", { type: "takeLife" }, "064 ブロックせず(アルティメット)")
        assert(s5.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId), "064-e2: アルティメットは破壊されない")

        // 煌臨で上が替わっても同じスピリットとして破壊される
        const s6 = game("064-kourin")
        const taiga6 = putSpirit(s6, "p1", C064, 5) // Lv3 BP12000（煌臨時破壊BP10000以下を受けない）
        const base = putSpirit(s6, "p2", D_ZOHEI, 1) // コスト4
        s6.players.p2.hand = [KOURIN]
        enableSoulCore(s6)
        act(s6, "p1", { type: "nextPhase" }, "064 アタックステップへ(煌臨)")
        act(s6, "p1", { type: "attack", instanceId: taiga6.instanceId }, "064 アタック(煌臨)")
        assert(base.isRested === true, "064-e2: 土台を疲労させた")
        act(s6, "p2", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }, "064 対象へ煌臨")
        assert(base.cardId === KOURIN, "064-e2: 上が替わった")
        act(s6, "p1", { type: "pass" }, "064 自分パス(煌臨)")
        act(s6, "p2", { type: "pass" }, "064 相手パス(煌臨)")
        act(s6, "p2", { type: "takeLife" }, "064 ブロックせず(煌臨)")
        assert(!s6.players.p2.field.spirits.some((x) => x.instanceId === base.instanceId), "064-e2: 煌臨後も同じスピリットとして破壊")
    }
    {
        // e3：仮面＆戦騎のアタックで相手創界神のコア2個をボイドへ。片方だけ・Lv1・相手のアタックでは動かない
        const s = game("064-domain")
        putSpirit(s, "p1", C064, 3) // Lv2
        const oppGw = putGw(s, "p2", D_GW, 5)
        const kamenSenki = putSpirit(s, "p1", D_KAMEN_SENKI, 1)
        act(s, "p1", { type: "nextPhase" }, "064 アタックステップへ(神域)")
        act(s, "p1", { type: "attack", instanceId: kamenSenki.instanceId }, "064 仮面戦騎アタック")
        assert(oppGw.cores === 3, `064-e3: 相手創界神のコア2個をボイドへ（実値=${oppGw.cores}）`)

        const s2 = game("064-domain-kamen")
        putSpirit(s2, "p1", C064, 3)
        const oppGw2 = putGw(s2, "p2", D_GW, 5)
        const kamen = putSpirit(s2, "p1", D_KAMEN, 1)
        act(s2, "p1", { type: "nextPhase" }, "064 アタックステップへ(仮面のみ)")
        act(s2, "p1", { type: "attack", instanceId: kamen.instanceId }, "064 仮面のみアタック")
        assert(oppGw2.cores === 5, "064-e3: 仮面だけでは動かない")

        const s3 = game("064-domain-lv1")
        putSpirit(s3, "p1", C064, 1) // Lv1
        const oppGw3 = putGw(s3, "p2", D_GW, 5)
        const kamenSenki3 = putSpirit(s3, "p1", D_KAMEN_SENKI, 1)
        act(s3, "p1", { type: "nextPhase" }, "064 アタックステップへ(Lv1)")
        act(s3, "p1", { type: "attack", instanceId: kamenSenki3.instanceId }, "064 仮面戦騎アタック(Lv1)")
        assert(oppGw3.cores === 5, "064-e3: Lv1では動かない")
    }

    console.log("=== 5. CB09-CP03 神託／e1 転神（step oncePerGameByName）／e2 神技 ===")
    {
        // 神託：「アームズ」＆仮面だけが対象
        const s = game("cp03-oracle", true)
        s.players.p1.hand = [CCP03]
        s.players.p1.deck = [D_ARMS7, D_ARMS_NF, VANILLA, ...s.players.p1.deck]
        act(s, "p1", { type: "setNexus", handIndex: 0 }, "CP03 配置")
        drainChoices(s, true)
        const gw = s.players.p1.field.grandwalkers.find((x) => x.cardId === CCP03)!
        assert(gw.cores === 1, `CP03神託: アームズ＆仮面1枚でコア1個（実値=${gw.cores}）`)
    }
    {
        // e1 断る→次の自分のアタックステップでまた聞かれる。承諾→転神＋アタック時2ドロー。次は聞かれない
        const s = game("cp03-tenshin", true)
        const gw = putGw(s, "p1", CCP03, 4) // Lv2
        act(s, "p1", { type: "nextPhase" }, "CP03 アタックステップへ")
        assert(s.pendingChoice !== null, "CP03-e1: 転神するか確認が出る")
        drainChoices(s, false)
        assert(!isTenshin(gw) && gw.cores === 4, "CP03-e1: 断れば転神せずコアも減らない")
        // 次の自分のターン（アタックステップ開始をもう一度作る）
        s.phase = "main"
        s.turn += 2
        act(s, "p1", { type: "nextPhase" }, "CP03 次のアタックステップへ")
        assert(s.pendingChoice !== null, "CP03-e1: 断った後はまた聞かれる")
        drainChoices(s, true)
        assert(isTenshin(gw) && effectiveBp(s, "p1", gw) === 3000, "CP03-e1: BP3000のスピリットとして扱う")
        assert(gw.cores === 2, `CP03-e1: コア2個をボイドへ（実値=${gw.cores}）`)
        const handBefore = s.players.p1.hand.length
        act(s, "p1", { type: "attack", instanceId: gw.instanceId }, "CP03 転神アタック")
        assert(s.players.p1.hand.length === handBefore + 2, "CP03-e1: アタック時に2枚ドロー")
        act(s, "p2", { type: "pass" }, "CP03 相手パス")
        act(s, "p1", { type: "pass" }, "CP03 自分パス")
        act(s, "p2", { type: "takeLife" }, "CP03 ブロックせず")
        // ゲーム中1回：次の自分のアタックステップでは聞かれない（コアを戻しても）
        gw.cores = 4
        gw.isRested = false
        s.phase = "main"
        s.turn += 2
        act(s, "p1", { type: "nextPhase" }, "CP03 使用後のアタックステップへ")
        assert(s.pendingChoice === null, "CP03-e1: ゲーム中に1回だけなので次は聞かれない")
    }
    {
        // e1 コア不足では聞かれず、使ったことにもならない
        const s = game("cp03-unpayable", true)
        const gw = putGw(s, "p1", CCP03, 1) // Lv1・コア1個
        act(s, "p1", { type: "nextPhase" }, "CP03 アタックステップへ(コア不足)")
        assert(s.pendingChoice === null && !isTenshin(gw), "CP03-e1: コア2個未満では聞かれない")
        gw.cores = 4
        s.phase = "main"
        s.turn += 2
        act(s, "p1", { type: "nextPhase" }, "CP03 次のアタックステップへ(コア補充後)")
        assert(s.pendingChoice !== null, "CP03-e1: 払えなかった分は使ったことにならず、次に聞かれる")
        drainChoices(s, false)
    }
    {
        // e2 神技：アームズ・コスト7以下を無償召喚。コスト8だけでは発動できない。Lv1でも不可
        const s = game("cp03-skill")
        const gw = putGw(s, "p1", CCP03, 6) // Lv2（アタックステップ開始時の転神で2個払ってもLv2を保つ）
        const atk = putSpirit(s, "p1", VANILLA, 1)
        s.players.p1.hand = [D_ARMS7]
        act(s, "p1", { type: "nextPhase" }, "CP03 アタックステップへ(神技)")
        act(s, "p1", { type: "attack", instanceId: atk.instanceId }, "CP03 アタック(神技)")
        act(s, "p2", { type: "pass" }, "CP03 相手パス(神技)")
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB09-CP03-e2" }, "CP03-e2 神技")
        assert(gw.cores === 1, `CP03-e2: コア4個をボイドへ（転神2＋神技4を払い、召喚の神託で+1。実値=${gw.cores}）`)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_ARMS7), "CP03-e2: アームズ・コスト7を無償召喚")

        const s2 = game("cp03-skill-c8")
        const gw2 = putGw(s2, "p1", CCP03, 4)
        const atk2 = putSpirit(s2, "p1", VANILLA, 1)
        s2.players.p1.hand = [D_ARMS8, VANILLA]
        act(s2, "p1", { type: "nextPhase" }, "CP03 アタックステップへ(コスト8)")
        act(s2, "p1", { type: "attack", instanceId: atk2.instanceId }, "CP03 アタック(コスト8)")
        act(s2, "p2", { type: "pass" }, "CP03 相手パス(コスト8)")
        const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "CB09-CP03-e2" })
        assert(err2 !== null && !s2.players.p1.field.spirits.some((x) => x.cardId === D_ARMS8), "CP03-e2: コスト8のアームズは召喚できない")

        const s3 = game("cp03-skill-lv1")
        const gw3 = putGw(s3, "p1", CCP03, 3) // Lv1（コア3個）
        const atk3 = putSpirit(s3, "p1", VANILLA, 1)
        s3.players.p1.hand = [D_ARMS7]
        act(s3, "p1", { type: "nextPhase" }, "CP03 アタックステップへ(Lv1)")
        act(s3, "p1", { type: "attack", instanceId: atk3.instanceId }, "CP03 アタック(Lv1)")
        act(s3, "p2", { type: "pass" }, "CP03 相手パス(Lv1)")
        const err3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: gw3.instanceId, effectId: "CB09-CP03-e2" })
        assert(err3 !== null, "CP03-e2: Lv1では発動できない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2267）")
} finally {
    for (const id of DUMMY_IDS) CARD_DB.delete(id)
}
