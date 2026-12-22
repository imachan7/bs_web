// smoke パート1779（効果文とデータの食い違い修正：exact-card-name / once-scope-name / ultimate-target）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instColors } from "../../shared/rules"

const SANZO = "BS08-053" // 三蔵法師サンゾー（青・コスト6）
const MONGOKU = "BS04-062" // 猿人モンゴクウ（青・コスト2）
const MONGOKU_ALT = "BS10-056" // 蒼天大聖モンゴクウ（トラッシュでは[猿人モンゴクウ]としても扱う）
const LUNATECH_SUP = "BS12-027" // Lv2相手ターンに[月光神龍ルナテック・ストライクヴルム]を紫/緑としても扱う
const LUNATECH = "BS12-X04" // 月光神龍ルナテック・ストライクヴルム（白・コスト7）
const GINROKAKU = "BS16-011" // 銀狼角（紫・コスト2・召喚時[金狐角]を召喚）
const KINKOKAKU = "BS16-012" // 金狐角（紫・コスト2・召喚時[銀狼角]を召喚）
const ZENKI = "BS34-010" // 前鬼（紫・コスト1・[後鬼]召喚時にトラッシュから召喚）
const GOKI = "BS34-019" // 後鬼（紫・コスト10）
const PB13_04 = "PB13-04" // 自身破壊で手札の[超神星龍ジークヴルム・ノヴァ]を召喚
const NOVA = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（赤・コスト8）
const PIUS = "BS36-008" // 五賢龍帝ピウス（赤/白・コスト8・転召なし）
const TENKU = "BS17-062" // 彷徨う天空寺院（コスト8以上召喚時・ターンに1回・同名制限）
const FOREST = "BS17-070" // 密林の秘境都市（Lv2アタックステップ・ターンに1回・同名制限）
const HOKORA = "BS23-072" // 戒めの天空の祠（Lv2メイン起動・ターンに1回・同名制限）
const KNIGHT_DRAGON = "P060" // ナイト・ドラゴン（Lv2ライフ減少後バースト発動後・ターンに1回・同名制限）
const ZANKI = "BS31-023" // 式鬼神ザンキ（Lv2アタック時・相手のスピリット/アルティメット/ネクサスのコア1個をリザーブへ）
const KIRA = "BS34-046" // 戦国姫 綺羅＆沙羅（Lv2アタック時・相手のスピリット/アルティメット1体をBP-5000しBP0なら破壊）
const DORAT = "BS20-046" // ドラットフィッシュ（青・異合）
const BURST_LIFE = "BS15-076" // 妖華吸血爪（バースト：自分のライフ減少後）
const MAGIC_FLASH = "BS01-122" // フレイムテンペスト（赤・フラッシュマジック）
const NEXUS_RED = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const U_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const U_BONE = "BS29-044" // アルティメット・ボーン・トプス（紫・アルティメット・Lv3 BP5000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SANZO).type === "spirit" && getCard(SANZO).effect.includes("[猿人モンゴクウ]"), "SANZO確認")
    assert(getCard(MONGOKU).name === "猿人モンゴクウ" && getCard(MONGOKU_ALT).name === "蒼天大聖モンゴクウ", "モンゴクウ系確認")
    assert(getCard(LUNATECH_SUP).type === "spirit" && getCard(LUNATECH).name === "月光神龍ルナテック・ストライクヴルム", "ルナテック確認")
    assert(getCard(GINROKAKU).name === "銀狼角" && getCard(KINKOKAKU).name === "金狐角", "銀狼角/金狐角確認")
    assert(getCard(ZENKI).name === "前鬼" && getCard(GOKI).name === "後鬼", "前鬼/後鬼確認")
    assert(getCard(PB13_04).type === "spirit" && getCard(NOVA).name === "超神星龍ジークヴルム・ノヴァ" && getCard(NOVA).cost === 8, "PB13-04/ノヴァ確認")
    assert(getCard(TENKU).name === "彷徨う天空寺院" && getCard(FOREST).name === "密林の秘境都市" && getCard(HOKORA).name === "戒めの天空の祠", "ネクサス3種確認")
    assert(getCard(KNIGHT_DRAGON).name === "ナイト・ドラゴン" && getCard(BURST_LIFE).effect.includes("自分のライフ減少後"), "P060/バースト確認")
    assert(getCard(ZANKI).name === "式鬼神ザンキ" && getCard(KIRA).name === "戦国姫 綺羅＆沙羅", "ザンキ/綺羅確認")
    assert(getCard(DORAT).family.includes("異合") && getCard(U_DRAG).type === "ultimate" && getCard(U_BONE).type === "ultimate", "異合/アルティメット確認")
}

