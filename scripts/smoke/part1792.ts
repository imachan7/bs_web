// smoke パート1792（BS39 u05：BS39-066・067・RV002・RV029・RV038、足りない部品 F6・F7）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { summonFreeFromHandIndex } from "../../server/src/logic/summon"

const TWELVE_ENERGY = "BS39-066" // トゥエルブエナジー（赤・マジック・コスト4）
const EXE_FLAME = "BS39-067" // エグゼフレイム（赤・マジック・コスト8）
const UNIGORN = "BS39-RV002" // 星角獣ユニゴーント（赤・スピリット・コスト4・十冠）
const SWORD_BIRTH = "BS39-RV029" // 剣の誕生地（赤・ネクサス・コスト5）
const SAGITTA_FLAME = "BS39-RV038" // サジッタフレイム（赤・マジック・コスト5）

const EXESEED = "BS39-X01" // 超・十二神皇エグゼシードF（赤・スピリット・コスト8・神皇）
const IMAJIN_BRAVE = "BS35-067" // 武龍魔神（赤・ブレイヴ・コスト5・異魔神・Lv1コア0・合体条件コスト4以上）
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3・機竜）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ・BP1000）
const NEXUS = "BS01-097" // 百識の谷（ネクサス）
const U_TRIGGER = "BS24-058" // Uトリガー持ちアルティメット

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TWELVE_ENERGY).name === "トゥエルブエナジー" && getCard(TWELVE_ENERGY).type === "magic", "BS39-066確認")
    assert(getCard(EXE_FLAME).name === "エグゼフレイム" && getCard(EXE_FLAME).type === "magic", "BS39-067確認")
    assert(getCard(UNIGORN).name === "星角獣ユニゴーント" && getCard(UNIGORN).type === "spirit", "BS39-RV002確認")
    assert(getCard(SWORD_BIRTH).name === "剣の誕生地" && getCard(SWORD_BIRTH).type === "nexus", "BS39-RV029確認")
    assert(getCard(SAGITTA_FLAME).name === "サジッタフレイム" && getCard(SAGITTA_FLAME).type === "magic", "BS39-RV038確認")
    assert(getCard(EXESEED).name === "超・十二神皇エグゼシードF" && getCard(EXESEED).family.includes("神皇"), "BS39-X01確認")
    assert(getCard(IMAJIN_BRAVE).name === "武龍魔神" && getCard(IMAJIN_BRAVE).braveSlots !== undefined, "BS35-067は異魔神")
    assert(getCard(NORMAL_BRAVE).name === "剣鎧竜バスター・ドラゴン" && getCard(NORMAL_BRAVE).braveSlots === undefined, "BS10-061は通常ブレイヴ")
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
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F6: BS39-RV002-e1 動く場面（対話あり・破壊待機中スピリットへの直接合体・Q6316） ===")
{
    const s = game("f6-combine", true)
    const uni = putSpirit(s, "p1", UNIGORN, 3) // Lv2（十冠・コスト4）
    s.players.p1.hand = [IMAJIN_BRAVE]
    const handBefore = s.players.p1.hand.length
    const deckBefore = s.players.p1.deck.length

    destroySpirit(s, "p1", uni.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice?.reviveConfirm !== undefined, "復活確認（reviveConfirm）が出る")

    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice?.kind === "target", "異魔神ブレイヴの合体先選択が出る")
    assert(s.pendingChoice?.candidates?.includes(uni.instanceId) === true, "破壊待機中のユニゴーント自身が合体先候補に含まれる（Q6316）")

    handleAction(s, "p1", { type: "resolveChoice", instanceId: uni.instanceId })
    // 直接合体でも置くコアを選ぶ（#2358）。スロット選択待ちの間は召喚中の
    // カードが保存則の数え方に入らないため、この場面の他の応答と同じ handleAction で答える
    if (s.pendingChoice?.options?.[0]?.startsWith("コア")) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
    }
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    if (s.pendingChoice?.options?.[0]?.startsWith("コア")) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
    }
    assert(s.pendingChoice === null, "選択がすべて完了している")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === uni.instanceId), "ユニゴーントはフィールドに残っている")
    assert(uni.isRested === true, "ユニゴーントは疲労状態で残っている")
    assert(uni.waiting === undefined, "破壊待機は解除されている")
    assert((uni.braveRefs ?? []).length === 1 && s.players.p1.field.combinedBraves.length === 1, "異魔神ブレイヴが直接合体している")
    assert(s.players.p1.deck.length === deckBefore - 1, "Lv2効果（BS39-RV002-e2）も発火して1枚ドローした")
    assert(s.players.p1.hand.length === handBefore, "手札1枚召喚・1枚ドローで手札枚数が合っている")
}

