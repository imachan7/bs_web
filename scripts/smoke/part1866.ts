// smoke パート1866（BS40 u04a：F9【旋風】【煌砲撃】／F29 symbolFix ownSpiritNameCountAtLeast／F19 reviveOnDestroy reserveCoresToTrash）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    refreshSpirit,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { KEYWORD_REGISTRY } from "../../shared/keywords"
import { keywordRevealCount } from "../../server/src/logic/keywords/keywordReveal"
import { keywordMatches, instColors } from "../../shared/rules"
import { magicTargetMissing } from "../../server/src/logic/magic/targetRequirement"
import { fireStepTriggers } from "../../server/src/logic/stepTriggers"
import { soulCoreInTrash } from "../../server/src/logic/soulCore"

const HIKUI = "BS40-029" // 蹴撃皇ヒクイ・ドゥ（緑・スピリット・コスト5）
const PARFAIT = "BS40-074" // パフェの展望塔（黄・ネクサス・コスト3）
const BINDING = "BS40-084" // バインディングベリア（緑・マジック・コスト3）
const PUMA = "SD37-002" // パイル・ピューマ（赤・スピリット・コスト3）
const SHIROENA = "SD38-001" // シロエナ（緑・スピリット・コスト1）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const FRUIT = "BS35-045" // 果物人ストロ・ベリィ（黄・コスト1・漂精）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const NO_EXHAUST = "BS12-012" // 戦車皇ディルガン（Lv2で相手の効果では疲労しない）
const KOROKORN = "BS38-RV009" // コロコーン（Lv2でリザーブ1個トラッシュで手札に戻る）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HIKUI).name === "蹴撃皇ヒクイ・ドゥ" && getCard(HIKUI).type === "spirit", "BS40-029 は蹴撃皇ヒクイ・ドゥ")
    assert(getCard(PARFAIT).name === "パフェの展望塔" && getCard(PARFAIT).type === "nexus", "BS40-074 はパフェの展望塔")
    assert(getCard(BINDING).name === "バインディングベリア" && getCard(BINDING).type === "magic", "BS40-084 はバインディングベリア")
    assert(getCard(PUMA).name === "パイル・ピューマ" && getCard(PUMA).type === "spirit", "SD37-002 はパイル・ピューマ")
    assert(getCard(SHIROENA).name === "シロエナ" && getCard(SHIROENA).type === "spirit", "SD38-001 はシロエナ")
    assert(getCard(FRUIT).name === "果物人ストロ・ベリィ" && getCard(FRUIT).family.includes("漂精"), "BS35-045 は果物人・漂精")
    assert(getCard(ULTIMATE).type === "ultimate", "BS24-058 はアルティメット")
    assert(getCard(NEXUS).type === "nexus", "BS01-098 はネクサス")
    assert(getCard(NO_EXHAUST).name === "戦車皇ディルガン", "BS12-012 は戦車皇ディルガン")
    assert(getCard(KOROKORN).name === "コロコーン", "BS38-RV009 はコロコーン")
    assert(KEYWORD_REGISTRY.senpu.label === "旋風", "F9: 【旋風】が登録されている")
    assert(KEYWORD_REGISTRY.kouhogeki.label === "煌砲撃", "F9: 【煌砲撃】が登録されている")
    assert(!keywordMatches("kouhogeki", "hogeki"), "F9: 【煌砲撃】は【砲撃】として扱わない")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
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

console.log("=== 1. F9・BS40-029：【旋風：1】で相手アルティメットを重疲労、Lv2アタック時で疲労相手を重疲労、Lv3エンド時回復 ===")
{
    const s = game("hikui-all")
    const me = putSpirit(s, "p1", HIKUI, 5) // Lv3
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    const oppRested = putSpirit(s, "p2", VANILLA, 1)
    oppRested.isRested = true
    assert(spiritHasKeyword(s, "p1", me, "senpu"), "BS40-029 は【旋風】を持つ")
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(oppUlt.isRested && oppUlt.heavyRested === true, "e1: 【旋風：1】で相手アルティメットが重疲労する")
    assert(oppRested.heavyRested === true, "e2: Lv2以上のアタック時で疲労状態の相手スピリットも重疲労する")
    // 1回の回復で疲労状態になる
    refreshSpirit(s, "p2", oppUlt)
    assert(oppUlt.isRested && !oppUlt.heavyRested, "重疲労は1回の回復で疲労状態になる")
    // Lv3 自分のエンドステップで回復する
    s.battle = null
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(!me.isRested, "e3: Lv3 自分のエンドステップで自身が回復する")
}

