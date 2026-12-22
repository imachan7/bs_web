// smoke パート1471（BS34 u22：N1① AuraCounter ownSymbolColors・N1② ownSpiritSymbolColors＋bindCount・N1③ eachOwnSymbolColor・N10 手札/トラッシュ アタック終了時誘発）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import { effectiveBp } from "../../shared/rules"
import type { GameState, PlayerId } from "./helpers"

const RYUZEN = "BS34-009" // 大家老リュウゼン（赤・家臣・コスト8）
const ZEKS_ZERO = "BS34-016" // 天魔王ゴッド・ゼクス -零ノ型-（紫・コスト4）
const SAIBORG = "BS34-033" // 犀ボーグ（白・コスト3）
const ZEKS_HA = "BS34-XX02" // 天魔王ゴッド・ゼクス -破ノ型-（6色・コスト10・シンボル赤白）
const ZEKS_ORIG = "SD32-X02" // 天魔王ゴッド・ゼクス（6色・コスト8・シンボル白）
const GYUMONJI = "BS32-X01" // 戦国覇王ギュウモンジ（赤・主君・コスト8）
const SHIMON = "BS32-014" // 幻術師シモン（紫・家臣・コスト5）
const SAMAYOU = "SD32-001" // さまよう甲冑（紫・白としても扱う・シンボル紫）
const ROKUTENJO = "SD32-006" // 朱に染まる六天城（赤・ネクサス）
const ULTIMATE_RED = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const ULTIMATE_BLUE = "BS25-062" // アルティメット・ガラドルグ（青・アルティメット）
const BLUE_SPIRIT = "BS25-044" // ゲッコ・ゴレム（青・スピリット・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RYUZEN).name === "大家老リュウゼン" && getCard(RYUZEN).type === "spirit", "RYUZENは大家老リュウゼン")
    assert(getCard(ZEKS_ZERO).name === "天魔王ゴッド・ゼクス -零ノ型-" && getCard(ZEKS_ZERO).type === "spirit", "ZEKS_ZEROは天魔王ゴッド・ゼクス -零ノ型-")
    assert(getCard(SAIBORG).name === "犀ボーグ" && getCard(SAIBORG).type === "spirit", "SAIBORGは犀ボーグ")
    assert(getCard(ZEKS_HA).name === "天魔王ゴッド・ゼクス -破ノ型-" && getCard(ZEKS_HA).type === "spirit", "ZEKS_HAは天魔王ゴッド・ゼクス -破ノ型-")
    assert(getCard(ZEKS_ORIG).name === "天魔王ゴッド・ゼクス" && getCard(ZEKS_ORIG).type === "spirit", "ZEKS_ORIGは天魔王ゴッド・ゼクス")
    assert(getCard(GYUMONJI).name === "戦国覇王ギュウモンジ" && getCard(GYUMONJI).family.includes("主君"), "GYUMONJIは主君")
    assert(getCard(SHIMON).name === "幻術師シモン" && getCard(SHIMON).family.includes("家臣"), "SHIMONは家臣")
    assert(getCard(BLUE_SPIRIT).name === "ゲッコ・ゴレム" && getCard(BLUE_SPIRIT).colors[0] === "blue", "BLUE_SPIRITは青スピリット")
    assert(getCard(ULTIMATE_BLUE).name === "アルティメット・ガラドルグ" && getCard(ULTIMATE_BLUE).type === "ultimate", "ULTIMATE_BLUEは青アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    const zone = t === "ultimate" ? s.players[pid].field.ultimates : t === "nexus" ? s.players[pid].field.nexuses : s.players[pid].field.spirits
    zone.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N1① 動く場面/動かない場面: 犀ボーグ BP加算 ===")
{
    const s = game("n1-bp")
    const sai = put(s, "p1", SAIBORG, 1) // Lv1 BP2000、白/赤扱いだが1シンボル＝1色
    put(s, "p1", ULTIMATE_RED, 3) // 究極シンボルは色数に数えない
    assert(effectiveBp(s, "p1", sai) === 4000, `動かない: 1色＋究極シンボルでBP4000（実際=${effectiveBp(s, "p1", sai)}）`)

    put(s, "p1", ROKUTENJO, 1) // 赤ネクサス追加 → 白＋赤の2色
    assert(effectiveBp(s, "p1", sai) === 6000, `動く: 2色でBP6000（実際=${effectiveBp(s, "p1", sai)}）`)
}

console.log("=== 2. N1② 動く場面: 大家老リュウゼン bindCount（破壊＆ドロー同数・系統絞り） ===")
{
    const s = game("n1-ryuzen-pass")
    put(s, "p1", RYUZEN, 2) // Lv2、赤シンボル（家臣）
    const gyu = put(s, "p1", GYUMONJI, 1) // 主君・赤シンボル
    put(s, "p1", SHIMON, 1) // 家臣・紫シンボル → 主君/家臣は赤＋紫の2色
    put(s, "p1", SAIBORG, 1) // 白/赤シンボルだが主君/家臣でない → 数えない
    put(s, "p1", BLUE_SPIRIT, 1) // 青シンボルだが主君/家臣でない → 数えない
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.players.p1.hand = []
    handleAction(s, "p1", { type: "attack", instanceId: gyu.instanceId })
    assert(s.players.p2.field.spirits.length === 1, `主君/家臣2色で相手2体破壊→残り1体（実際=${s.players.p2.field.spirits.length}）`)
    assert(s.players.p1.hand.length === 2, `破壊と同数の2枚ドロー（実際=${s.players.p1.hand.length}）`)
}

console.log("=== 3. N1② 動かない場面: 大家老リュウゼン アルティメットのアタックでは発揮しない ===")
{
    const s = game("n1-ryuzen-fail")
    put(s, "p1", RYUZEN, 2)
    const ult = put(s, "p1", ULTIMATE_BLUE, 3)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.players.p1.hand = []
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(s.players.p2.field.spirits.length === 1, "アルティメットのアタックでは破壊しない")
    assert(s.players.p1.hand.length === 0, "アルティメットのアタックではドローしない")
}

console.log("=== 4. N1③ 動く場面: 天魔王ゴッド・ゼクス -破ノ型- 六天連鎖（Q5756） ===")
{
    const s = game("n1-zeks-ha-pass")
    const zeks = put(s, "p1", ZEKS_HA, 1) // 赤・白の2シンボル
    s.players.p1.soulCore = { zone: "instance", instanceId: zeks.instanceId }
    put(s, "p1", SAMAYOU, 1) // 紫（/白）シンボル → 紫
    const blueAlly = put(s, "p1", BLUE_SPIRIT, 1) // 青シンボル
    s.timedEffects.push({ content: [{ type: "color", color: "green" }], target: { kind: "instance", instanceId: blueAlly.instanceId }, until: "turn", ownerPid: "p1" }) // 緑としても扱う
    put(s, "p1", BLUE_SPIRIT, 1) // もう1つの青シンボル（赤・白・紫・緑・青でQ5756）
    // 相手側に「緑としても扱う青スピリット」と「青アルティメット」（Q5756）
    const oppSp = put(s, "p2", BLUE_SPIRIT, 1)
    s.timedEffects.push({ content: [{ type: "color", color: "green" }], target: { kind: "instance", instanceId: oppSp.instanceId }, until: "turn", ownerPid: "p2" })
    put(s, "p2", ULTIMATE_BLUE, 3)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zeks.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "Q5756: 緑としても扱う青スピリットが破壊される")
    assert(s.players.p2.field.ultimates.length === 0, "Q5756: 青アルティメットも同時に破壊される")
}