function game(seed: string, phase: "main" | "attack" = "main", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = phase
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function drain(s: GameState): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice as { pid: PlayerId; options?: string[]; cardIndices?: number[]; candidates?: string[]; burstActivate?: unknown }
        if (pc.burstActivate !== undefined) act(s, pc.pid, { type: "resolveChoice", option: "発動する" })
        else if (pc.options?.includes("発動する")) act(s, pc.pid, { type: "resolveChoice", option: "発動する" })
        else if (pc.options?.includes("召喚する")) act(s, pc.pid, { type: "resolveChoice", option: "召喚する" })
        else if (pc.options?.includes("はい")) act(s, pc.pid, { type: "resolveChoice", option: "はい" })
        else if (pc.cardIndices?.[0] !== undefined) act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] })
        else if (pc.candidates?.[0] !== undefined) act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] })
        else act(s, pc.pid, { type: "resolveChoice" })
    }
}

console.log("=== 1. exact-card-name: BS08-053 は[猿人モンゴクウ]完全一致と trashNameAs を回収し、別名は回収しない ===")
{
    const s = game("exact-bs08-053")
    put(s, "p1", VANILLA, 1) // 転召元
    s.players.p1.hand = [SANZO]
    s.players.p1.trashCards = [MONGOKU, VANILLA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "BS08-053 召喚")
    drain(s)
    assert(s.players.p1.hand.includes(MONGOKU), "BS08-053: 猿人モンゴクウを回収")
    assert(!s.players.p1.hand.includes(VANILLA), "BS08-053: 無関係なカードは回収しない")

    const s2 = game("exact-bs08-053-alt")
    put(s2, "p1", VANILLA, 1) // 転召元
    s2.players.p1.hand = [SANZO]
    s2.players.p1.trashCards = [MONGOKU_ALT]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "BS08-053 召喚(別名)")
    drain(s2)
    assert(s2.players.p1.hand.includes(MONGOKU_ALT), "BS08-053: trashNameAs の蒼天大聖モンゴクウも完全一致で回収")
}

console.log("=== 2. exact-card-name: BS12-027 は相手ターンLv2で[月光神龍ルナテック・ストライクヴルム]のみ紫/緑を追加 ===")
{
    const s = game("exact-bs12-027")
    s.turnPlayer = "p2"
    put(s, "p1", LUNATECH_SUP, 3) // Lv2
    const luna = put(s, "p1", LUNATECH, 1)
    const other = put(s, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s)
    const lunaColors = instColors(luna)
    const otherColors = instColors(other)
    assert(lunaColors.includes("purple") && lunaColors.includes("green"), "BS12-027: ルナテックに紫/緑が付く")
    assert(!otherColors.includes("purple") && !otherColors.includes("green"), "BS12-027: 他のスピリットには付かない")
}

console.log("=== 3. exact-card-name: BS16-011 / BS16-012 はトラッシュの[金狐角]/[銀狼角]を完全一致で召喚 ===")
{
    const s = game("exact-bs16-011")
    s.players.p1.hand = [GINROKAKU]
    s.players.p1.trashCards = [KINKOKAKU]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "銀狼角 召喚")
    drain(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KINKOKAKU), "銀狼角の召喚時で金狐角を召喚")

    const s2 = game("exact-bs16-012")
    s2.players.p1.hand = [KINKOKAKU]
    s2.players.p1.trashCards = [GINROKAKU]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "金狐角 召喚")
    drain(s2)
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === GINROKAKU), "金狐角の召喚時で銀狼角を召喚")
}