console.log("=== 2. F9・BS40-029：動かない場面（重疲労済みのみ・疲労状態の相手に「疲労しない」耐性） ===")
{
    const s = game("hikui-no-target")
    const me = putSpirit(s, "p1", HIKUI, 1) // Lv1
    const oppHeavy = putSpirit(s, "p2", VANILLA, 1)
    oppHeavy.isRested = true
    oppHeavy.heavyRested = true
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(oppHeavy.heavyRested === true, "すでに重疲労済みの個体は変わらずエラーも起きない")

    // 疲労状態のスピリットを重疲労させるとき、「疲労しない」耐性で止まる
    const s2 = game("hikui-exhaust-immune")
    const me2 = putSpirit(s2, "p1", HIKUI, 3) // Lv2
    const oppImmune = putSpirit(s2, "p2", NO_EXHAUST, 3) // Lv2: 相手の効果では疲労しない
    oppImmune.isRested = true
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(oppImmune.isRested && !oppImmune.heavyRested, "疲労状態のスピリットも「疲労しない」耐性があれば重疲労しない")
}

console.log("=== 3. F9・BS40-084：フラッシュ【旋風:1】で相手アルティメットを重疲労／対象なし・重疲労済みのみなら使用不可 ===")
{
    const s = game("binding-ok")
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    s.players.p1.hand = [BINDING]
    assert(!magicTargetMissing(s, "p1", getCard(BINDING), "flash"), "相手アルティメットがいればフラッシュ使用できる")
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(oppUlt.isRested && oppUlt.heavyRested === true, "BS40-084: 相手アルティメットが重疲労する")
    assert(s.players.p1.trashCards.includes(BINDING), "使用後にトラッシュへ置かれる")

    // 動かない場面：相手が重疲労済みのみなら使用できない
    s.players.p1.hand = [BINDING]
    assert(magicTargetMissing(s, "p1", getCard(BINDING), "flash"), "重疲労済みしかいなければ使用できない")
    // 相手にスピリット/アルティメットがいない場合も使用できない
    s.players.p2.field.ultimates = []
    assert(magicTargetMissing(s, "p1", getCard(BINDING), "flash"), "対象がいなければ使用できない")
}

console.log("=== 4. F9・SD37-002：召喚時ネクサス破壊・白としても扱う・【砲撃】/【煌砲撃】オープン3枚（Lv1・相手は不発） ===")
{
    const s = game("puma-all")
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand = [PUMA]
    handleAction(s, "p1", { type: "summon", handIndex: 0, level: 2 }) // Lv2 召喚
    assert(s.players.p2.field.nexuses.length === 0, "SD37-002-e1: 召喚時に相手ネクサス1つを破壊する")
    const me = s.players.p1.field.spirits.find((sp) => sp.cardId === PUMA)!
    const colors = instColors(me)
    assert(colors.includes("red") && colors.includes("white"), "SD37-002-e2: 赤であると同時に白としても扱う")
    assert(keywordRevealCount(s, "p1", "hogeki", 2) === 3, "SD37-002-e3: Lv2で自分の【砲撃】オープン枚数が3枚になる")
    assert(keywordRevealCount(s, "p1", "kouhogeki", 2) === 3, "SD37-002-e4: Lv2で自分の【煌砲撃】オープン枚数が3枚になる")
    assert(keywordRevealCount(s, "p2", "hogeki", 2) === 2, "相手の【砲撃】枚数は変わらない")
    assert(keywordRevealCount(s, "p2", "kouhogeki", 2) === 2, "相手の【煌砲撃】枚数は変わらない")

    // 動かない場面：Lv1 では枚数が変わらない
    me.cores = 1
    refreshLevelAsOverrides(s)
    assert(keywordRevealCount(s, "p1", "hogeki", 2) === 2, "Lv1 では【砲撃】枚数は変わらない")
    assert(keywordRevealCount(s, "p1", "kouhogeki", 2) === 2, "Lv1 では【煌砲撃】枚数は変わらない")
}

