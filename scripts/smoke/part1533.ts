// smoke パート1528（BSC20_24 u11：F15 placeCores のソウルコア含め選択＋ifSoulCorePlaced、
// F16 drawStepBonus の ownLifeAtMost、F17 costMod の colorFilter 配列、F18 destroyedCoresPartialToVoid）
import {
    assert,
    assertSoulCoreConsistent,
    bpBuffOf,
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
import { effectiveCost } from "../../shared/cost"
import { drawStepBonusFor } from "../../server/src/logic/EffectModules"
import { moveSoulCore, soulCoreInReserve, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"

const GIGA = "BSC22-025" // 要塞龍ギガ（赤・スピリット・コスト8）
const BATTLEFIELD = "BSC22-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const VALLEY = "BSC22-099" // 百識の谷（赤・ネクサス・コスト4）
const RUBY = "BSC22-100" // ルビーの太陽（赤・ネクサス・コスト5）
const TERRITORY = "BSC22-101" // 古龍の縄張り（赤・ネクサス・コスト6）
const BUSTER = "BSC22-114" // バスタースピア（赤・マジック・コスト3）
const AWAKEN = "BSC22-115" // アウェイクン（赤・マジック・コスト3）
const OFFENSIVE = "BSC22-116" // オフェンシブオーラ（赤・マジック・コスト4）

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const GREEN_VANILLA = "BS01-053" // リーヴォルフ（緑・スピリット・コスト2）
const WHITE_VANILLA = "BS01-076" // レイ・ブレット（白・スピリット・コスト2）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const JIEND = "BS20-X01" // 滅龍帝ジエンド・ドラゴニス（destroyedCoresToSelf）

CARD_DB.set("TEST1528-GW", {
    ...getCard(GREEN_VANILLA),
    cardId: "TEST1528-GW",
    name: "場面用緑白多色",
    colors: ["green", "white"],
    effects: [],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GIGA).name === "要塞龍ギガ" && getCard(GIGA).type === "spirit" && getCard(GIGA).cost === 8, "GIGA")
    assert(getCard(BATTLEFIELD).name === "燃えさかる戦場" && getCard(BATTLEFIELD).type === "nexus", "BATTLEFIELD")
    assert(getCard(VALLEY).name === "百識の谷" && getCard(VALLEY).type === "nexus", "VALLEY")
    assert(getCard(RUBY).name === "ルビーの太陽" && getCard(RUBY).type === "nexus", "RUBY")
    assert(getCard(TERRITORY).name === "古龍の縄張り" && getCard(TERRITORY).type === "nexus", "TERRITORY")
    assert(getCard(BUSTER).name === "バスタースピア" && getCard(BUSTER).type === "magic", "BUSTER")
    assert(getCard(AWAKEN).name === "アウェイクン" && getCard(AWAKEN).type === "magic", "AWAKEN")
    assert(getCard(OFFENSIVE).name === "オフェンシブオーラ" && getCard(OFFENSIVE).type === "magic", "OFFENSIVE")
    assert(getCard(RED_VANILLA).name === "ロクケラトプス" && getCard(RED_VANILLA).colors[0] === "red", "RED_VANILLA")
    assert(getCard(GREEN_VANILLA).name === "リーヴォルフ" && getCard(GREEN_VANILLA).colors[0] === "green", "GREEN_VANILLA")
    assert(getCard(WHITE_VANILLA).name === "レイ・ブレット" && getCard(WHITE_VANILLA).colors[0] === "white", "WHITE_VANILLA")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATE")
    assert(getCard(JIEND).name === "滅龍帝ジエンド・ドラゴニス", "JIEND")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_VANILLA)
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F15: アウェイクン（対話あり・2段選択でソウルコアを含める → BP+5000＋1ドロー） ===")
{
    const s = game("f15-awaken-include", true)
    enableSoulCore(s, { zone: "reserve" })
    const sp = putSpirit(s, "p1", RED_VANILLA, 1)
    s.players.p1.reserve = 6 // 通常5＋ソウル1（使用コスト2を払うと残り通常3＋ソウル1）
    s.players.p1.hand = [AWAKEN]
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アウェイクンを使用")
    // 1段目：個数選択（最大3個）
    assert(s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("3")), "1段目：置くコアの数選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "2" }) === null, "個数2を選ぶ")
    // 2段目：通常3 >= 2 なのでソウルコアを含めるか確認が出る
    assert(
        s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("[ソウルコア]を含める")),
        "2段目：ソウルコアを含めるかの確認が出る",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "ソウルコアを含める")
    assert(s.pendingChoice === null, "選択が完了している")
    assert(sp.cores === 3, `スピリットに2個置かれて計3個（実測: ${sp.cores}）`)
    assert(soulCoreOnInstance(s.players.p1, sp.instanceId), "ソウルコアがそのスピリットに置かれた")
    assert(bpBuffOf(s, sp) === 5000, `ソウルコアを置いたのでBP+5000（実測: ${bpBuffOf(s, sp)}）`)
    assert(s.players.p1.hand.length === handBefore, "使用で-1・ドローで+1して手札枚数が戻る")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")
}

