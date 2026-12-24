// smoke パート1938（BS42 u18: BS42-XX02 道化神ポルック＆カスター — voidCoreEffectRepeat）
import {
    assert,
    createGame,
    createInstance,
    destroyTargetsBatch,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import { currentLevel } from "../../shared/rules"
import { fireFieldEventTriggers } from "../../server/src/logic/fieldEventTriggers"
import type { CardInstance, EffectAction, GameAction, GameState } from "../../server/src/type"

const POLLUX = "BS42-XX02" // 道化神ポルック＆カスター（Lv1:1 / Lv2:3 / Lv3:5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const APEWHIP = "BS01-061" // エイプウィップ（緑・召喚時ボイド+1→リザーブ）
const STAG = "BS01-066" // スタッグローブ（緑・Lv2アタック時ボイド+1→他スピリット1体）
const GATHER = "BS01-136" // ギャザーフォース（緑マジック・メインボイド+1→リザーブ）
const HAGURU = "BS31-077" // ハグルガマ（緑ブレイヴ・召喚時ボイド+1→リザーブ）
const FRUIT = "BS01-107" // 命の果実（緑ネクサス・Lv2ライフ減少時ボイド+1→リザーブ）
const WOLF_U = "BS28-058" // 雷極天サンダー・ウルフ（緑アルティメット・召喚時ボイド+2→リザーブ）
const UNDINE = "BS01-082" // ウル・ディーネ（白スピリット・アタック時ボイド+1→リザーブ）
const NIO_WALL = "BS14-101" // 仁王壁（緑マジック・バースト破壊後ボイド+1→リザーブ）
const NEXUS_OPT = "BS24-090" // 緑ネクサス（Lv1-2 ターンに1回：アルティメット召喚時ボイド+1→リザーブ）
const DACCHONO = "BS02-032" // ダッチョーノ（緑スピリット・破壊時ボイド+2→リザーブ）
const NINKOU = "BS31-029" // 風魔ニンコウチョウ（緑・忍風・召喚時相手1体疲労＋ソウルコア支払いでボイド+1→自身）
const STORM = "BS34-077" // 忍風ストーム（緑マジック・フラッシュ相手1体疲労→忍風回復＋ソウルコア支払いでボイド+1→リザーブ）
const KANABOON = "BS24-025" // カナブーン（緑・召喚時ボイド+1＋【連鎖：黄】相手1体ブロック不可）
const YELLOW_SP = "BS25-039" // カリュドーン（黄スピリット・黄シンボル供給用）
const MISTRAL = "SD35-X01" // 卯の十二神皇ミストラル・ビット（緑・【封印時】Lv2【跳躍】アタック時）

function inst(cardId: string, cores: number): CardInstance {
    return createInstance(cardId, 1, cores)
}

function setup(tag: string, interactive = true): GameState {
    const s = createGame(`1938-${tag}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.spirits = []
    s.players.p2.field.ultimates = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function chooseConfirm(s: GameState, pid: "p1" | "p2", confirm: boolean): void {
    assert(
        s.pendingChoice?.kind === "option" && s.pendingChoice.pid === pid,
        `option待ちのはず: ${JSON.stringify(s.pendingChoice && { kind: s.pendingChoice.kind, pid: s.pendingChoice.pid, prompt: s.pendingChoice.prompt })}`,
    )
    const act: GameAction = confirm
        ? { type: "resolveChoice", option: s.pendingChoice!.options![0]! }
        : { type: "resolveChoice" }
    assert(handleAction(s, pid, act) === null, "option応答に成功")
}

function chooseTarget(s: GameState, pid: "p1" | "p2", targetId: string): void {
    assert(
        s.pendingChoice?.kind === "target" && s.pendingChoice.pid === pid,
        `target待ちのはず: ${JSON.stringify(s.pendingChoice && { kind: s.pendingChoice.kind, pid: s.pendingChoice.pid, prompt: s.pendingChoice.prompt })}`,
    )
    assert(handleAction(s, pid, { type: "resolveChoice", instanceId: targetId } as GameAction) === null, "target選択に成功")
}

// ── 1. BS42-XX02-e1（召喚時：手札すべて破棄→相手手札枚数ドロー / Q6830）──
console.log("=== 1. BS42-XX02-e1 召喚時効果 ===")
assert(getCard(POLLUX).name === "道化神ポルック＆カスター", "カードデータの読み込み")
{
    const s = setup("e1-accept")
    s.players.p1.hand = [POLLUX, VANILLA, VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "召喚できる")
    chooseConfirm(s, "p1", true)
    let guard = 0
    while (s.pendingChoice?.kind === "card" && guard++ < 5) {
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 } as GameAction) === null, "破棄カード選択")
    }
    assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "手札2枚すべてが破棄される")
    assert(s.players.p1.hand.length === 4, "相手手札と同じ4枚ドローする")
    assert(s.players.p1.deck.length === deckBefore - 4, "デッキから4枚減る")
    assert(s.pendingChoice === null, "選択終了")
}
{
    const s = setup("e1-decline")
    s.players.p1.hand = [POLLUX, VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "召喚できる")
    chooseConfirm(s, "p1", false)
    assert(s.players.p1.hand.length === 1, "辞退すれば手札は残る")
    assert(s.players.p1.deck.length === deckBefore, "辞退すればドローしない")
}
{
    // Q6830: 手札0枚では発揮できない
    const s = setup("e1-zero-hand")
    s.players.p1.hand = [POLLUX]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "召喚できる")
    assert(s.pendingChoice === null, "手札0枚なので確認すら出ない")
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === deckBefore, "ドローしない")
}

// ── 2. BS42-XX02-e2 基本（緑スピリット召喚時：受け入れ / 辞退 / Lv1 / 2体重複不可）──
console.log("=== 2. BS42-XX02-e2 基本・重複不可・Lv条件 ===")
{
    const s = setup("e2-accept")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.hand = [APEWHIP]
    refreshLevelAsOverrides(s)
    // コスト4、軽減1（緑1なので支払い3）＋召喚コア1 = 4消費。1回目+1=17、2回目+1=18
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "エイプウィップ召喚")
    assert(s.players.p1.reserve === 17, "1回目解決直後は+1のみ")
    chooseConfirm(s, "p1", true)
    assert(s.players.p1.reserve === 18, "2回目発揮でさらに+1")
    assert(s.pendingChoice === null, "3回目の確認は出ない（無限連鎖しない）")
}
{
    const s = setup("e2-decline")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.hand = [APEWHIP]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "エイプウィップ召喚")
    chooseConfirm(s, "p1", false)
    assert(s.players.p1.reserve === 17, "辞退すれば+1のまま")
    assert(s.pendingChoice === null, "選択終了")
}
{
    // Lv1（コア2個）では発動しない
    const s = setup("e2-lv1")
    s.players.p1.field.spirits = [inst(POLLUX, 2)]
    s.players.p1.hand = [APEWHIP]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "召喚できる")
    assert(s.pendingChoice === null, "Lv1では繰り返し確認が出ない")
    assert(s.players.p1.reserve === 17, "ボイド+1のみ")
}
{
    // 〔重複不可〕: 2体いても1回だけ
    const s = setup("e2-nostack")
    s.players.p1.field.spirits = [inst(POLLUX, 3), inst(POLLUX, 3)]
    s.players.p1.hand = [APEWHIP]
    refreshLevelAsOverrides(s)
    // コスト4、軽減1（緑1まで軽減なので支払い3）＋召喚コア1 = 4消費。1回目+1=17、2回目+1=18
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "召喚できる")
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "2体いても追加の確認は出ない")
    assert(s.players.p1.reserve === 18, "合計+2のみ")
}

// ── 3. 各カード種別（マジック / ブレイヴ / ネクサス / アルティメット）と対象外（白・相手ターン）──
console.log("=== 3. マジック・ブレイヴ・ネクサス・アルティメット・対象外 ===")
{
    // 緑マジック（ギャザーフォース: コスト3 軽減1 → 支払い2、ボイド+1×2）
    const s = setup("magic")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.hand = [GATHER]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" } as GameAction) === null, "マジック使用")
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "選択終了")
    assert(s.players.p1.reserve === 20, "支払い2・ボイド+2でリザーブ20")
}
{
    // 緑ブレイヴ（ハグルガマ: コスト3 軽減2 緑1 → 支払い2＋召喚コア1=3消費、ボイド+1×2）
    const s = setup("brave")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.hand = [HAGURU]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "ブレイヴ召喚")
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "選択終了")
    assert(s.players.p1.reserve === 19, "支払い2・召喚コア1・ボイド+2でリザーブ19")
}
{
    // 緑ネクサス（命の果実 Lv2：自分ターンにライフ減少→ボイド+1×2）
    const s = setup("nexus-own-turn")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.field.nexuses = [inst(FRUIT, 3)]
    refreshLevelAsOverrides(s)
    const r0 = s.players.p1.reserve
    fireFieldEventTriggers(s, "p1", "ownLifeDamaged", undefined, undefined, undefined, 1)
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "選択終了")
    assert(s.players.p1.reserve === r0 + 2, "緑ネクサス効果も2回発揮して+2")
}
{
    // 相手ターンでは発動しない（『自分のターン』）
    const s = setup("nexus-opp-turn")
    s.turnPlayer = "p2"
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.field.nexuses = [inst(FRUIT, 3)]
    refreshLevelAsOverrides(s)
    const r0 = s.players.p1.reserve
    fireFieldEventTriggers(s, "p1", "ownLifeDamaged", undefined, undefined, undefined, 1)
    assert(s.pendingChoice === null, "相手ターンでは繰り返し確認が出ない")
    assert(s.players.p1.reserve === r0 + 1, "1回分のみ+1")
}
{
    // 緑アルティメット（雷極天サンダー・ウルフ: Q6835、召喚時ボイド+2×2）
    const s = setup("ultimate")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.hand = [WOLF_U]
    refreshLevelAsOverrides(s)
    // コスト6、緑軽減1 → 支払い5＋召喚コア1 = 6消費。+2×2 = +4 → 20 - 6 + 4 = 18
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "アルティメット召喚")
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "選択終了")
    assert(s.players.p1.reserve === 18, "アルティメット召喚時が2回発揮して+4")
}
{
    // 非緑（白スピリット ウル・ディーネ）は対象外
    const s = setup("non-green")
    s.phase = "attack"
    const undine = inst(UNDINE, 1)
    s.players.p1.field.spirits = [inst(POLLUX, 3), undine]
    refreshLevelAsOverrides(s)
    const r0 = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: undine.instanceId } as GameAction) === null, "白スピリットでアタック")
    assert(s.pendingChoice === null, "白の効果では繰り返し確認が出ない")
    assert(s.players.p1.reserve === r0 + 1, "白効果は+1のみ")
}

// ── 4. 効果途中の対象選択（コア置き先選択 & Q29692 Lv1→Lv2昇格）──
console.log("=== 4. コア置き先選択 & Q29692 Lv1→Lv2昇格 ===")
{
    const s = setup("mid-choice-and-q29692")
    s.phase = "attack"
    // ポルック＆カスターは最初コア2個（Lv1）！
    const pollux = inst(POLLUX, 2)
    const stag = inst(STAG, 2)
    const other = inst(VANILLA, 1)
    s.players.p1.field.spirits = [pollux, stag, other]
    refreshLevelAsOverrides(s)
    assert(currentLevel(pollux).level === 1, "最初はLv1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: stag.instanceId } as GameAction) === null, "スタッグローブでアタック")
    // 1回目のコア置き先でポルック＆カスターを選択 → コア3個（Lv2）に昇格！
    chooseTarget(s, "p1", pollux.instanceId)
    assert(pollux.cores === 3 && currentLevel(pollux).level === 2, "コア増加によりLv2へ昇格")
    // Q29692: 効果発揮後にはLv2になっているため繰り返し確認が出る！
    chooseConfirm(s, "p1", true)
    // 2回目のコア置き先で other を選択
    chooseTarget(s, "p1", other.instanceId)
    assert(other.cores === 2, "2回目で選んだ別スピリットにコアが置かれる")
    assert(s.pendingChoice === null, "選択終了")
}

// ── 5. 除外条件（Q6834 バースト / Q6839 ターンに1回）──
console.log("=== 5. バースト・ターンに1回の除外 ===")
{
    // Q6834: バースト効果（仁王壁）は対象外
    const s = setup("burst-excluded")
    const v = inst(VANILLA, 1)
    const oppSrc = inst(VANILLA, 1)
    s.players.p1.field.spirits = [inst(POLLUX, 3), v]
    s.players.p2.field.spirits = [oppSrc]
    placeBurst(s, "p1", NIO_WALL)
    refreshLevelAsOverrides(s)
    const r0 = s.players.p1.reserve
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 4000 } } as EffectAction)
    // バースト発動確認（仁王壁）→ 発動する
    chooseConfirm(s, "p1", true)
    // thenPay: flash の確認が出たら辞退
    if (s.pendingChoice?.kind === "option") chooseConfirm(s, "p1", false)
    assert(s.pendingChoice === null, "バースト効果後にポルック＆カスターの繰り返し確認は出ない")
    // 破壊された v のコア1個 + 仁王壁のボイド+1 = +2（2回発揮なら+3）
    assert(s.players.p1.reserve === r0 + 2, "バーストのボイド+1は1回のみ（破壊コア1+ボイド1）")
}
{
    // Q6839: ターンに1回（BS24-090）は対象外
    const s = setup("once-per-turn-excluded")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.field.nexuses = [inst(NEXUS_OPT, 1)]
    refreshLevelAsOverrides(s)
    const r0 = s.players.p1.reserve
    const u = inst(WOLF_U, 1)
    s.players.p1.field.ultimates.push(u)
    fireFieldEventTriggers(s, "p1", "ownSpiritSummoned", { pid: "p1", inst: u })
    assert(s.pendingChoice === null, "ターンに1回効果には繰り返し確認が出ない")
    assert(s.players.p1.reserve === r0 + 1, "ボイド+1は1回のみ")
}

// ── 6. 破壊時効果（Q6833）──
console.log("=== 6. 破壊時効果（Q6833） ===")
{
    const s = setup("on-destroy-repeat")
    const pollux = inst(POLLUX, 3)
    const dacc = inst(DACCHONO, 1)
    s.players.p1.field.spirits = [pollux, dacc]
    refreshLevelAsOverrides(s)
    const r0 = s.players.p1.reserve
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: dacc.instanceId }], { sourcePid: "p2" })
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "選択終了")
    // 破壊されたダッチョーノのコア1個 + 破壊時ボイド+2×2回 = +5
    assert(s.players.p1.reserve === r0 + 5, "破壊時効果のボイド+2が2回発揮して+4（＋破壊コア1）")
}

// ── 7. ソウルコア支払い条件（Q6837 召喚時 / Q6838 マジック）──
console.log("=== 7. ソウルコア支払い条件（Q6837 / Q6838） ===")
{
    // Q6837: 風魔ニンコウチョウ（召喚時：相手1体疲労＋ソウルコア支払いでボイド+1→自身）
    const s = setup("soulcore-summon")
    enableSoulCore(s, { zone: "reserve" })
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.hand = [NINKOU]
    const opp1 = inst(VANILLA, 1)
    const opp2 = inst(VANILLA, 1)
    s.players.p2.field.spirits = [opp1, opp2]
    refreshLevelAsOverrides(s)
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true } as GameAction) === null,
        "ソウルコア支払いでニンコウチョウ召喚",
    )
    // 1回目の対象選択：opp1を疲労
    chooseTarget(s, "p1", opp1.instanceId)
    const ninkou = s.players.p1.field.spirits.find((sp) => sp.cardId === NINKOU)!
    assert(opp1.isRested && !opp2.isRested, "1回目でopp1が疲労")
    assert(ninkou.cores === 2, "1回目はソウルコア支払い成立でボイド+1（合計コア2）")
    // 繰り返し確認を受け入れ
    chooseConfirm(s, "p1", true)
    // 2回目の対象選択：opp2を疲労（候補がopp2だけなら自動）
    if (s.pendingChoice?.kind === "target") chooseTarget(s, "p1", opp2.instanceId)
    assert(opp2.isRested, "2回目でopp2も疲労する")
    assert(ninkou.cores === 2, "Q6837: 2回目はソウルコア支払い条件を満たさずコアは増えない")
    assert(s.pendingChoice === null, "選択終了")
}
{
    // Q6838: 忍風ストーム（フラッシュ：相手1体疲労→忍風回復＋ソウルコア支払いでボイド+1）
    const s = setup("soulcore-magic")
    enableSoulCore(s, { zone: "reserve" })
    const ninpu = inst(NINKOU, 1)
    ninpu.isRested = true
    s.players.p1.field.spirits = [inst(POLLUX, 3), ninpu]
    s.players.p1.hand = [STORM]
    const opp1 = inst(VANILLA, 1)
    const opp2 = inst(VANILLA, 1)
    s.players.p2.field.spirits = [opp1, opp2]
    refreshLevelAsOverrides(s)
    // コスト4、緑2軽減 → 支払い2（うちソウルコア1）。1回目+1 → reserve 20 - 2 + 1 = 19
    assert(
        handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true } as GameAction) === null,
        "ソウルコア支払いで忍風ストーム使用",
    )
    // 1回目：疲労対象 opp1
    chooseTarget(s, "p1", opp1.instanceId)
    assert(opp1.isRested && !ninpu.isRested, "1回目でopp1疲労＆忍風回復")
    assert(s.players.p1.reserve === 19, "1回目はソウルコア支払い成立でボイド+1")
    // 繰り返し確認を受け入れ
    chooseConfirm(s, "p1", true)
    if (s.pendingChoice?.kind === "target") chooseTarget(s, "p1", opp2.instanceId)
    assert(opp2.isRested, "2回目でopp2も疲労する")
    assert(s.players.p1.reserve === 19, "Q6838: 2回目はソウルコア支払い条件を満たさずコアは増えない")
    assert(s.pendingChoice === null, "選択終了")
}

// ── 8. 【連鎖】の再判定（Q6836）──
console.log("=== 8. 【連鎖】の再判定（Q6836） ===")
{
    const s = setup("rensa-recheck")
    s.players.p1.field.spirits = [inst(POLLUX, 3), inst(YELLOW_SP, 1)]
    s.players.p1.hand = [KANABOON]
    const opp1 = inst(VANILLA, 1)
    const opp2 = inst(VANILLA, 1)
    const opp3 = inst(VANILLA, 1)
    s.players.p2.field.spirits = [opp1, opp2, opp3]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "カナブーン召喚")
    // 1回目の【連鎖：黄】対象選択
    chooseTarget(s, "p1", opp1.instanceId)
    assert(timedHas(s, opp1, "cantBlock"), "1回目でopp1にブロック不可が付く")
    // 繰り返し確認を受け入れ
    chooseConfirm(s, "p1", true)
    // 2回目も【連鎖：黄】が再判定され、opp2にブロック不可を付けられる
    chooseTarget(s, "p1", opp2.instanceId)
    assert(timedHas(s, opp2, "cantBlock"), "2回目も【連鎖】が発揮してopp2にブロック不可が付く")
    assert(s.pendingChoice === null, "選択終了")
}

// ── 9. 【跳躍】と pay コスト再支払い（Q6831）──
console.log("=== 9. 【跳躍】とコスト再支払い（Q6831） ===")
{
    const s = setup("choyaku-repeat")
    s.phase = "attack"
    enableSoulCore(s, { zone: "reserve" })
    // 封印状態にする（ソウルコアをライフへ）
    s.players.p1.soulCore = { zone: "life" }
    const mistral = inst(MISTRAL, 2)
    s.players.p1.field.spirits = [inst(POLLUX, 3), mistral]
    const opp1 = inst(VANILLA, 1)
    const opp2 = inst(VANILLA, 1)
    opp1.isRested = true
    opp2.isRested = true
    s.players.p2.field.spirits = [opp1, opp2]
    s.players.p2.life = 5
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: mistral.instanceId } as GameAction) === null, "ミストラル・ビットでアタック")
    // 1回目：【跳躍】任意確認 → 発揮する → opp1 を手札に戻す
    chooseConfirm(s, "p1", true)
    chooseTarget(s, "p1", opp1.instanceId)
    assert(s.players.p2.life === 4 && mistral.cores === 3, "1回目でライフ-1・コア+1")
    // BS42-XX02 繰り返し確認 → 発揮する
    chooseConfirm(s, "p1", true)
    // 2回目：pay コスト（opp2 を手札に戻す）
    if (s.pendingChoice?.kind === "target") chooseTarget(s, "p1", opp2.instanceId)
    assert(s.players.p2.field.spirits.length === 0, "2回目でもう1体も手札に戻した（コスト再支払い）")
    assert(s.players.p2.life === 3 && mistral.cores === 4, "2回目でさらにライフ-1・コア+1")
    assert(s.pendingChoice === null, "選択終了")
}

// ── 10. 相手の緑効果・Q6832（Lv低下／離脱）・Q6833（場に残った破壊時）──
console.log("=== 10. 相手の緑効果・Q6832・Q6833 ===")
{
    // 相手の緑効果でボイドからコアが増えても、自分のポルック＆カスターは反応しない
    const s = setup("opp-green-excluded")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    const oppFruit = inst(FRUIT, 3)
    s.players.p2.field.nexuses = [oppFruit]
    refreshLevelAsOverrides(s)
    const r0 = s.players.p2.reserve
    fireFieldEventTriggers(s, "p2", "ownLifeDamaged", undefined, undefined, undefined, 1)
    assert(s.pendingChoice === null, "相手の緑効果では自分の繰り返し確認が出ない")
    assert(s.players.p2.reserve === r0 + 1, "相手のリザーブは+1のみ")
}
{
    // Q6832: 発生源のLvが下がって効果を失った場合は2回目を発揮できない
    const s = setup("q6832-lv-drop")
    s.phase = "attack"
    const pollux = inst(POLLUX, 3)
    const stag = inst(STAG, 2) // Lv2: コア2以上（1個に減るとLv1になりアタック時効果を失う）
    const other = inst(VANILLA, 1)
    s.players.p1.field.spirits = [pollux, stag, other]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: stag.instanceId } as GameAction) === null, "スタッグローブでアタック")
    chooseTarget(s, "p1", other.instanceId)
    assert(other.cores === 2, "1回目でotherにコア+1")
    assert(s.pendingChoice?.kind === "option", "繰り返し確認が出る")
    // 2回目発揮前にスタッグローブのコアを減らしてLv1にする
    stag.cores = 1
    refreshLevelAsOverrides(s)
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "Q6832: Lv低下で効果を失ったため2回目は発揮されない")
    assert(other.cores === 2, "コアは増えない")
}
{
    // Q6832: 発生源が場を離れた場合は2回目を発揮できない
    const s = setup("q6832-left-field")
    s.players.p1.field.spirits = [inst(POLLUX, 3)]
    s.players.p1.hand = [APEWHIP]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "エイプウィップ召喚")
    const rAfter1 = s.players.p1.reserve
    // 2回目発揮前にエイプウィップを場から離す
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.cardId !== APEWHIP)
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "Q6832: 発生源が場を離れたため2回目は発揮されない")
    assert(s.players.p1.reserve === rAfter1, "コアは増えない")
}
{
    // Q6833: 破壊待機が解除されて場に残った場合は破壊時効果を繰り返せない
    const s = setup("q6833-stayed-on-field")
    const pollux = inst(POLLUX, 3)
    const dacc = inst(DACCHONO, 1)
    s.players.p1.field.spirits = [pollux, dacc]
    refreshLevelAsOverrides(s)
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: dacc.instanceId }], { sourcePid: "p2" })
    const rAfter1 = s.players.p1.reserve
    // 破壊待機が解除されて場に残った状態を再現
    delete dacc.waiting
    chooseConfirm(s, "p1", true)
    assert(s.pendingChoice === null, "Q6833: 場に残ったため破壊時効果の2回目は発揮されない")
    assert(s.players.p1.reserve === rAfter1, "追加のボイド+2は起きない")
}

console.log("すべてのチェックに合格しました 🎉（part1938）")
