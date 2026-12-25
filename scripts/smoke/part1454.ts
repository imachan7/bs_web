// smoke パート1454（BS34 u01：F1 summonConditionIgnore の名前部分一致＋ソウルコア支払い必須／F2 destroyBpThresholdBonus の cardName・phaseTurn・ignoreSuperArmor）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { validateSummon } from "../../server/src/logic/RuleValidator"
import { handUseDenialKey } from "../../shared/rules/handUsage"
import type { CardData } from "../../server/src/type"

const PENGUIN = "BS34-001" // 角ペンギン（赤・コスト1・バニラ）
const HOMURA = "BS34-002" // 側近衆ホムラマンドリル（赤・コスト2）
const ZASH = "BS34-004" // 鉄砲犬ザッシュ（赤・コスト3・スピリットソウル：赤）
const SEIEN = "BS34-008" // 聖炎龍（赤・コスト6・召喚時BP8000以下破壊）
const MUDOU = "BS33-X02" // 戦国六武将ムドウ（紫・アルティメット・コスト8・召喚条件：ライフ3以下・Lv4 BP24000）
const OTHER_U = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・「戦国六武将」を含まない）
const SUPER_ARMOR_RED = "BS26-024" // タンク・モービル・レオパルト（白・【超装甲：赤】・Lv1 BP3000）
const U_IMMUNE_GRANTER = "BS26-025" // アンバー・レオン（白・Lv2 BP3000以下すべてに相手アルティメット耐性付与）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

const TEST_LEON = "ZTEST1454-LEON" // 戦国六武将レオンランサー相当（u04 未実装のためプロセス内一時登録）
const TEST_OTHER_U = "ZTEST1454-OTHER-U" // 別名アルティメット（BP破壊比較用）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PENGUIN).name === "角ペンギン" && getCard(PENGUIN).effects.length === 0, "BS34-001は効果なし")
    assert(getCard(HOMURA).name === "側近衆ホムラマンドリル" && getCard(HOMURA).type === "spirit", "BS34-002は側近衆ホムラマンドリル")
    assert(getCard(ZASH).name === "鉄砲犬ザッシュ" && getCard(ZASH).cost === 3, "BS34-004は鉄砲犬ザッシュ")
    assert(getCard(SEIEN).name === "聖炎龍" && getCard(SEIEN).cost === 6, "BS34-008は聖炎龍")
    assert(getCard(MUDOU).name === "戦国六武将ムドウ" && getCard(MUDOU).type === "ultimate", "BS33-X02は戦国六武将ムドウ")
    assert(getCard(OTHER_U).name === "アルティメット・ドラグサウルス" && getCard(OTHER_U).type === "ultimate", "BS24-058は戦国六武将を含まないアルティメット")
    assert(getCard(SUPER_ARMOR_RED).name === "タンク・モービル・レオパルト", "BS26-024は超装甲：赤持ち")
    assert(getCard(U_IMMUNE_GRANTER).name === "アンバー・レオン", "BS26-025はアルティメット耐性付与")
}

function registerTestCard(c: Partial<CardData> & { cardId: string; name: string; type: CardData["type"] }): void {
    const base: CardData = {
        cardId: c.cardId,
        name: c.name,
        type: c.type,
        colors: c.colors ?? ["red"],
        cost: c.cost ?? 6,
        reduction: [],
        family: [],
        levels: c.levels ?? [{ level: 3, cores: 1, bp: 15000 }],
        symbol: c.symbol ?? ["ultimate"],
        flash: false,
        rarity: "",
        limited: false,
        effect: "",
        effects: c.effects ?? [],
        ...(c.summonCondition ? { summonCondition: c.summonCondition } : {}),
    } as CardData
    CARD_DB.set(c.cardId, base)
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F1 動く場面：ライフ5でもソウルコアを召喚コストに含めて戦国六武将を召喚できる ===")
{
    const s = game("f1-ok-normal")
    putSpirit(s, "p1", HOMURA, 1)
    s.players.p1.hand = [MUDOU]
    // View の handUseDenials に入らず、summonConditionRequiresSoulCore に入る
    const v = viewFor(s, { kind: "player", pid: "p1" })
    const normalKey = handUseDenialKey("hand", 0, { kind: "summon", mode: { kind: "normal" } })
    assert(!v.handUseDenials?.[normalKey], "F1：ホムラマンドリルがいれば召喚条件未達に入らない")
    assert((v.summonConditionRequiresSoulCore ?? []).includes(MUDOU), "F1：ソウルコア必須の召喚条件無視としてViewに出る")
    assert(validateSummon(s, "p1", 0, undefined, 3, undefined, undefined, undefined, undefined, undefined, undefined, true) === null, "F1：ソウルコアをコストに含めれば検証通過")
    handleAction(s, "p1", { type: "summon", handIndex: 0, level: 3, paySoulCoreFromReserve: true })
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === MUDOU), "F1：戦国六武将ムドウが召喚された")
    assert(s.players.p1.soulCore?.zone === "trash", "F1：コストに使ったソウルコアはトラッシュへ")
}