console.log("=== 2. F6: BS39-RV002-e1 動く場面（対話あり・消滅禁止コア制約・Q6317） ===")
{
    const s = game("f6-keep-core", true)
    const uni = putSpirit(s, "p1", UNIGORN, 1) // Lv1（コア1個）
    s.players.p1.reserve = 0
    s.players.p1.hand = [IMAJIN_BRAVE]

    destroySpirit(s, "p1", uni.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice?.reviveConfirm !== undefined, "リザーブ0・ユニゴーント上コア1個でもLv1コスト0の異魔神なら復活確認が出る（Q6317）")

    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice?.kind === "target", "合体先選択が出る")
    // スピリット状態を選ぶ（スキップ）
    handleAction(s, "p1", { type: "resolveChoice" })
    // 置くコア選択が出た場合は 0 個しか選べない（ユニゴーントの1個を取ると消滅するため禁止）
    if (s.pendingChoice?.effectCostPay !== undefined) {
        const keepOpts = s.pendingChoice.effectCostPay.keepByOption ?? []
        assert(keepOpts.every((k) => k === 0), "ユニゴーントが消滅する1個以上は選択肢に出ない（Q6317）")
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(s.pendingChoice === null, "選択が完了している")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === uni.instanceId), "ユニゴーントが場に残っている")
    assert(uni.cores === 1 && uni.isRested === true, "ユニゴーントのコアは1個のまま疲労状態で残る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === IMAJIN_BRAVE && sp.cores === 0), "異魔神ブレイヴがコア0でスピリット状態召喚されている")
}

console.log("=== 3. F6: BS39-RV002-e1 動かない場面（手札に異魔神なし／系統不一致／自分の効果） ===")
{
    // (a) 手札に異魔神ブレイヴが無い（通常ブレイヴのみ）
    const s1 = game("f6-no-imajin", true)
    const uni1 = putSpirit(s1, "p1", UNIGORN, 1)
    s1.players.p1.hand = [NORMAL_BRAVE]
    destroySpirit(s1, "p1", uni1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s1.pendingChoice === null, "手札に異魔神ブレイヴが無ければ復活確認は出ない")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.instanceId === uni1.instanceId), "ユニゴーントはそのまま破壊される")

    // (b) 系統「神皇」「十冠」を持たないスピリット
    const s2 = game("f6-wrong-family", true)
    putSpirit(s2, "p1", UNIGORN, 1)
    const van = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [IMAJIN_BRAVE]
    destroySpirit(s2, "p1", van.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.pendingChoice === null, "神皇/十冠でないスピリットには復活確認は出ない")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === van.instanceId), "ロクケラトプスはそのまま破壊される")

    // (c) 自分の効果による破壊
    const s3 = game("f6-own-effect", true)
    const uni3 = putSpirit(s3, "p1", UNIGORN, 1)
    s3.players.p1.hand = [IMAJIN_BRAVE]
    destroySpirit(s3, "p1", uni3.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s3.pendingChoice === null, "自分の効果による破壊では復活確認は出ない")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === uni3.instanceId), "自分の効果ではそのまま破壊される")
}

