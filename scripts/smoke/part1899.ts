// smoke パート1899（煌臨編 段2 BS41 u12：BS41-060・BS41-069・BS41-CP09・BS41-XX01 と部品5つ）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireFieldEventTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { ownKourinStackedHandItems } from "../../server/src/logic/handFreeSummon"
import { attachBrave } from "../../server/src/logic/brave"

const COBURN = "BS41-060" // 龍皇海賊団 船員コバーン（青・スピリット・コスト2）
const MARVELOUS = "BS41-069" // ジャイアントヒーロー マーベラス（青・スピリット・コスト6）
const ALEXANDER = "BS41-CP09" // 巨人大帝アレクサンダー（青・スピリット・コスト6）
const MELT = "BS41-XX01" // 道化神メルト（赤・スピリット・コスト5）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const DRAW_SPIRIT = "BS01-038" // スケル・バイパー（紫・スピリット・召喚時1ドロー）
const NEXUS = "BS01-100" // ルビーの太陽（赤・ネクサス）
const KAIZOKU = "BS11-042" // 海賊ラッコルセア（青・スピリット・コスト2・名前に「海賊」）
const KOURIN_OTHER = "BS40-008" // 煌臨持ち非「海賊」スピリット（赤）
const BRAVE_SUMMON = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・召喚時自スピリット全体BP+2000）
const IMAJIN = "BS35-067" // 武龍魔神（赤・異魔神ブレイヴ・コスト5）
const BURST_SPIRIT = "BS14-020" // 紫バースト（自分のライフ減少後、トラッシュに紫4枚以上で召喚）
const ALT_PAY = "BS32-051" // ガンダーラ・ハイドラ（Lv2-3 kyoshuAlternativePayGrant）
const KYOSHU_KILLER = "BS09-043" // 召喚時：【強襲】を持つ相手のスピリットすべてを破壊
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const PX13_04 = "PX13-04" // 銀狼公バイ・レアン（noFreeSummonByEffect burst:"banned"）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(COBURN).name === "龍皇海賊団 船員コバーン" && getCard(COBURN).type === "spirit", "COBURN確認")
    assert(getCard(MARVELOUS).name === "ジャイアントヒーロー マーベラス" && getCard(MARVELOUS).type === "spirit", "MARVELOUS確認")
    assert(getCard(ALEXANDER).name === "巨人大帝アレクサンダー" && getCard(ALEXANDER).type === "spirit", "ALEXANDER確認")
    assert(getCard(MELT).name === "道化神メルト" && getCard(MELT).type === "spirit", "MELT確認")
    assert(getCard(KAIZOKU).name.includes("海賊"), "KAIZOKUは名前に海賊を含む")
    assert(!getCard(KOURIN_OTHER).name.includes("海賊"), "KOURIN_OTHERは名前に海賊を含まない")
    assert(getCard(BRAVE_SUMMON).type === "brave", "BRAVE_SUMMONはブレイヴ")
    assert(getCard(IMAJIN).type === "brave" && getCard(IMAJIN).family.includes("異魔神"), "IMAJINは異魔神ブレイヴ")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId = NEXUS, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function drainChoices(s: GameState): void {
    while (s.pendingChoice) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options?.[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        else if (ch.candidates[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        else break
    }
}

// ============================================================
// 1. BS41-060 龍皇海賊団 船員コバーン
// ============================================================
console.log("=== 1a. BS41-060: 「海賊」《煌臨》でトラッシュの3枚すべて召喚＋各召喚時で他の「海賊」にコア+1（Q6593） ===")
{
    const s = game("bs41-060-1a")
    const pirate = putSpirit(s, "p1", KAIZOKU, 1)
    s.players.p1.trashCards = [COBURN, COBURN, COBURN]
    s.players.p1.hand = [COBURN] // 手札にあるコバーンは召喚されない（zones:["trash"]）
    const extra = ownKourinStackedHandItems(s, "p1", pirate)
    fireFieldEventTriggers(s, "p1", "ownKourinStacked", { pid: "p1", inst: pirate }, undefined, undefined, undefined, { kourinCardId: pirate.cardId }, undefined, extra)
    const coburns = s.players.p1.field.spirits.filter((sp) => sp.cardId === COBURN)
    assert(coburns.length === 3, `トラッシュの3枚すべて召喚される（実際: ${coburns.length}）`)
    assert(s.players.p1.trashCards.length === 0, "トラッシュのコバーンは0枚")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === COBURN, "手札のコバーンは召喚されない")
    const totalCoresOnPirates = s.players.p1.field.spirits.reduce((sum, sp) => sum + sp.cores, 0)
    // 初期コア: pirate=1 + 召喚時維持コア3 = 4、さらに3体の召喚時で各+1 = 7
    assert(totalCoresOnPirates === 7, `召喚時効果3回で他の「海賊」にコアが合計+3される（実際: ${totalCoresOnPirates}）`)
}

console.log("=== 1b. BS41-060: 非「海賊」の実《煌臨》ではトラッシュから召喚されない ===")
{
    const s = game("bs41-060-1b")
    const base = putSpirit(s, "p1", "BS01-011", 2) // コスト3以上のスピリット
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KOURIN_OTHER]
    s.players.p1.trashCards = [COBURN]
    handleAction(s, "p1", { type: "nextPhase" }) // attack step
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(base.cardId === KOURIN_OTHER, "非「海賊」の《煌臨》自体は成功している")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === COBURN), "非「海賊」の《煌臨》ではコバーンは召喚されない")
    assert(s.players.p1.trashCards.includes(COBURN), "コバーンはトラッシュに残る")
}