console.log("=== 4. exact-card-name: BS34-010(前鬼) は[後鬼]召喚時にのみトラッシュから召喚される ===")
{
    const s = game("exact-bs34-010-hit")
    s.players.p1.trashCards = [ZENKI]
    s.players.p1.hand = [GOKI]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "後鬼 召喚")
    drain(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZENKI), "後鬼召喚で前鬼がトラッシュから召喚される")

    const s2 = game("exact-bs34-010-miss")
    s2.players.p1.trashCards = [ZENKI]
    s2.players.p1.hand = [VANILLA]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "無関係スピリット召喚")
    drain(s2)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === ZENKI), "別名スピリット召喚では前鬼は出ない")
}

console.log("=== 5. exact-card-name: PB13-04 は自身破壊で手札の[超神星龍ジークヴルム・ノヴァ]を召喚 ===")
{
    const s = game("exact-pb13-04", "attack")
    const atk = put(s, "p1", VANILLA, 1)
    const src = put(s, "p1", PB13_04, 1)
    s.players.p1.hand = [NOVA]
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(act(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: src.instanceId, effectId: "PB13-04-e1" }) === null, "PB13-04-e1 起動")
    drain(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === NOVA), "PB13-04: 超神星龍ジークヴルム・ノヴァを召喚")
}

console.log("=== 6. once-scope-name: BS17-062(彷徨う天空寺院) 2枚並べても同名ターンに1回のみ ===")
{
    // 1回目で1枚目を使ったら、同じターンの2回目召喚で2枚目は使えない
    const s = game("once-bs17-062-seq")
    const n1 = put(s, "p1", TENKU, 0)
    const n2 = put(s, "p1", TENKU, 0)
    s.players.p1.hand = [PIUS, PIUS]
    assert(act(s, "p1", { type: "summon", handIndex: 0, shinsokuAssistInstanceIds: [n1.instanceId] }) === null, "BS17-062: 1枚目の肩代わり召喚は成功")
    assert(n1.isRested, "BS17-062: 1枚目が疲労")
    const err2 = act(s, "p1", { type: "summon", handIndex: 0, shinsokuAssistInstanceIds: [n2.instanceId] })
    assert(err2 !== null && !n2.isRested, "BS17-062: 同一ターン内の2枚目肩代わりは同名ターン1回制限で拒否される")

    // 1回の召喚で2枚同時指定も拒否される
    const s2 = game("once-bs17-062-both")
    const a1 = put(s2, "p1", TENKU, 0)
    const a2 = put(s2, "p1", TENKU, 0)
    s2.players.p1.hand = [PIUS]
    const errBoth = act(s2, "p1", { type: "summon", handIndex: 0, shinsokuAssistInstanceIds: [a1.instanceId, a2.instanceId] })
    assert(errBoth !== null, "BS17-062: 1回の召喚で同名2枚の同時指定も拒否される")
}

console.log("=== 7. once-scope-name: BS17-070(密林の秘境都市) Lv2を2枚並べてもマジック使用時のドローは1枚 ===")
{
    const s = game("once-bs17-070", "attack")
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p1", FOREST, 2) // Lv2
    put(s, "p1", FOREST, 2) // Lv2（2枚目）
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MAGIC_FLASH]
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(act(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    const deckBefore = s.players.p1.deck.length
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "マジック使用")
    drain(s)
    assert(deckBefore - s.players.p1.deck.length === 1, `BS17-070: 2枚あっても同名ターン1回でドローは1枚のみ（実際=${deckBefore - s.players.p1.deck.length}）`)
}