console.log("=== 4. F7: BS39-RV002-e2 動く／動かない（byEffectOnly・imajinOnly・subjectSide） ===")
{
    // (a) 通常召喚（メインステップ）ではドローしない（byEffectOnly）
    const s1 = game("f7-normal-summon", false)
    putSpirit(s1, "p1", UNIGORN, 3) // Lv2
    s1.players.p1.hand = [IMAJIN_BRAVE]
    const deck1 = s1.players.p1.deck.length
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.deck.length === deck1, "通常のメインステップ召喚ではドローしない（byEffectOnly）")

    // (b) 通常ブレイヴ（異魔神でない）の効果召喚ではドローしない（imajinOnly）
    const s2 = game("f7-normal-brave-effect", false)
    putSpirit(s2, "p1", UNIGORN, 3) // Lv2
    s2.players.p1.hand = [NORMAL_BRAVE]
    const deck2 = s2.players.p1.deck.length
    summonFreeFromHandIndex(s2, "p1", "テスト効果", 0, undefined, { summonedBy: "freeEffect" })
    assert(s2.players.p1.deck.length === deck2, "異魔神でないブレイヴの効果召喚ではドローしない（imajinOnly）")

    // (c) 相手の異魔神ブレイヴの効果召喚ではドローしない（subjectSide: "own"）
    const s3 = game("f7-opp-imajin", false)
    putSpirit(s3, "p1", UNIGORN, 3) // Lv2
    s3.players.p2.hand = [IMAJIN_BRAVE]
    const deck3 = s3.players.p1.deck.length
    summonFreeFromHandIndex(s3, "p2", "相手効果", 0, undefined, { summonedBy: "freeEffect" })
    assert(s3.players.p1.deck.length === deck3, "相手の異魔神ブレイヴ効果召喚ではドローしない（subjectSide）")

    // (d) 自分の異魔神ブレイヴの効果召喚で1枚ドロー（動く場面）
    const s4 = game("f7-own-imajin-effect", false)
    putSpirit(s4, "p1", UNIGORN, 3) // Lv2
    s4.players.p1.hand = [IMAJIN_BRAVE]
    const deck4 = s4.players.p1.deck.length
    summonFreeFromHandIndex(s4, "p1", "テスト効果", 0, undefined, { summonedBy: "freeEffect" })
    assert(s4.players.p1.deck.length === deck4 - 1, "自分の異魔神ブレイヴの効果召喚で1枚ドローする")
}

console.log("=== 5. BS39-RV029 剣の誕生地（配置時異魔神無償召喚・Lv2自分メインのブレイヴ召喚ドロー） ===")
{
    // (a) 配置時で手札の異魔神を無償召喚（RV029-e1）＆ Lv2自分メインで自分ブレイヴ召喚ドロー（RV029-e2）
    const s = game("rv029-main", false)
    s.players.p1.hand = [SWORD_BIRTH, IMAJIN_BRAVE, NORMAL_BRAVE]
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === SWORD_BIRTH), "剣の誕生地を配置した")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === IMAJIN_BRAVE), "配置時効果で手札の異魔神を無償召喚した")
    assert(s.players.p1.deck.length === deckBefore, "Lv1のときはドローしない")

    // Lv2 に上げて自分のメインステップにブレイヴ召喚→1枚ドロー
    const nx = s.players.p1.field.nexuses.find((n) => n.cardId === SWORD_BIRTH)!
    nx.cores = 1
    refreshLevelAsOverrides(s)
    const normalIdx = s.players.p1.hand.indexOf(NORMAL_BRAVE)
    handleAction(s, "p1", { type: "summon", handIndex: normalIdx })
    assert(s.players.p1.deck.length === deckBefore - 1, "Lv2自分メインで自分のブレイヴ召喚時に1枚ドローする")

    // (b) 相手のブレイヴ召喚ではドローしない（subjectSide: "own"）
    s.players.p2.hand = [NORMAL_BRAVE]
    const deckAfter = s.players.p1.deck.length
    summonFreeFromHandIndex(s, "p2", "相手効果", 0, undefined, { summonedBy: "freeEffect" })
    assert(s.players.p1.deck.length === deckAfter, "相手のブレイヴ召喚では剣の誕生地はドローしない")

    // (c) アタックステップではドローしない（phase: "main"）
    s.phase = "attack"
    s.players.p1.hand = [IMAJIN_BRAVE]
    summonFreeFromHandIndex(s, "p1", "テスト効果", 0, undefined, { summonedBy: "freeEffect" })
    assert(s.players.p1.deck.length === deckAfter, "アタックステップのブレイヴ召喚ではドローしない")
}