console.log("=== 1c. BS41-060: 対話モードで1枚目を断っても2枚目が聞かれる ===")
{
    const s = game("bs41-060-1c", true)
    const pirate = putSpirit(s, "p1", KAIZOKU, 1)
    s.players.p1.trashCards = [COBURN, COBURN]
    const extra = ownKourinStackedHandItems(s, "p1", pirate)
    fireFieldEventTriggers(s, "p1", "ownKourinStacked", { pid: "p1", inst: pirate }, undefined, undefined, undefined, { kourinCardId: pirate.cardId }, undefined, extra)
    assert(s.pendingChoice !== null, "1枚目の召喚確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" }) // 断る
    assert(s.pendingChoice !== null, "1枚目を断っても2枚目の確認が出る")
    const firstOpt = s.pendingChoice!.options![0]!
    handleAction(s, "p1", { type: "resolveChoice", option: firstOpt }) // 召喚する
    drainChoices(s)
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === COBURN).length === 1, "2枚目だけ召喚される")
    assert(s.players.p1.trashCards.length === 1, "1枚目はトラッシュに残る")
}

// ============================================================
// 2. BS41-XX01 道化神メルト
// ============================================================
console.log("=== 2a. BS41-XX01: 相手のブレイヴ召喚時、メルト先解決で破壊するとブレイヴの召喚時効果は不発（Q6644・Q6645・interactiveTargets） ===")
{
    const s = game("bs41-xx01-2a", true)
    const p1Vanilla = putSpirit(s, "p1", VANILLA, 1)
    const baseBp = effectiveBp(s, "p1", p1Vanilla)
    s.players.p1.hand = [BRAVE_SUMMON]
    s.players.p2.hand = [MELT]
    // p1 がブレイヴをスピリット状態で召喚
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("スピリット"))) {
        const opt = s.pendingChoice.options.find((o) => o.includes("スピリット"))!
        handleAction(s, "p1", { type: "resolveChoice", option: opt })
    }
    // 解決順の選択が出る（ブレイヴの召喚時 vs メルトの手札召喚。相手の手札は「手札の効果」と伏せられる）
    assert(s.pendingChoice?.kind === "option", `相手ブレイヴの召喚時とメルトが同時解決の順選択になる（実際: ${s.pendingChoice?.kind}）`)
    const opts = s.pendingChoice!.options ?? []
    const meltOpt = opts.find((o) => o.includes("手札の効果") || o.includes("道化神メルト"))
    const braveOpt = opts.find((o) => o.includes("バスター・ドラゴン"))
    assert(meltOpt !== undefined && braveOpt !== undefined, `解決順の選択肢に相手手札効果とバスター・ドラゴンが含まれる（実際: ${opts.join(" / ")}）`)
    handleAction(s, "p1", { type: "resolveChoice", option: meltOpt! })
    // p2 にメルトの召喚確認が出る → 召喚する
    assert(s.pendingChoice?.pid === "p2", "p2にメルトの召喚確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    drainChoices(s)
    assert(s.pendingChoice === null, "すべて解決完了")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE_SUMMON), "相手ブレイヴが破壊された")
    assert(effectiveBp(s, "p1", p1Vanilla) === baseBp, "ブレイヴの召喚時効果（BP+2000）は不発（Q6645）")
    assert(s.players.p2.hand.length === 4, `メルトの召喚時で手札が4枚になるまでドロー（実際: ${s.players.p2.hand.length}）`)
}