console.log("=== 2. F1 動く場面（効果の payCost 召喚）：コストを払う効果召喚でもソウルコアを使って召喚できる ===")
{
    const s = game("f1-ok-effect-pay")
    const homura = putSpirit(s, "p1", HOMURA, 1)
    s.players.p1.hand = [MUDOU]
    resolveAction(
        s,
        "p1",
        homura,
        { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "cost", pick: { cardType: "ultimate" } },
        undefined,
        ["red"],
        "spirit",
    )
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === MUDOU), "F1：payCost効果召喚でも戦国六武将を召喚できた")
    assert(s.players.p1.soulCore?.zone === "trash", "F1：効果召喚でもソウルコアをコストとして支払った")
}

console.log("=== 3. F1 動かない場面：ソウルコア未使用／維持コアに置くだけ／名前不一致／無償効果召喚 ===")
{
    const s = game("f1-ng-no-soul")
    putSpirit(s, "p1", HOMURA, 1)
    s.players.p1.hand = [MUDOU, OTHER_U]
    // ソウルコアを支払いに含めない
    assert(validateSummon(s, "p1", 0, undefined, 3) !== null, "F1：ソウルコアを含めない支払いではライフ5で召喚できない")
    // 維持コアに置くだけ（コスト支払いではない）
    assert(validateSummon(s, "p1", 0, undefined, 3, undefined, undefined, undefined, undefined, undefined, undefined, false, true) !== null, "F1：維持コアにソウルコアを置くだけでは召喚条件を無視できない")
    // 名前に「戦国六武将」を含まないアルティメット（ライフ3以下条件）はソウルコアを含めても無視できない
    registerTestCard({
        cardId: TEST_OTHER_U,
        name: "別名アルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 6,
        levels: [{ level: 3, cores: 1, bp: 15000 }],
        symbol: ["ultimate"],
        summonCondition: { count: "ownLife", atMost: 3 },
    })
    s.players.p1.hand = [TEST_OTHER_U]
    assert(validateSummon(s, "p1", 0, undefined, 3, undefined, undefined, undefined, undefined, undefined, undefined, true) !== null, "F1：名前に『戦国六武将』を含まないアルティメットは無視できない")
    CARD_DB.delete(TEST_OTHER_U)
    const s2 = game("f1-ng-name")
    putSpirit(s2, "p1", HOMURA, 1)
    s2.players.p1.hand = [MUDOU]
    s2.players.p1.soulCore = { zone: "trash" }
    assert(validateSummon(s2, "p1", 0, undefined, 3, undefined, undefined, undefined, undefined, undefined, undefined, true) !== null, "F1：ソウルコアがトラッシュにあると無視できない")
    const normalKey2 = handUseDenialKey("hand", 0, { kind: "summon", mode: { kind: "normal" } })
    assert(!!viewFor(s2, { kind: "player", pid: "p1" }).handUseDenials?.[normalKey2], "F1：ソウルコアが払えないならViewでも召喚条件未達に入る")

    // コストを支払わない効果召喚では無視できない
    const s3 = game("f1-ng-free-effect")
    const homura3 = putSpirit(s3, "p1", HOMURA, 1)
    s3.players.p1.hand = [MUDOU]
    resolveAction(
        s3,
        "p1",
        homura3,
        { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "ultimate" } },
        undefined,
        ["red"],
        "spirit",
    )
    assert(s3.players.p1.field.ultimates.length === 0, "F1：コストを支払わない効果召喚では召喚条件を無視できない")
}

registerTestCard({
    cardId: TEST_LEON,
    name: "戦国六武将レオンランサー",
    type: "ultimate",
    colors: ["red"],
    levels: [{ level: 3, cores: 1, bp: 15000 }],
    symbol: ["ultimate"],
})
registerTestCard({
    cardId: TEST_OTHER_U,
    name: "別名アルティメット",
    type: "ultimate",
    colors: ["red"],
    levels: [{ level: 3, cores: 1, bp: 15000 }],
    symbol: ["ultimate"],
})