console.log("=== 6. BS39-066 トゥエルブエナジー（メイン：手札の十二神皇コスト＝ライフ／フラッシュ：BP+3000） ===")
{
    const s = game("bs39-066", false)
    s.players.p1.life = 3
    s.players.p1.hand = [TWELVE_ENERGY, EXESEED]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    const cost = effectiveCost(s, "p1", getCard(EXESEED), false, [], false, true)
    assert(cost === 3, `手札の十二神皇のコストがライフと同じ3になっている（実測: ${cost}）`)

    const sp = putSpirit(s, "p2", VANILLA, 1)
    const bpBefore = effectiveBp(s, "p2", sp)
    s.players.p1.hand = [TWELVE_ENERGY]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(s, "p2", sp) === bpBefore + 3000, "フラッシュでスピリット1体をBP+3000する")
}

console.log("=== 7. BS39-067 エグゼフレイム（軽減全満たし・BP15000以下破壊＋相手ネクサス全破壊） ===")
{
    const s = game("bs39-067", false)
    const costWithout = effectiveCost(s, "p1", getCard(EXE_FLAME), false, [], false, true)
    assert(costWithout === 8, `エグゼシード不在時はコスト8（実測: ${costWithout}）`)
    putSpirit(s, "p1", EXESEED, 1)
    const costWith = effectiveCost(s, "p1", getCard(EXE_FLAME), false, [], false, true)
    assert(costWith === 2, `エグゼシード存在時は軽減全満たしでコスト2（実測: ${costWith}）`)

    putSpirit(s, "p2", VANILLA, 1) // BP1000
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand = [EXE_FLAME]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットが破壊された")
    assert(s.players.p2.field.nexuses.length === 0, "相手のネクサスすべてが破壊された")
}

console.log("=== 8. BS39-RV038 サジッタフレイム（トリガーカウンター＆フラッシュ2モード） ===")
{
    // (a) トリガーカウンター（赤のカードがヒット→ガード）
    const s1 = game("rv038-tc", true)
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    const ult = putSpirit(s1, "p2", U_TRIGGER, 4)
    putSpirit(s1, "p1", VANILLA, 1)
    s1.players.p1.deck = [VANILLA, VANILLA, VANILLA] // 赤コスト1→ヒット対象
    s1.players.p1.hand = [SAGITTA_FLAME]
    handleAction(s1, "p2", { type: "attack", instanceId: ult.instanceId })
    assert(s1.pendingChoice !== null, "Uトリガーヒット時にトリガーカウンターの確認が出る")
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    assert(s1.players.p1.trashCards.includes(SAGITTA_FLAME), "サジッタフレイムをトリガーカウンターで使用した")
    assert(s1.players.p1.field.spirits.length === 1, "赤カードヒットがガードされヒット効果の破壊を防いだ")

    // (b) フラッシュ モード1（BP合計7000まで破壊）＆ モード2（相手ネクサス1つ破壊）
    const s2 = game("rv038-flash", true)
    const oppSp = putSpirit(s2, "p2", VANILLA, 1)
    putNexus(s2, "p2", NEXUS, 0)
    s2.players.p1.hand = [SAGITTA_FLAME, SAGITTA_FLAME]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.pendingChoice?.kind === "option", "フラッシュでモード選択が出る")
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    if (s2.pendingChoice?.kind === "target") {
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId })
        if (s2.pendingChoice?.kind === "target") handleAction(s2, "p1", { type: "resolveChoice" })
    }
    assert(s2.players.p2.field.spirits.length === 0, "モード1で相手スピリットを破壊した")

    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
    if (s2.pendingChoice?.kind === "target") {
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: s2.pendingChoice.candidates![0]! })
    }
    assert(s2.players.p2.field.nexuses.length === 0, "モード2で相手ネクサス1つを破壊した")
}

console.log("すべてのチェックに合格しました 🎉（part1792）")