console.log("=== 5. N1③ 動かない場面: ソウルコアなし・3色以下では六天連鎖が発揮しない ===")
{
    const s = game("n1-zeks-ha-fail")
    const zeks = put(s, "p1", ZEKS_HA, 1) // ソウルコアなし、赤・白の2色
    put(s, "p1", SAMAYOU, 1) // 紫 → 計3色
    put(s, "p2", BLUE_SPIRIT, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zeks.instanceId })
    assert(s.players.p2.field.spirits.length === 1, "3色以下・ソウルコアなしでは破壊しない")
}

console.log("=== 6. N10 動く場面: 手札/トラッシュからのアタック終了時召喚（1回1枚） ===")
{
    const s = game("n10-pass", true)
    const orig = put(s, "p1", ZEKS_ORIG, 2)
    s.players.p1.hand = [ZEKS_HA]
    s.players.p1.trashCards = [ZEKS_HA]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: orig.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.pendingChoice?.handFreeSummon?.cardId === ZEKS_HA, "アタック終了時に破ノ型の召喚確認が出る")
    assert(s.pendingChoice?.handFreeSummon?.zone === "hand", "最初は手札から確認")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    handleAction(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" })
    assert(s.pendingChoice === null, "1枚召喚したら残りのトラッシュ確認は閉じる")
    assert(s.players.p1.hand.includes(ZEKS_ORIG), "アタックした天魔王ゴッド・ゼクスが手札に戻る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZEKS_HA), "破ノ型が場に召喚される")
    assert(s.players.p1.trashCards.includes(ZEKS_HA), "トラッシュの2枚目は召喚されず残る")
}

console.log("=== 7. N10 トラッシュからの召喚確認 ===")
{
    const s = game("n10-trash-pass", true)
    const orig = put(s, "p1", ZEKS_ORIG, 2)
    s.players.p1.hand = []
    s.players.p1.trashCards = [ZEKS_HA]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: orig.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.pendingChoice?.handFreeSummon?.zone === "trash", "トラッシュから召喚確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    handleAction(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZEKS_HA), "トラッシュから破ノ型が召喚される")
}

console.log("=== 8. N10 動かない場面: アタッカーが場を離れた／同名完全一致でない ===")
{
    // (a) アタッカーがバトルのBP比較で破壊された（別の天魔王ゴッド・ゼクスが場にいても発揮しない）
    const s1 = game("n10-fail-left", true)
    const orig1 = put(s1, "p1", ZEKS_ORIG, 1) // Lv1 BP7000
    put(s1, "p1", ZEKS_ORIG, 1) // 別の同名
    const bigOpp = put(s1, "p2", ZEKS_HA, 3) // Lv3 BP20000
    s1.players.p1.hand = [ZEKS_HA]
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: orig1.instanceId })
    declareBlock(s1, "p2", bigOpp.instanceId)
    handleAction(s1, "p1", { type: "pass" })
    handleAction(s1, "p2", { type: "pass" })
    assert(s1.pendingChoice === null, "アタッカーが破壊されたら別の同名がいても発揮しない")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === ZEKS_HA), "破ノ型は召喚されない")

    // (b) カード名完全一致でない「天魔王ゴッド・ゼクス -零ノ型-」のアタック
    const s2 = game("n10-fail-name", true)
    const zero = put(s2, "p1", ZEKS_ZERO, 1)
    s2.players.p1.hand = [ZEKS_HA]
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: zero.instanceId })
    takeLifeAndResolve(s2, "p2")
    assert(s2.pendingChoice === null, "カード名が完全一致しないスピリットのアタック終了時は発揮しない")
}

console.log("=== 9. 016 零ノ型 召喚時＋六天連鎖（既存部品） ===")
{
    const s = game("zero-pass")
    put(s, "p1", ROKUTENJO, 1) // 赤
    const oppRested = put(s, "p2", VANILLA, 1)
    oppRested.isRested = true
    s.players.p1.hand = [ZEKS_ZERO]
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === 1, "召喚時で1枚ドロー")
    assert(s.players.p2.field.spirits.length === 0, "紫＋赤の2色で疲労相手1体を破壊")
}

console.log("すべてのチェックに合格しました 🎉（part1471）")