try {
    console.log("=== 4. F2 動く場面：自アタックステップ・002 Lv2でレオンランサーのBP破壊上限+10000＆超装甲貫通 ===")
    {
        const s = game("f2-ok")
        putSpirit(s, "p1", HOMURA, 2) // Lv2
        const leon = putUltimate(s, "p1", TEST_LEON, 1)
        putUltimate(s, "p2", MUDOU, 4) // Lv4 BP24000（+10000の30000以下に入る）
        putSpirit(s, "p2", SUPER_ARMOR_RED, 1) // Lv1 BP3000・【超装甲：赤】
        s.phase = "attack"
        s.turnPlayer = "p1"
        resolveAction(
            s,
            "p1",
            leon,
            { type: "destroy", all: true, filter: { maxBp: 20000, kinds: ["spirit", "ultimate"] } },
            undefined,
            ["red"],
            "ultimate",
        )
        assert(s.players.p2.field.ultimates.length === 0, "F2：BP24000の相手アルティメットが上限+10000（30000以下）で破壊された")
        assert(s.players.p2.field.spirits.length === 0, "F2：【超装甲：赤】持ちもBP破壊効果で破壊された（Q5627）")
    }

    console.log("=== 5. F2 動かない場面：超装甲でないアルティメット耐性は防ぐ／相手アタックステップ／002 Lv1／別名 ===")
    {
        // Q5628：超装甲でない「相手のアルティメットの効果を受けない」は防ぐ
        const s = game("f2-ng-immune")
        putSpirit(s, "p1", HOMURA, 2)
        const leon = putUltimate(s, "p1", TEST_LEON, 1)
        putSpirit(s, "p2", U_IMMUNE_GRANTER, 3) // Lv2 BP3000（自身含むBP3000以下に相手アルティメット耐性付与）
        s.phase = "attack"
        s.turnPlayer = "p1"
        resolveAction(
            s,
            "p1",
            leon,
            { type: "destroy", all: true, filter: { maxBp: 20000, kinds: ["spirit", "ultimate"] } },
            undefined,
            ["red"],
            "ultimate",
        )
        assert(s.players.p2.field.spirits.length === 1, "F2：超装甲でない『相手のアルティメットの効果を受けない』は破壊できない（Q5628）")

        // 相手のアタックステップでは効かない
        const s2 = game("f2-ng-opp-turn")
        putSpirit(s2, "p1", HOMURA, 2)
        const leon2 = putUltimate(s2, "p1", TEST_LEON, 1)
        putUltimate(s2, "p2", MUDOU, 4) // BP24000
        putSpirit(s2, "p2", SUPER_ARMOR_RED, 1)
        s2.phase = "attack"
        s2.turnPlayer = "p2"
        resolveAction(
            s2,
            "p1",
            leon2,
            { type: "destroy", all: true, filter: { maxBp: 20000, kinds: ["spirit", "ultimate"] } },
            undefined,
            ["red"],
            "ultimate",
        )
        assert(s2.players.p2.field.ultimates.length === 1, "F2：相手のアタックステップでは上限は上がらない")
        assert(s2.players.p2.field.spirits.length === 1, "F2：相手のアタックステップでは超装甲は防ぐ")

        // Lv1 では効かない
        const s3 = game("f2-ng-lv1")
        putSpirit(s3, "p1", HOMURA, 1) // Lv1
        const leon3 = putUltimate(s3, "p1", TEST_LEON, 1)
        putUltimate(s3, "p2", MUDOU, 4) // BP24000
        putSpirit(s3, "p2", SUPER_ARMOR_RED, 1)
        s3.phase = "attack"
        s3.turnPlayer = "p1"
        resolveAction(
            s3,
            "p1",
            leon3,
            { type: "destroy", all: true, filter: { maxBp: 20000, kinds: ["spirit", "ultimate"] } },
            undefined,
            ["red"],
            "ultimate",
        )
        assert(s3.players.p2.field.ultimates.length === 1, "F2：ホムラマンドリルLv1では上限は上がらない")
        assert(s3.players.p2.field.spirits.length === 1, "F2：ホムラマンドリルLv1では超装甲は防ぐ")

        // 別名アルティメットには乗らない
        const s4 = game("f2-ng-other-name")
        putSpirit(s4, "p1", HOMURA, 2)
        const otherU = putUltimate(s4, "p1", TEST_OTHER_U, 1)
        putUltimate(s4, "p2", MUDOU, 4) // BP24000
        putSpirit(s4, "p2", SUPER_ARMOR_RED, 1)
        s4.phase = "attack"
        s4.turnPlayer = "p1"
        resolveAction(
            s4,
            "p1",
            otherU,
            { type: "destroy", all: true, filter: { maxBp: 20000, kinds: ["spirit", "ultimate"] } },
            undefined,
            ["red"],
            "ultimate",
        )
        assert(s4.players.p2.field.ultimates.length === 1, "F2：レオンランサー以外のアルティメットには上限+10000は乗らない")
        assert(s4.players.p2.field.spirits.length === 1, "F2：レオンランサー以外のアルティメットでは超装甲は防ぐ")
    }
} finally {
    CARD_DB.delete(TEST_LEON)
    CARD_DB.delete(TEST_OTHER_U)
}

console.log("=== 6. BS34-004 鉄砲犬ザッシュ・BS34-008 聖炎龍の動作確認 ===")
{
    const s = game("u01-existing")
    putSpirit(s, "p1", ZASH, 1) // 赤シンボル1＋アルティメット召喚時のみ赤シンボル+1
    assert(effectiveCost(s, "p1", getCard(OTHER_U)) === 2, "004：アルティメット召喚時は赤軽減2つでコスト4→2")
    assert(effectiveCost(s, "p1", getCard(SEIEN)) === 5, "004：スピリット召喚時は赤軽減1つのみでコスト6→5")

    const s2 = game("008-summon")
    putSpirit(s2, "p2", SUPER_ARMOR_RED, 1) // BP3000・超装甲：赤（防ぐ）
    putSpirit(s2, "p2", VANILLA, 1) // BP1000（破壊対象）
    s2.players.p1.hand = [SEIEN]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.cardId === SUPER_ARMOR_RED, "008：召喚時でBP8000以下の相手スピリット1体を破壊する")
}

console.log("すべてのチェックに合格しました 🎉（part1454）")