console.log("=== 8. once-scope-name: BS23-072(戒めの天空の祠) Lv2を2枚並べても起動は同名ターンに1回のみ ===")
{
    const s = game("once-bs23-072", "main")
    const h1 = put(s, "p1", HOKORA, 5) // Lv2
    const h2 = put(s, "p1", HOKORA, 5) // Lv2（2枚目）
    put(s, "p1", DORAT, 1) // 異合
    put(s, "p2", VANILLA, 1) // 相手スピリット
    assert(act(s, "p1", { type: "activateAbility", instanceId: h1.instanceId, effectId: "BS23-072-e3" }) === null, "BS23-072: 1枚目の起動は成功")
    drain(s)
    const err2 = act(s, "p1", { type: "activateAbility", instanceId: h2.instanceId, effectId: "BS23-072-e3" })
    assert(err2 !== null, "BS23-072: 2枚目の起動は同名ターン1回制限で拒否される")
}

console.log("=== 9. once-scope-name: P060(ナイト・ドラゴン) Lv2を2体並べてもライフ回復は1個のみ ===")
{
    const s = game("once-p060", "attack")
    s.turnPlayer = "p2"
    s.players.p1.reserve = 5
    put(s, "p1", KNIGHT_DRAGON, 3) // Lv2
    put(s, "p1", KNIGHT_DRAGON, 3) // Lv2（2体目）
    placeBurst(s, "p1", BURST_LIFE)
    const atk = put(s, "p2", VANILLA, 1)
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
    assert(act(s, "p1", { type: "pass" }) === null && act(s, "p2", { type: "pass" }) === null, "フラッシュ終了")
    assert(act(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    drain(s)
    // ライフ5→4（被弾）→5（P060の回復1回分のみ。2体分なら6になってしまう）
    assert(s.players.p1.life === 5, `P060: 2体いても同名ターン1回でライフは5止まり（実際=${s.players.p1.life}）`)
}

console.log("=== 10. ultimate-target: BS31-023(式鬼神ザンキ) Lv2アタック時で相手アルティメット/ネクサスからコア除去しドロー ===")
{
    // アルティメット対象
    const s = game("ult-bs31-023-u", "attack")
    const zanki = put(s, "p1", ZANKI, 3) // Lv2
    const oppU = put(s, "p2", U_DRAG, 3)
    const deckBefore = s.players.p1.deck.length
    assert(act(s, "p1", { type: "attack", instanceId: zanki.instanceId }) === null, "ザンキ アタック(アルティメット)")
    drain(s)
    assert(oppU.cores === 2, `BS31-023: 相手アルティメットのコアが3→2に減る（実際=${oppU.cores}）`)
    assert(deckBefore - s.players.p1.deck.length === 1, "BS31-023: アルティメットから除去して1枚ドロー")

    // ネクサス対象（from:["field","nexus"] の後方互換確認）
    const s2 = game("ult-bs31-023-n", "attack")
    const zanki2 = put(s2, "p1", ZANKI, 3) // Lv2
    const oppN = put(s2, "p2", NEXUS_RED, 1)
    const deckBefore2 = s2.players.p1.deck.length
    assert(act(s2, "p1", { type: "attack", instanceId: zanki2.instanceId }) === null, "ザンキ アタック(ネクサス)")
    drain(s2)
    assert(oppN.cores === 0, `BS31-023: 相手ネクサスのコアが1→0に減る（実際=${oppN.cores}）`)
    assert(deckBefore2 - s2.players.p1.deck.length === 1, "BS31-023: ネクサスから除去して1枚ドロー")
}

console.log("=== 11. ultimate-target: BS34-046(戦国姫 綺羅＆沙羅) Lv2アタック時でBP5000の相手アルティメットをBP0破壊 ===")
{
    const s = game("ult-bs34-046", "attack")
    const kira = put(s, "p1", KIRA, 3) // Lv2
    const oppU = put(s, "p2", U_BONE, 1) // Lv3 BP5000
    assert(act(s, "p1", { type: "attack", instanceId: kira.instanceId }) === null, "綺羅＆沙羅 アタック")
    drain(s)
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppU.instanceId), "BS34-046: BP-5000でBP0になった相手アルティメットが破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part1779）")