console.log("=== 2b. BS41-XX01: 相手のブレイヴ召喚時を先に解決した場合はBP+2000が乗ってからメルトが破壊する ===")
{
    const s = game("bs41-xx01-2b", true)
    const p1Vanilla = putSpirit(s, "p1", VANILLA, 1)
    const baseBp = effectiveBp(s, "p1", p1Vanilla)
    s.players.p1.hand = [BRAVE_SUMMON]
    s.players.p2.hand = [MELT, VANILLA, VANILLA, VANILLA, VANILLA] // 召喚後も手札4枚以上 → ドロー0
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("スピリット"))) {
        const opt = s.pendingChoice.options.find((o) => o.includes("スピリット"))!
        handleAction(s, "p1", { type: "resolveChoice", option: opt })
    }
    assert(s.pendingChoice?.kind === "option", "順選択が出る")
    const opts = s.pendingChoice!.options ?? []
    const braveOpt = opts.find((o) => o.includes("バスター・ドラゴン"))!
    handleAction(s, "p1", { type: "resolveChoice", option: braveOpt })
    // 次に p2 のメルト召喚確認
    assert(s.pendingChoice?.pid === "p2", "p2にメルトの召喚確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    drainChoices(s)
    assert(effectiveBp(s, "p1", p1Vanilla) === baseBp + 2000, "先に解決したブレイヴの召喚時効果（BP+2000）が効いている")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE_SUMMON), "メルトがブレイヴを破壊した")
    assert(s.players.p2.hand.length === 4, "手札4枚以上ならドローしない")
}

console.log("=== 2c. BS41-XX01: 相手がスピリットを召喚しても反応しない／手札の2枚は両方召喚できる ===")
{
    const s = game("bs41-xx01-2c")
    s.players.p1.hand = [VANILLA]
    s.players.p2.hand = [MELT]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === MELT), "スピリット召喚ではメルトは召喚されない")

    const s2 = game("bs41-xx01-2c-two")
    s2.players.p1.hand = [BRAVE_SUMMON]
    s2.players.p2.hand = [MELT, MELT]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p2.field.spirits.filter((sp) => sp.cardId === MELT).length === 2, "手札のメルト2枚とも召喚できる")
}