console.log("=== 5. F29・BS40-074：漂精BP+3000・果物人10体以上で黄シンボル2つ（9体以下・相手アタック・Lv1は不発） ===")
{
    const s = game("parfait-all")
    const nex = putNexus(s, "p1", PARFAIT, 2) // Lv2
    const fruits: ReturnType<typeof createInstance>[] = []
    for (let i = 0; i < 9; i++) fruits.push(putSpirit(s, "p1", FRUIT, 1))
    const baseBp = getCard(FRUIT).levels[0]!.bp
    assert(effectiveBp(s, "p1", fruits[0]!) === baseBp + 3000, "BS40-074-e1: 漂精の自分のスピリットがBP+3000される")

    // 9体では自分のアタックステップでもシンボル固定されない
    s.phase = "attack"
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(fruits[0]!.symbolsOverrideContinuous === undefined, "F29 動かない: 果物人9体では固定されない")

    // 10体目で黄シンボル2つになる
    fruits.push(putSpirit(s, "p1", FRUIT, 1))
    refreshLevelAsOverrides(s)
    assert(
        fruits[0]!.symbolsOverrideContinuous?.length === 2 &&
            fruits[0]!.symbolsOverrideContinuous.every((c) => c === "yellow"),
        "F29 動く: 果物人10体以上・Lv2・自分のアタックステップで黄シンボル2つになる",
    )

    // 相手のアタックステップでは固定されない
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(fruits[0]!.symbolsOverrideContinuous === undefined, "F29 動かない: 相手のアタックステップでは固定されない")

    // Lv1 では固定されない
    s.turnPlayer = "p1"
    nex.cores = 0
    refreshLevelAsOverrides(s)
    assert(fruits[0]!.symbolsOverrideContinuous === undefined, "F29 動かない: Lv1 では固定されない")
}

console.log("=== 6. F19・SD38-001：【神速】召喚と、Lv2相手破壊時にリザーブ2個トラッシュで手札に戻る（1個・自分破壊は不発） ===")
{
    // 【神速】フラッシュ召喚
    const s0 = game("shiroena-soku")
    s0.phase = "attack"
    s0.players.p1.hand = [SHIROENA]
    const attacker = putSpirit(s0, "p1", VANILLA, 1)
    handleAction(s0, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s0, "p1", { type: "pass" })
    s0.players.p2.hand = [SHIROENA]
    handleAction(s0, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" }, level: 2 })
    assert(s0.players.p2.field.spirits.some((sp) => sp.cardId === SHIROENA), "SD38-001-e1: 【神速】でフラッシュ召喚できる")

    // F19 動く：リザーブ2個（うち1個ソウルコア）でトラッシュに置いて手札に戻る
    const s1 = game("shiroena-revive-ok")
    const me1 = putSpirit(s1, "p1", SHIROENA, 2) // Lv2
    s1.players.p1.reserve = 2
    s1.players.p1.trashCores = 0
    s1.players.p1.soulCore = { zone: "reserve" }
    destroySpirit(s1, "p1", me1.instanceId, "destroy", { sourcePid: "p2" })
    assert(s1.players.p1.hand.includes(SHIROENA), "F19 動く: リザーブ2個をトラッシュに置いて手札に戻る")
    assert(s1.players.p1.trashCores === 2, "リザーブから2個がトラッシュへ移った")
    assert(soulCoreInTrash(s1.players.p1), "リザーブのソウルコアも2個の内数としてトラッシュへ移った")

    // F19 動かない：リザーブ1個では戻れない
    const s2 = game("shiroena-revive-short")
    const me2 = putSpirit(s2, "p1", SHIROENA, 2) // Lv2
    s2.players.p1.reserve = 1
    s2.players.p1.trashCores = 0
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s2.players.p1.hand.includes(SHIROENA) && s2.players.p1.trashCards.includes(SHIROENA), "F19 動かない: リザーブ1個では手札に戻らずトラッシュへ行く")

    // F19 動かない：自分の効果による破壊では戻らない
    const s3 = game("shiroena-revive-own")
    const me3 = putSpirit(s3, "p1", SHIROENA, 2) // Lv2
    s3.players.p1.reserve = 5
    s3.players.p1.trashCores = 0
    destroySpirit(s3, "p1", me3.instanceId, "destroy", { sourcePid: "p1" })
    assert(!s3.players.p1.hand.includes(SHIROENA) && s3.players.p1.trashCards.includes(SHIROENA), "F19 動かない: 自分の効果で破壊されたときは戻らない")

    // F19 統合確認：reserveCoresToTrash: 1（BS38-RV009）でリザーブが[ソウルコア]1個だけのとき、ソウルコアがトラッシュへ移る
    const s4 = game("korokorn-soul-only")
    const me4 = putSpirit(s4, "p1", KOROKORN, 3) // Lv2
    s4.players.p1.reserve = 1
    s4.players.p1.trashCores = 0
    s4.players.p1.soulCore = { zone: "reserve" }
    destroySpirit(s4, "p1", me4.instanceId, "destroy", { sourcePid: "p2" })
    assert(s4.players.p1.hand.includes(KOROKORN), "reserveCoresToTrash:1 でリザーブがソウルコア1個だけでも手札に戻る")
    assert(s4.players.p1.trashCores === 1 && soulCoreInTrash(s4.players.p1), "リザーブ1個（ソウルコアのみ）がトラッシュへ移った")
}

console.log("すべてのチェックに合格しました 🎉（part1866）")
