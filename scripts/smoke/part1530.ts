// smoke パート1530（#1430：公開ゾーンから「好きなだけ召喚する」count:"all"＋upTo の経路でも、
// 召喚するカードの選択とブレイヴの合体先選択を聞く。BRAVE.md §12.6）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const KUWAGA = "BS31-X03" // 甲蛾頭首クワガスレイヤー（緑・スピリット・コスト5・忍風）
const NANAFUSHI = "SD31-012" // テッポウナナフシ（ブレイヴ・コスト4・忍風・合体条件コスト4以上）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KUWAGA).name === "甲蛾頭首クワガスレイヤー" && getCard(KUWAGA).type === "spirit" && getCard(KUWAGA).cost === 5, "KUWAGAはコスト5のスピリット")
    assert(getCard(NANAFUSHI).name === "テッポウナナフシ" && getCard(NANAFUSHI).type === "brave", "NANAFUSHIはブレイヴ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

// クワガスレイヤーLv2（[ソウルコア]含む2コア）がアタックし、デッキ上3枚にテッポウナナフシが含まれる盤面。
// 効果の発動確認まで答えた状態で返す
function game(seed: string): { s: GameState; kuwagaId: string } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s)
    const kuwaga = createInstance(KUWAGA, s.turn, 2)
    kuwaga.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: kuwaga.instanceId }
    s.players.p1.field.spirits.push(kuwaga)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = [NANAFUSHI, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: kuwaga.instanceId })
    // アタック時効果（[ソウルコア]をリザーブに置いてオープンする）の発動確認に答える
    assert(s.pendingChoice?.kind === "option", "アタック時効果の発動確認が出る")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice?.options?.[0]! })
    return { s, kuwagaId: kuwaga.instanceId }
}

console.log("=== 1. 召喚するカードと合体先を選んで合体召喚できる ===")
{
    const { s, kuwagaId } = game("combine")
    assert(s.pendingChoice?.kind === "card" && (s.pendingChoice.cardIndices?.length ?? 0) === 1, "「好きなだけ召喚する」のカード選択が出る")
    act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice?.cardIndices?.[0]! })
    assert(
        s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(kuwagaId),
        "ブレイヴの合体先選択が出て、クワガスレイヤーが候補になる",
    )
    act(s, "p1", { type: "resolveChoice", instanceId: kuwagaId })
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    assert(
        s.players.p1.field.combinedBraves.some((b) => b.cardId === NANAFUSHI),
        "テッポウナナフシが合体状態で召喚される",
    )
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === NANAFUSHI), "スピリット状態では場に出ていない")
}

console.log("=== 2. カードを選ばなければ召喚しない ===")
{
    const { s } = game("decline-card")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "カード選択は選ばずに終えられる")
    act(s, "p1", { type: "resolveChoice" })
    assert(
        !s.players.p1.field.spirits.some((sp) => sp.cardId === NANAFUSHI) &&
            !s.players.p1.field.combinedBraves.some((b) => b.cardId === NANAFUSHI),
        "テッポウナナフシは召喚されない",
    )
}

console.log("=== 3. 合体先を選ばなければスピリット状態で召喚する ===")
{
    const { s } = game("decline-host")
    act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice?.cardIndices?.[0]! })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "合体先選択は選ばずに終えられる")
    act(s, "p1", { type: "resolveChoice" })
    // 置くコア数の選択に答える
    if (s.pendingChoice?.kind === "option") {
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options?.[0]! })
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === NANAFUSHI), "テッポウナナフシがスピリット状態で召喚される")
    assert(s.players.p1.field.combinedBraves.length === 0, "合体はしていない")
}

console.log("すべてのチェックに合格しました 🎉（part1530）")