console.log("=== 2d. BS41-XX01 Lv2アタック時: 合体異魔神ブレイヴ破壊でライフ1→リザーブ／非異魔神では不発 ===")
{
    const s = game("bs41-xx01-2d-hit")
    const melt = putSpirit(s, "p1", MELT, 3) // Lv2
    const oppHost = putSpirit(s, "p2", "BS41-CP09", 1) // コスト6（合体条件4以上）
    const imajin = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p2", oppHost, imajin)
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: melt.instanceId })
    assert(s.players.p2.field.combinedBraves.length === 0, "相手の合体異魔神ブレイヴが破壊された")
    assert(s.players.p2.life === 4, `相手のライフが5→4になる（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.reserve === 11, `相手のライフのコアがリザーブへ（実際: ${s.players.p2.reserve}）`)

    const s2 = game("bs41-xx01-2d-nonimajin")
    const melt2 = putSpirit(s2, "p1", MELT, 3)
    const oppVanilla = putSpirit(s2, "p2", VANILLA, 1)
    const normalBrave = createInstance(BRAVE_SUMMON, s2.turn, 0)
    attachBrave(s2, "p2", oppVanilla, normalBrave)
    refreshLevelAsOverrides(s2)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: melt2.instanceId })
    assert(s2.players.p2.field.combinedBraves.length === 1, "非異魔神ブレイヴは破壊されない")
    assert(s2.players.p2.life === 5, "非異魔神だけではライフは減らない")
}

// ============================================================
// 3. BS41-069 ジャイアントヒーロー マーベラス
// ============================================================
console.log("=== 3a. BS41-069: 相手の無償召喚で召喚時より先に召喚＋手札のブレイヴだけ全破棄（Q6600） ===")
{
    const s = game("bs41-069-3a")
    s.players.p1.hand = [DRAW_SPIRIT, BRAVE_SUMMON, IMAJIN, VANILLA]
    s.players.p1.deck = [BRAVE_SUMMON, VANILLA, VANILLA] // 先頭にブレイヴ：マーベラスが先ならドローしたこのブレイヴは残る
    s.players.p2.hand = [MARVELOUS]
    resolveAction(s, "p1", null, { type: "summon", from: "hand", costFilter: { max: 5 } }, undefined)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === MARVELOUS), "マーベラスが手札から無償召喚された")
    assert(s.players.p1.trashCards.filter((id) => id === BRAVE_SUMMON || id === IMAJIN).length === 2, "元々手札にあったブレイヴ2枚が破棄された")
    assert(s.players.p1.hand.includes(VANILLA), "スピリットカードは破棄されない")
    assert(s.players.p1.hand.includes(BRAVE_SUMMON), "召喚時効果のドローはマーベラス解決後なので、引いたブレイヴは手札に残る（Q6600）")
}

console.log("=== 3b. BS41-069: 対話モードでも召喚時より先に召喚確認→解決する ===")
{
    const s = game("bs41-069-3b", true)
    s.players.p1.hand = [DRAW_SPIRIT, BRAVE_SUMMON, VANILLA]
    s.players.p1.deck = [IMAJIN, VANILLA]
    s.players.p2.hand = [MARVELOUS]
    resolveAction(s, "p1", null, { type: "summon", from: "hand", costFilter: { max: 5 } }, undefined)
    // まず p1 が召喚するカードと維持コアを選ぶ（DRAW_SPIRIT は hand[0]）
    while (s.pendingChoice?.pid === "p1") {
        const ch = s.pendingChoice
        if (ch.kind === "card") handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        else if (ch.kind === "option" && ch.options?.[0] !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: ch.options[0] })
        else break
    }
    // 次に p2 へマーベラスの召喚確認が（DRAW_SPIRIT の召喚時より前に）出る
    assert(s.pendingChoice?.pid === "p2", `対話モードでp2にマーベラスの召喚確認が出る（実際: ${s.pendingChoice?.pid}/${s.pendingChoice?.kind}）`)
    assert(s.players.p1.deck[0] === IMAJIN, "マーベラス召喚確認の時点でDRAW_SPIRITの召喚時ドローはまだ起きていない")
    drainChoices(s)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === MARVELOUS), "マーベラスが召喚された")
    assert(s.players.p1.trashCards.includes(BRAVE_SUMMON), "元の手札のブレイヴが破棄された")
    assert(s.players.p1.hand.includes(IMAJIN), "その後DRAW_SPIRITがドローしたIMAJINは手札に残る")
}

console.log("=== 3b2. BS41-069: 確認で止まった後も、相手側の「手札から召喚されたとき」が起きる ===")
{
    const s = game("bs41-069-3b2", true)
    putSpirit(s, "p1", "BS11-X05", 1) // 星魂が手札から召喚されたとき、デッキの上から1枚オープン
    s.players.p1.hand = ["BS12-033"] // コグマル（星魂・効果なし）
    s.players.p1.deck = [NEXUS, VANILLA]
    s.players.p2.hand = [MARVELOUS]
    resolveAction(s, "p1", null, { type: "summon", from: "hand", costFilter: { max: 5 } }, undefined)
    while (s.pendingChoice?.pid === "p1") {
        const ch = s.pendingChoice
        if (ch.kind === "card") handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        else if (ch.kind === "option" && ch.options?.[0] !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: ch.options[0] })
        else break
    }
    assert(s.pendingChoice?.pid === "p2", "マーベラスの召喚確認で止まる")
    drainChoices(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS12-033"), "コグマルが出ている")
    assert(s.players.p1.hand.includes(NEXUS), "「手札から召喚されたとき」でオープンしたネクサスが手札に加わる")
}

console.log("=== 3c. BS41-069: 軽減で0コストになった通常召喚・バースト召喚では誘発しない ===")
{
    const s = game("bs41-069-3c-paid")
    s.players.p1.hand = [VANILLA, "BS01-050"] // BS01-050 ビートビートル（コスト0の通常召喚）
    s.players.p2.hand = [MARVELOUS]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === MARVELOUS), "通常のコスト支払い召喚（0コスト支払い含む）ではマーベラスは出ない")

    // バースト効果での召喚では誘発しない（p1アタック→p2ライフ減少→p2のBS14-020バースト召喚）
    const s2 = game("bs41-069-3c-burst")
    const atk = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [MARVELOUS]
    s2.players.p2.trashCards = [DRAW_SPIRIT, DRAW_SPIRIT, DRAW_SPIRIT, DRAW_SPIRIT]
    placeBurst(s2, "p2", BURST_SPIRIT)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === BURST_SPIRIT), "バーストでスピリットが召喚された")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === MARVELOUS), "バースト召喚ではマーベラスは誘発しない")
}

console.log("=== 3d. BS41-069 Lv1-3: お互いバースト以外の無償召喚禁止、バースト召喚は許可／PX13-04はバーストも禁止 ===")
{
    const s = game("bs41-069-3d")
    putSpirit(s, "p2", MARVELOUS, 1)
    s.players.p1.hand = [VANILLA]
    s.players.p2.hand = [VANILLA]
    // 相手の効果無償召喚は不可
    resolveAction(s, "p1", null, { type: "summon", from: "hand" }, undefined)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "相手の無償召喚が禁止される")
    // 自分の効果無償召喚も不可（お互い）
    resolveAction(s, "p2", null, { type: "summon", from: "hand" }, undefined)
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "自分の無償召喚も禁止される")
    // バーストによる無償召喚は許可（burst:"allowed"）
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.trashCards = [DRAW_SPIRIT, DRAW_SPIRIT, DRAW_SPIRIT, DRAW_SPIRIT]
    placeBurst(s, "p2", BURST_SPIRIT)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BURST_SPIRIT), "マーベラスがいてもバースト召喚は許可される")

    // 対照：PX13-04（burst:"banned"）がいるとバースト召喚も禁止
    const s2 = game("bs41-069-3d-px13")
    putSpirit(s2, "p1", PX13_04, 1)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p2.trashCards = [DRAW_SPIRIT, DRAW_SPIRIT, DRAW_SPIRIT, DRAW_SPIRIT]
    placeBurst(s2, "p2", BURST_SPIRIT)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(!s2.players.p2.field.spirits.some((sp) => sp.cardId === BURST_SPIRIT), "PX13-04(burst:banned)はバースト召喚も禁止する")
}

// ============================================================
// 4. BS41-CP09 巨人大帝アレクサンダー（【大強襲：2】）
// ============================================================
console.log("=== 4a. BS41-CP09: 【大強襲：2】は2回まで回復＋5枚破棄、3回目は発動しない ===")
{
    const s = game("bs41-cp09-4a")
    const alex = putSpirit(s, "p1", ALEXANDER, 1) // Lv1
    putNexus(s, "p1", NEXUS)
    putNexus(s, "p1", NEXUS)
    putNexus(s, "p1", NEXUS)
    const deck0 = s.players.p2.deck.length
    handleAction(s, "p1", { type: "nextPhase" })

    // 1回目のアタック
    handleAction(s, "p1", { type: "attack", instanceId: alex.instanceId })
    assert(!alex.isRested, "1回目：ネクサス疲労で回復する")
    assert(s.players.p2.deck.length === deck0 - 5, "1回目：回復したので相手デッキ5枚破棄")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })

    // 2回目のアタック
    handleAction(s, "p1", { type: "attack", instanceId: alex.instanceId })
    assert(!alex.isRested, "2回目：ネクサス疲労で回復する")
    assert(s.players.p2.deck.length === deck0 - 10, "2回目：回復したので相手デッキさらに5枚破棄（計10枚）")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })

    // 3回目のアタック：ターンに2回までなので回復せず破棄もしない
    handleAction(s, "p1", { type: "attack", instanceId: alex.instanceId })
    assert(alex.isRested, "3回目：回数上限のため回復しない")
    assert(s.players.p2.deck.length === deck0 - 10, "3回目：デッキ破棄も起きない")
    assert(s.players.p1.field.nexuses.filter((n) => n.isRested).length === 2, "3つ目のネクサスは疲労しない")
}

console.log("=== 4b. BS41-CP09: ネクサスがないと不発／回復できない状態では5枚破棄しない ===")
{
    const s = game("bs41-cp09-4b-nonexus")
    const alex = putSpirit(s, "p1", ALEXANDER, 1)
    const deck0 = s.players.p2.deck.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: alex.instanceId })
    assert(alex.isRested, "ネクサスなしでは回復しない")
    assert(s.players.p2.deck.length === deck0, "ネクサスなしではデッキ破棄しない")

    // cantRefresh で回復できなかったときは「この効果で回復したとき」が不発
    const s2 = game("bs41-cp09-4b-cantrefresh")
    const alex2 = putSpirit(s2, "p1", ALEXANDER, 1)
    putNexus(s2, "p1", NEXUS)
    s2.timedEffects.push({
        content: [{ type: "cantRefresh" }],
        target: { kind: "instance", instanceId: alex2.instanceId },
        until: "turn",
        ownerPid: "p2",
    })
    const deck2 = s2.players.p2.deck.length
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: alex2.instanceId })
    assert(alex2.isRested, "cantRefreshのため回復しない")
    assert(s2.players.p2.deck.length === deck2, "回復できなかったため相手デッキ5枚破棄は不発")
}

console.log("=== 4c. BS41-CP09 Lv2アタック時: 最もコストの高い相手のスピリット/アルティメット1体を破壊 ===")
{
    const s = game("bs41-cp09-4c")
    const alex = putSpirit(s, "p1", ALEXANDER, 4) // Lv2
    putSpirit(s, "p2", VANILLA, 1) // コスト1
    const ult = createInstance(ULTIMATE, s.turn, 1) // コスト4
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: alex.instanceId })
    assert(s.players.p2.field.ultimates.length === 0, "最高コストの相手アルティメットが破壊された")
    assert(s.players.p2.field.spirits.length === 1, "低コストのスピリットは残る")
}

console.log("=== 4d. BS41-CP09: kyoshuAlternativePayGrant が【大強襲】にも効く（Q7115） ===")
{
    const s = game("bs41-cp09-4d")
    const alex = putSpirit(s, "p1", ALEXANDER, 1)
    putSpirit(s, "p1", ALT_PAY, 3) // BS32-051 Lv2（トラッシュのネクサス手札回収で強襲代替）
    s.players.p1.trashCards = [NEXUS]
    const deck0 = s.players.p2.deck.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: alex.instanceId })
    assert(!alex.isRested, "代替支払いで【大強襲】が発動し回復する（Q7115）")
    assert(s.players.p1.hand.includes(NEXUS), "トラッシュのネクサスが手札に戻った")
    assert(s.players.p2.deck.length === deck0 - 5, "回復したので相手デッキ5枚破棄")
}

console.log("=== 4e. BS41-CP09: 【大強襲】は【強襲】として扱われない（BS09-043で破壊されない） ===")
{
    const s = game("bs41-cp09-4e")
    const alex = putSpirit(s, "p2", ALEXANDER, 1)
    assert(spiritHasKeyword(s, "p2", alex, "daikyoshu"), "daikyoshuを持つ")
    assert(!spiritHasKeyword(s, "p2", alex, "kyoshu"), "kyoshuには含まれない")
    s.players.p1.hand = [KYOSHU_KILLER]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === alex.instanceId), "【強襲】対象破壊のBS09-043で破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part1899）")
