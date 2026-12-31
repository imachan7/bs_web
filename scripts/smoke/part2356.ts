// smoke パート2356（#2550：BS41 の5枚が、トラッシュの効果を使えない間に自身を召喚・発揮できないのを直す）
// 根拠 Q6491・Q25546（トラッシュに置かれる前に発揮する）／Q12320（破棄されたとき型は発揮できない）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { millDeck } from "../../server/src/logic/zones/mill"

const SPIRITS = ["BS41-001", "BS41-024", "BS41-036", "BS41-048"] // トラッシュに置くかわりに無償召喚できる4枚
const MAGIC = "BS41-092" // アフターイメージ（トラッシュに置かれる前にフラッシュ効果を発揮できる）
const FROZEN = "BS44-083" // サファイアの海上ピラミッド（トラッシュのカードは効果を受けない）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・効果なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS41-001").name === "恐龍同盟 マノブロウサウルス" && getCard("BS41-001").type === "spirit", "BS41-001 は恐龍同盟 マノブロウサウルス")
    assert(getCard("BS41-024").name === "アルファードン" && getCard("BS41-024").type === "spirit", "BS41-024 はアルファードン")
    assert(getCard("BS41-036").name === "AN-SO2" && getCard("BS41-036").type === "spirit", "BS41-036 は AN-SO2")
    assert(getCard("BS41-048").name === "天使フォレスティエル" && getCard("BS41-048").type === "spirit", "BS41-048 は天使フォレスティエル")
    assert(getCard(MAGIC).name === "アフターイメージ" && getCard(MAGIC).type === "magic", "BS41-092 はアフターイメージ")
    assert(getCard(FROZEN).name === "サファイアの海上ピラミッド" && getCard(FROZEN).type === "nexus", "BS44-083 はサファイアの海上ピラミッド")
    assert(getCard("BS13-034").name === "ミノガメン" && getCard("BSC34-002").name === "古王龍マ・ドゥーラ -人態-", "動かない側の2枚")
    for (const id of [...SPIRITS, MAGIC]) {
        assert(getCard(id).effects.some((e) => e.kind === "onMilledFromDeck" && "beforeTrash" in e && e.beforeTrash === true), `${id} は beforeTrash`)
    }
    for (const id of ["BS13-034", "BSC34-002"]) {
        assert(!getCard(id).effects.some((e) => e.kind === "onMilledFromDeck" && "beforeTrash" in e && e.beforeTrash === true), `${id} は beforeTrash でない`)
    }
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    // トラッシュのカードの効果を使えない状態にする
    s.players.p1.field.nexuses.push(createInstance(FROZEN, s.turn, 0))
    refreshLevelAsOverrides(s)
    return s
}

// 選択待ちが無くなるまで答える。want に合う選択肢があればそれを、無ければ見送る
function answerAll(s: GameState, want: string[]): void {
    for (let n = 0; n < 12 && s.pendingChoice; n++) {
        const pc = s.pendingChoice
        const option = pc.options?.find((o) => want.some((w) => o.includes(w)))
        handleAction(s, pc.pid, option !== undefined ? { type: "resolveChoice", option } : { type: "resolveChoice" })
    }
}

console.log("=== 1. トラッシュの効果を使えない間も、BS41 のスピリット4枚は召喚できる（Q6491） ===")
for (const id of SPIRITS) {
    const s = game(`summon-${id}`)
    s.players.p2.deck = [VAN, id, ...Array.from({ length: 38 }, () => VAN)]
    const milled = millDeck(s, "p2", 10, "p1", { sourceType: "magic" })
    assert(milled === 2, `${id}：残りの破棄は止まる（実際 ${milled}）`)
    assert(s.players.p2.field.spirits.some((x) => x.cardId === id), `${id}：トラッシュの効果を使えない間も召喚された`)
    assert(!s.players.p2.trashCards.includes(id), `${id}：トラッシュに残っていない`)
}

console.log("=== 2. トラッシュの効果を使えない間も、BS41-092 はフラッシュ効果を発揮できる（Q25546） ===")
{
    const s = game("cast-092")
    s.players.p2.deck = [VAN, MAGIC, ...Array.from({ length: 38 }, () => VAN)]
    const milled = millDeck(s, "p2", 10, "p1", { sourceType: "magic" })
    assert(milled === 2, `BS41-092：残りの破棄は止まる（実際 ${milled}）`)
    assert(s.players.p2.turnVirtualInstances.some((x) => x.cardId === MAGIC), "BS41-092：フラッシュ効果が発揮された（仮想発生源が貸し出された）")
    assert(s.players.p2.trashCards.includes(MAGIC), "BS41-092：発揮後はトラッシュにある")
}

console.log("=== 3. 対話で承諾すると召喚・発揮し、断るとトラッシュに残る ===")
for (const id of [...SPIRITS, MAGIC]) {
    const accept = game(`accept-${id}`, true)
    accept.players.p2.deck = [VAN, id, ...Array.from({ length: 38 }, () => VAN)]
    millDeck(accept, "p2", 10, "p1", { sourceType: "magic" })
    assert(accept.pendingChoice !== null, `${id}：対話では確認が出る`)
    answerAll(accept, ["召喚する", "発動する", "発揮する", "コア1個（Lv1）"])
    if (id === MAGIC) {
        assert(accept.players.p2.turnVirtualInstances.some((x) => x.cardId === id), `${id}：承諾で発揮された`)
    } else {
        assert(accept.players.p2.field.spirits.some((x) => x.cardId === id), `${id}：承諾で召喚された`)
    }

    const decline = game(`decline-${id}`, true)
    decline.players.p2.deck = [VAN, id, ...Array.from({ length: 38 }, () => VAN)]
    millDeck(decline, "p2", 10, "p1", { sourceType: "magic" })
    assert(decline.pendingChoice !== null, `${id}：断る場面でも確認が出る`)
    answerAll(decline, [])
    assert(decline.players.p2.trashCards.includes(id), `${id}：断るとトラッシュに残る`)
    assert(!decline.players.p2.field.spirits.some((x) => x.cardId === id), `${id}：断ると召喚されない`)
    assert(!decline.players.p2.turnVirtualInstances.some((x) => x.cardId === id), `${id}：断ると発揮されない`)
}

console.log("=== 4. 動かない側：「破棄されたとき」型はトラッシュの効果を使えない間は召喚できない（Q12320） ===")
for (const id of ["BS13-034", "BSC34-002"]) {
    const s = game(`frozen-${id}`)
    s.players.p2.deck = [VAN, id, ...Array.from({ length: 38 }, () => VAN)]
    const milled = millDeck(s, "p2", 10, "p1", { sourceType: "magic" })
    assert(milled === 10, `${id} 動かない：残りの破棄も止まらない（実際 ${milled}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === id), `${id} 動かない：召喚できない`)
    assert(s.players.p2.trashCards.includes(id), `${id} 動かない：トラッシュに残る`)
}

console.log("すべてのチェックに合格しました 🎉（part2356）")