console.log("=== 2. F15: アウェイクン（対話あり・ソウルコアを残す／既に乗っていたスピリットに通常コアだけ置く → BP上がらない） ===")
{
    const s = game("f15-awaken-keep", true)
    enableSoulCore(s, { zone: "reserve" })
    const sp = putSpirit(s, "p1", RED_VANILLA, 1)
    s.players.p1.reserve = 6
    s.players.p1.hand = [AWAKEN]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アウェイクンを使用")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "2" }) === null, "個数2を選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]は残す" }) === null, "ソウルコアは残す")
    assert(s.pendingChoice === null, "選択が完了")
    assert(sp.cores === 3, "通常コア2個が置かれた")
    assert(soulCoreInReserve(s.players.p1), "ソウルコアはリザーブに残る")
    assert(bpBuffOf(s, sp) === 0, "ソウルコアを置いていないのでBP+5000しない")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")

    // もとからソウルコアが置かれたスピリットに通常コアだけを置いてもBP+5000しない
    const s2 = game("f15-awaken-already-soul", true)
    enableSoulCore(s2, { zone: "reserve" })
    const sp2 = putSpirit(s2, "p1", RED_VANILLA, 1)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: sp2.instanceId })
    s2.players.p1.reserve = 5
    s2.players.p1.hand = [AWAKEN]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アウェイクンを使用")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "2" }) === null, "個数2を選ぶ")
    assert(s2.pendingChoice === null, "リザーブにソウルコアが無いので2段目は出ない")
    assert(sp2.cores === 4, `通常コア2個が追加された（実測: ${sp2.cores}）`)
    assert(bpBuffOf(s2, sp2) === 0, "もとから乗っていただけではBP+5000しない")
    assert(assertSoulCoreConsistent(s2) === null, "ソウルコア整合性OK")
}

console.log("=== 3. F15: アウェイクン（通常コア不足時は聞かずにソウルコアを含める／リザーブ0個でもドロー可） ===")
{
    const s = game("f15-awaken-auto-soul", true)
    enableSoulCore(s, { zone: "reserve" })
    const sp = putSpirit(s, "p1", RED_VANILLA, 1)
    s.players.p1.reserve = 4 // 使用コスト2を払うと残り通常1＋ソウル1＝計2
    s.players.p1.hand = [AWAKEN]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アウェイクンを使用")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.join(",") === "0,1,2", "最大2個（ソウルコア込み）まで選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "2" }) === null, "個数2を選ぶ")
    assert(s.pendingChoice === null, "通常コアだけでは足りないので2段目を聞かずに確定")
    assert(soulCoreOnInstance(s.players.p1, sp.instanceId), "ソウルコアが自動で含まれて置かれた")
    assert(bpBuffOf(s, sp) === 5000, "BP+5000された")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")

    // リザーブにコアが残らない（コスト支払い後に0個）場合でもドローのために使える
    const s2 = game("f15-awaken-zero-reserve", false)
    putSpirit(s2, "p1", RED_VANILLA, 1)
    s2.players.p1.reserve = 2 // 軽減1でコスト2を払うとリザーブ0
    s2.players.p1.hand = [AWAKEN]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "リザーブ0個になる状況でも使用可")
    assert(s2.players.p1.hand.length === 1, "リザーブ0個でも1枚ドローできた")
}

