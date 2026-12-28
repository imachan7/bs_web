// smoke パート1697（SD35 u02 / F1：moveCards dest:"summon" の noDirectCombineToBatch。Q26623）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MISTRAL = "SD35-014" // ミストラルフィニッシュ（緑・マジック・コスト4）
const BRAVE = "SD35-010" // 兎魔神（緑・ブレイヴ・コスト5・合体条件コスト4以上）
const JUKKAN = "SD35-006" // 癸の槍獣ヤリアラシ（緑・スピリット・コスト4・十冠）
const EXISTING = "SD35-007" // 丁の跳獣ロケット・レッキス（緑・スピリット・コスト4・十冠）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MISTRAL).name === "ミストラルフィニッシュ" && getCard(MISTRAL).type === "magic", "MISTRALはミストラルフィニッシュ")
    assert(getCard(BRAVE).name === "兎魔神" && getCard(BRAVE).type === "brave" && getCard(BRAVE).colors.includes("green"), "BRAVEは緑ブレイヴ兎魔神")
    assert(getCard(JUKKAN).name === "癸の槍獣ヤリアラシ" && getCard(JUKKAN).type === "spirit" && getCard(JUKKAN).cost === 4 && getCard(JUKKAN).family.includes("十冠"), "JUKKANはコスト4十冠スピリット")
    assert(getCard(EXISTING).name === "丁の跳獣ロケット・レッキス" && getCard(EXISTING).type === "spirit" && getCard(EXISTING).cost === 4, "EXISTINGはコスト4スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = [JUKKAN, BRAVE, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function answer(s: GameState, action: Parameters<typeof handleAction>[2], label: string): void {
    const pending = s.pendingChoice
    assert(pending !== null, `${label}: 選択待ちが立っている`)
    if (!pending) return
    const err = handleAction(s, pending.pid, action)
    assert(err === null, `${label}: 応答が受理される (${err ?? "ok"})`)
}

console.log("=== 1. 動く場面: 既存スピリットへ直接合体でき、同時召喚スピリットは合体先候補に含まれない ===")
{
    const s = game("case1", true)
    const existing = put(s, "p1", EXISTING, 2)
    const victim = put(s, "p1", VANILLA, 1)
    placeBurst(s, "p1", MISTRAL)

    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "Sバースト発動確認が出る")
    answer(s, { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "Sバースト発動")

    // 1枚目に十冠スピリット（JUKKAN）を選んで召喚
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", "1枚目の召喚カード選択が出る")
    const jukkanIdx = s.revealedCards!.cardIds.indexOf(JUKKAN)
    assert(jukkanIdx !== -1, "オープン3枚の中にJUKKANがある")
    answer(s, { type: "resolveChoice", cardIndex: jukkanIdx }, "JUKKANを選択")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("コア")) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "JUKKANの置くコア数を選択")
    }

    const summonedJukkan = s.players.p1.field.spirits.find((sp) => sp.cardId === JUKKAN)
    assert(summonedJukkan !== undefined, "JUKKANが場に出ている")

    // 2枚目に緑ブレイヴ（BRAVE）を選ぶ
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", "2枚目の召喚カード選択が出る")
    const braveIdx = s.revealedCards!.cardIds.indexOf(BRAVE)
    assert(braveIdx !== -1, "オープン残りにBRAVEがある")
    answer(s, { type: "resolveChoice", cardIndex: braveIdx }, "BRAVEを選択")

    // 合体先選択：既存スピリットのみが候補で、同時召喚した JUKKAN は含まれない
    assert(s.pendingChoice?.kind === "target", "ブレイヴの合体先選択が出る")
    const cands = s.pendingChoice?.candidates ?? []
    assert(cands.includes(existing.instanceId), "既存の場のスピリットが合体先候補に含まれる")
    assert(!cands.includes(summonedJukkan!.instanceId), "同時召喚したスピリットは合体先候補に含まれない（Q26623）")
    answer(s, { type: "resolveChoice", instanceId: existing.instanceId }, "既存スピリットへ直接合体")

    // 直接合体でも置くコアを選ぶ（#2358）。スロット選択待ちの間は召喚中の
    // カードが保存則の数え方に入らないため、この場面の他の応答と同じ handleAction で答える
    if (s.pendingChoice?.options?.[0]?.startsWith("コア")) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options[0]! }, "置くコアを選択")
    }
    // 異魔神の左右スロット選択や thenPay: "flash" の確認が残っていれば順に処理する
    if (s.pendingChoice?.kind === "option" && !s.pendingChoice.confirm && !s.pendingChoice.options?.[0]?.startsWith("コア")) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "合体スロットを選択")
    }
    if (s.pendingChoice?.options?.[0]?.startsWith("コア")) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options[0]! }, "置くコアを選択")
    }
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.confirm) {
        answer(s, { type: "resolveChoice" }, "フラッシュ支払い確認をスキップ")
    }

    assert((existing.braveRefs ?? []).length === 1, "既存スピリットに兎魔神が直接合体している")
    assert((summonedJukkan!.braveRefs ?? []).length === 0, "同時召喚したスピリットには合体していない")
    assert(s.players.p1.deck[0] === VANILLA, "残ったカードがデッキの上に戻っている")
}

console.log("=== 2. 動かない場面: 既存スピリットが無いと、同時召喚したスピリットには直接合体できず単体で召喚される ===")
{
    const s = game("case2", true)
    const victim = put(s, "p1", VANILLA, 1)
    placeBurst(s, "p1", MISTRAL)

    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "Sバースト発動確認が出る")
    answer(s, { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "Sバースト発動")

    // 1枚目に十冠スピリット（JUKKAN）を選んで召喚
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", "1枚目の召喚カード選択が出る")
    const jukkanIdx = s.revealedCards!.cardIds.indexOf(JUKKAN)
    answer(s, { type: "resolveChoice", cardIndex: jukkanIdx }, "JUKKANを選択")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("コア")) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "JUKKANの置くコア数を選択")
    }

    const summonedJukkan = s.players.p1.field.spirits.find((sp) => sp.cardId === JUKKAN)
    assert(summonedJukkan !== undefined, "JUKKANが場に出ている")

    // 2枚目に緑ブレイヴ（BRAVE）を選ぶ → 合体先候補は0のため、target選択は出ずに単体召喚される
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", "2枚目の召喚カード選択が出る")
    const braveIdx = s.revealedCards!.cardIds.indexOf(BRAVE)
    answer(s, { type: "resolveChoice", cardIndex: braveIdx }, "BRAVEを選択")

    assert(s.pendingChoice?.kind !== "target", "同時召喚したスピリットを候補にする合体先選択は出ない（Q26623）")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("コア")) {
        answer(s, { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "兎魔神の置くコア数を選択")
    }
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.confirm) {
        answer(s, { type: "resolveChoice" }, "フラッシュ支払い確認をスキップ")
    }

    const braveOnField = s.players.p1.field.spirits.find((sp) => sp.cardId === BRAVE)
    assert(braveOnField !== undefined, "兎魔神がスピリット状態で召喚されている")
    assert((summonedJukkan!.braveRefs ?? []).length === 0, "同時召喚したスピリットには直接合体していない")
    assert(s.players.p1.deck[0] === VANILLA, "残ったカードがデッキの上に戻っている")
}

console.log("すべてのチェックに合格しました 🎉（part1697）")
