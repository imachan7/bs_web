// smoke パート1565（BS38-CP08 海魔神：召喚時の「異合」/「殻人」1枚ずつ無償召喚を枠ごとに選べること、
// 両系統持ちはどちらの枠にも当てられ、同じカードは2枠に使えないこと。2026-12-19 ユーザー確認 #1544、Q20605）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const KAIMAJIN = "BS38-CP08" // 海魔神（青・ブレイヴ・コスト6・異魔神/異合）
const IGO_ONLY = "BS06-062" // 戦闘獣ゾウウチ（緑・スピリット・コスト1・戦獣/異合）
const KAKUJIN_ONLY = "BS08-019" // エメアントマン（緑・スピリット・コスト1・怪虫/殻人）
const BOTH_A = "BS30-020" // 獣殻人マキシムス（青・スピリット・コスト8・殻人/異合）
const BOTH_B = "BS31-034" // 異僧兵ゾウム（緑・スピリット・コスト6・殻人/異合）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KAIMAJIN).name === "海魔神" && getCard(KAIMAJIN).type === "brave", "KAIMAJINは海魔神のブレイヴ")
    assert(getCard(IGO_ONLY).family.includes("異合") && !getCard(IGO_ONLY).family.includes("殻人"), "IGO_ONLYは異合のみ")
    assert(getCard(KAKUJIN_ONLY).family.includes("殻人") && !getCard(KAKUJIN_ONLY).family.includes("異合"), "KAKUJIN_ONLYは殻人のみ")
    assert(getCard(BOTH_A).family.includes("殻人") && getCard(BOTH_A).family.includes("異合"), "BOTH_Aは両系統")
    assert(getCard(BOTH_B).family.includes("殻人") && getCard(BOTH_B).family.includes("異合"), "BOTH_Bは両系統")
}

function game(seed: string, hand: string[], interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [...hand]
    const brave = createInstance(KAIMAJIN, s.turn, 0)
    s.players.p1.field.spirits.push(brave)
    refreshLevelAsOverrides(s)
    fireSummonTrigger(s, "p1", brave)
    if (interactive) {
        // 任意効果の確認に「発動する」で答える
        assert(s.pendingChoice?.kind === "option", "召喚時効果の発動確認が出る")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動を承認")
    }
    return s
}

function fieldIds(s: GameState): string[] {
    return s.players.p1.field.spirits.map((i) => i.cardId)
}

function chooseCard(s: GameState, cardId: string, label: string): void {
    const pc = s.pendingChoice
    assert(pc?.kind === "card", `${label}: カード選択が出ている`)
    const idx = s.players.p1.hand.indexOf(cardId)
    assert(idx !== -1 && (pc?.cardIndices ?? []).includes(idx), `${label}: ${getCard(cardId).name}が候補に入っている`)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx }) === null, `${label}: ${getCard(cardId).name}を選ぶ`)
}

// 召喚したスピリットへ置くコアの数の選択に最小で答えて、選択待ちを空にする
function settleCores(s: GameState): void {
    for (let i = 0; i < 10 && s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("置くコアの数"); i++) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "置くコアは最小で答える")
    }
}

function skipSlot(s: GameState, label: string): void {
    const pc = s.pendingChoice
    assert(pc?.kind === "card" && pc.optional === true, `${label}: 枠を断れる選択が出ている`)
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, `${label}: この枠は選ばない`)
}

console.log("=== (a) 両方の候補があり、片方だけ選ぶ ===")
{
    const s = game("1565-a1", [IGO_ONLY, KAKUJIN_ONLY])
    chooseCard(s, IGO_ONLY, "a1 異合枠")
    skipSlot(s, "a1 殻人枠")
    settleCores(s)
    assert(s.pendingChoice === null, "a1: 選択待ちが残らない")
    assert(fieldIds(s).includes(IGO_ONLY) && !fieldIds(s).includes(KAKUJIN_ONLY), "a1: 異合だけ召喚された")
    assert(s.players.p1.hand.includes(KAKUJIN_ONLY), "a1: 殻人は手札に残る")
}
{
    const s = game("1565-a2", [IGO_ONLY, KAKUJIN_ONLY])
    skipSlot(s, "a2 異合枠")
    chooseCard(s, KAKUJIN_ONLY, "a2 殻人枠")
    settleCores(s)
    assert(s.pendingChoice === null, "a2: 選択待ちが残らない")
    assert(!fieldIds(s).includes(IGO_ONLY) && fieldIds(s).includes(KAKUJIN_ONLY), "a2: 殻人だけ召喚された")
    assert(s.players.p1.hand.includes(IGO_ONLY), "a2: 異合は手札に残る")
}

console.log("=== (b) 両系統持ち2枚を別々の枠で2枚とも出す ===")
{
    const s = game("1565-b", [BOTH_A, BOTH_B])
    chooseCard(s, BOTH_A, "b 異合枠")
    chooseCard(s, BOTH_B, "b 殻人枠")
    settleCores(s)
    assert(s.pendingChoice === null, "b: 選択待ちが残らない")
    assert(fieldIds(s).includes(BOTH_A) && fieldIds(s).includes(BOTH_B), "b: 両系統持ち2枚とも召喚された")
    assert(s.players.p1.hand.length === 0, "b: 手札は空")
}

console.log("=== (c) 両系統持ち1枚＋異合のみ1枚を、異合のみ→異合枠／両系統持ち→殻人枠で出す ===")
{
    const s = game("1565-c", [BOTH_B, IGO_ONLY])
    // 異合枠の候補には両系統持ちも入る（どちらの枠にも当てられる）
    const pc = s.pendingChoice
    assert(pc?.kind === "card" && (pc.cardIndices ?? []).length === 2, "c: 異合枠の候補は2枚とも")
    chooseCard(s, IGO_ONLY, "c 異合枠")
    chooseCard(s, BOTH_B, "c 殻人枠")
    settleCores(s)
    assert(s.pendingChoice === null, "c: 選択待ちが残らない")
    assert(fieldIds(s).includes(IGO_ONLY) && fieldIds(s).includes(BOTH_B), "c: 2枚とも召喚された")
}

console.log("=== (d) 同じカードは2枠に使えない ===")
{
    const s = game("1565-d", [BOTH_B])
    chooseCard(s, BOTH_B, "d 異合枠")
    settleCores(s)
    assert(s.pendingChoice === null, "d: 殻人枠は候補が無く聞かれない")
    assert(fieldIds(s).filter((id) => id === BOTH_B).length === 1, "d: 召喚されたのは1枚だけ")
}

console.log("=== (e) 自動選択では最大枚数になる割り当てで2枚出す ===")
{
    const s = game("1565-e", [BOTH_B, IGO_ONLY], false)
    assert(s.pendingChoice === null, "e: 選択待ちが残らない")
    assert(fieldIds(s).includes(IGO_ONLY) && fieldIds(s).includes(BOTH_B), "e: 異合のみ→異合枠、両系統持ち→殻人枠で2枚召喚された")
}

console.log("すべてのチェックに合格しました 🎉（part1565）")