console.log("=== 4. F15: 要塞龍ギガ（トラッシュからソウルコア込みで置く／トラッシュ0個でも発揮できる） ===")
{
    const s = game("f15-giga-soul", true)
    enableSoulCore(s, { zone: "trash" })
    s.players.p1.trashCores = 3 // 通常2＋ソウル1（召喚コスト8支払い後は通常10＋ソウル1）
    const enemy = putSpirit(s, "p2", RED_VANILLA, 1)
    s.players.p1.hand = [GIGA]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "要塞龍ギガを召喚")
    // 置く維持コア選択（1個）
    if (s.pendingChoice?.kind === "option") handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    // 個数選択（0〜5）→ 3を選ぶ → 通常コアだけで足りるので2段目の確認が出る
    assert(s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("3")), "トラッシュから3個選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "3" }) === null, "個数3を選ぶ")
    assert(
        s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("[ソウルコア]を含める")),
        "トラッシュのソウルコアを含めるか確認が出る",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "ソウルコアを含める")
    assert(s.pendingChoice === null, "選択が完了")
    const giga = s.players.p1.field.spirits.find((sp) => sp.cardId === GIGA)!
    assert(!s.players.p2.field.spirits.includes(enemy), "相手スピリットを破壊した")
    assert(giga.cores === 4, `維持1＋トラッシュ3＝計4個（実測: ${giga.cores}）`)
    assert(soulCoreOnInstance(s.players.p1, giga.instanceId), "トラッシュのソウルコアがギガに置かれた")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")

    // トラッシュ0個でも pay が成立して相手スピリットを破壊できる（upTo の need=0）
    const s2 = game("f15-giga-empty-trash", false)
    const giga2 = putSpirit(s2, "p1", GIGA, 1)
    s2.players.p1.trashCores = 0
    const enemy2 = putSpirit(s2, "p2", RED_VANILLA, 1)
    resolveAction(s2, "p1", giga2, {
        type: "pay",
        cost: { type: "destroy", count: 1, filter: { maxBp: 12000 } },
        then: { type: "placeCores", from: "trash", to: "spirit", target: "self", count: 5, upTo: true },
    })
    assert(!s2.players.p2.field.spirits.includes(enemy2), "トラッシュ0個でも相手スピリットを破壊して発揮できた")
    assert(giga2.cores === 1, "トラッシュ0個なのでコアは増えない")
}

console.log("=== 5. F15: 置き先がスピリットでないとき（to:trash）でも ifSoulCorePlaced が解決される ===")
{
    const s = game("f15-non-spirit-dest", true)
    enableSoulCore(s, { zone: "reserve" })
    const sp = putSpirit(s, "p1", RED_VANILLA, 1)
    sp.isRested = true
    s.players.p1.reserve = 2 // 通常1＋ソウル1
    resolveAction(s, "p1", sp, {
        type: "placeCores",
        from: "reserve",
        to: "trash",
        count: 1,
        ifSoulCorePlaced: { type: "refresh", target: "self" },
    })
    assert(s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("[ソウルコア]を含める")), "to:trash でもソウルコア選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "ソウルコアを含める")
    assert(soulCoreInTrash(s.players.p1), "ソウルコアがトラッシュへ移動")
    assert(!sp.isRested, "置き先がスピリットでなくても ifSoulCorePlaced（回復）が解決された")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")
}

console.log("=== 6. F16: drawStepBonus の condition.ownLifeAtMost（BSC22-099 百識の谷） ===")
{
    const s = game("f16-valley", false)
    putNexus(s, "p1", VALLEY, 3) // Lv2
    s.players.p1.life = 2
    assert(drawStepBonusFor(s, "p1") === 2, `Lv2・ライフ2以下なら+2枚（実測: ${drawStepBonusFor(s, "p1")}）`)
    s.players.p1.life = 3
    assert(drawStepBonusFor(s, "p1") === 1, `Lv2・ライフ3以上なら+1枚のみ（実測: ${drawStepBonusFor(s, "p1")}）`)
}

console.log("=== 7. F17: costMod の colorFilter 配列（BSC22-100 ルビーの太陽） ===")
{
    const s = game("f17-ruby", false)
    putNexus(s, "p1", RUBY, 0) // Lv1
    const greenCard = getCard(GREEN_VANILLA)
    const whiteCard = getCard(WHITE_VANILLA)
    const redCard = getCard(RED_VANILLA)
    const greenWhiteCard = getCard("TEST1528-GW")
    assert(effectiveCost(s, "p2", greenCard) === greenCard.cost + 1, "相手の緑カードは+1コスト")
    assert(effectiveCost(s, "p2", whiteCard) === whiteCard.cost + 1, "相手の白カードは+1コスト")
    assert(effectiveCost(s, "p2", greenWhiteCard) === greenWhiteCard.cost + 1, "相手の緑白多色カードも+1コストだけ（+2にならない）")
    assert(effectiveCost(s, "p2", redCard) === redCard.cost, "相手の赤カードは+0コスト")
    assert(effectiveCost(s, "p1", greenCard) === greenCard.cost, "自分の緑カードは+0コスト")
}

console.log("=== 8. F18: destroyedCoresPartialToVoid（BSC22-101 古龍の縄張り） ===")
{
    // 動く1：自分のターンに相手スピリット（通常2＋ソウル1＝3個）を破壊 → 通常1個ボイド、残り2個（ソウル含む）リザーブ
    const s = game("f18-basic", false)
    enableSoulCore(s, { zone: "reserve" })
    putNexus(s, "p1", TERRITORY, 0) // Lv1
    const enemy = putSpirit(s, "p2", RED_VANILLA, 2)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: enemy.instanceId }) // 計3個（通常2＋ソウル1）
    s.players.p2.reserve = 0
    s.turnPlayer = "p1"
    resolveAction(s, "p1", null, { type: "destroy", count: 1 })
    assert(s.players.p2.reserve === 2, `通常1個ボイド、残り2個がリザーブへ（実測: ${s.players.p2.reserve}）`)
    assert(soulCoreInReserve(s.players.p2), "ソウルコアはボイドへ行かずリザーブへ")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")

    // 動く2：古龍の縄張り2つ重複 → 通常2個ボイド、残り2個（通常1＋ソウル1）リザーブ
    const s2 = game("f18-stack", false)
    enableSoulCore(s2, { zone: "reserve" })
    putNexus(s2, "p1", TERRITORY, 0)
    putNexus(s2, "p1", TERRITORY, 0)
    const enemy2 = putSpirit(s2, "p2", RED_VANILLA, 3)
    moveSoulCore(s2.players.p2, { zone: "instance", instanceId: enemy2.instanceId }) // 計4個（通常3＋ソウル1）
    s2.players.p2.reserve = 0
    s2.turnPlayer = "p1"
    resolveAction(s2, "p1", null, { type: "destroy", count: 1 })
    assert(s2.players.p2.reserve === 2, `2つ重複で通常2個ボイド、残り2個がリザーブへ（実測: ${s2.players.p2.reserve}）`)
    assert(soulCoreInReserve(s2.players.p2), "ソウルコアはリザーブへ")
    assert(assertSoulCoreConsistent(s2) === null, "ソウルコア整合性OK")

    // 動く3：ジエンド（destroyedCoresToSelf）との優先順 → 通常1個ボイド、残り2個がジエンドへ
    const s3 = game("f18-jiend", false)
    putNexus(s3, "p1", TERRITORY, 0)
    const jiend = putSpirit(s3, "p2", JIEND, 1) // Lv1 で destroyedCoresToSelf 有効
    const enemy3 = putSpirit(s3, "p2", RED_VANILLA, 3) // 通常3個
    s3.players.p2.reserve = 0
    s3.turnPlayer = "p1"
    resolveAction(s3, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(!s3.players.p2.field.spirits.includes(enemy3), "enemy3 を破壊")
    assert(jiend.cores === 3, `通常1個ボイド、残り2個がジエンド（元1＋2＝3）へ（実測: ${jiend.cores}）`)
    assert(s3.players.p2.reserve === 0, "リザーブには行かない")

    // 動かない1：ソウルコア1個だけ（通常0個）→ ボイド0個、ソウルコアはリザーブへ
    const s4 = game("f18-soul-only", false)
    enableSoulCore(s4, { zone: "reserve" })
    putNexus(s4, "p1", TERRITORY, 0)
    const enemy4 = putSpirit(s4, "p2", RED_VANILLA, 0)
    moveSoulCore(s4.players.p2, { zone: "instance", instanceId: enemy4.instanceId }) // 計1個（ソウルのみ）
    s4.players.p2.reserve = 0
    s4.turnPlayer = "p1"
    resolveAction(s4, "p1", null, { type: "destroy", count: 1 })
    assert(s4.players.p2.reserve === 1 && soulCoreInReserve(s4.players.p2), "ソウルコアのみならボイドに行かずリザーブへ")
    assert(assertSoulCoreConsistent(s4) === null, "ソウルコア整合性OK")

    // 動かない2：相手のターンでは効かない
    const s5 = game("f18-opp-turn", false)
    putNexus(s5, "p1", TERRITORY, 0)
    putSpirit(s5, "p2", RED_VANILLA, 3)
    s5.players.p2.reserve = 0
    s5.turnPlayer = "p2"
    resolveAction(s5, "p1", null, { type: "destroy", count: 1 })
    assert(s5.players.p2.reserve === 3, "相手のターンでは全3個リザーブへ")

    // 動かない3：相手のアルティメットでは効かない
    const s6 = game("f18-ultimate", false)
    putNexus(s6, "p1", TERRITORY, 0)
    putUltimate(s6, "p2", ULTIMATE, 3)
    s6.players.p2.reserve = 0
    s6.turnPlayer = "p1"
    resolveAction(s6, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } })
    assert(s6.players.p2.reserve === 3, "相手のアルティメットでは全3個リザーブへ")
}

summary()
