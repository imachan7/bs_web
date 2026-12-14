// デッキの中のカードごとの表裏の印を管理する（N7・BS33-045。Q5569〜Q5572）。
// 表向きの位置は PlayerState.deckFaceUp に0始まりの昇順ユニーク配列で持つ。
import type { PlayerState } from "../../type"

function normalize(player: PlayerState, indices: number[]): void {
    const valid = [...new Set(indices.filter((i) => i >= 0 && i < player.deck.length))].sort((a, b) => a - b)
    if (valid.length === 0) delete player.deckFaceUp
    else player.deckFaceUp = valid
}

export function isDeckIndexFaceUp(player: PlayerState, index: number): boolean {
    return index >= 0 && index < player.deck.length && (player.deckFaceUp?.includes(index) ?? false)
}

export function isDeckTopFaceUp(player: PlayerState): boolean {
    return isDeckIndexFaceUp(player, 0)
}

export function deckFaceUpEntries(player: PlayerState): { index: number; cardId: string }[] {
    if (!player.deckFaceUp?.length) return []
    const out: { index: number; cardId: string }[] = []
    for (const index of player.deckFaceUp) {
        const cardId = player.deck[index]
        if (cardId !== undefined) out.push({ index, cardId })
    }
    return out
}

// デッキの1番上をひっくり返す（裏→表／表→裏）。デッキ0枚なら null
export function flipDeckTop(player: PlayerState): "faceUp" | "faceDown" | null {
    if (player.deck.length === 0) return null
    const cur = player.deckFaceUp ?? []
    if (cur.includes(0)) {
        normalize(player, cur.filter((i) => i !== 0))
        return "faceDown"
    }
    normalize(player, [0, ...cur])
    return "faceUp"
}

// 位置 index から count 枚をデッキから抜いた後の補正（抜かれたカードの表裏は消え、後ろの印を詰める）
export function onDeckRemoveAt(player: PlayerState, index: number, count = 1): void {
    if (!player.deckFaceUp?.length || count <= 0) return
    const end = index + count
    const next: number[] = []
    for (const i of player.deckFaceUp) {
        if (i < index) next.push(i)
        else if (i >= end) next.push(i - count)
    }
    normalize(player, next)
}

// 先頭から count 枚を抜いた後の補正（ドロー・オープン・デッキ破棄・Uトリガー・分身など）
export function onDeckRemoveTop(player: PlayerState, count = 1): void {
    onDeckRemoveAt(player, 0, count)
}

// 位置 index に裏向きで count 枚を挿入した後の補正（Q5571：下の表向きカードはそのまま下にずれる）。
// faceUp=true のときだけ挿入した位置を表向きにする（選択待ちで一時的にデッキへ戻す再開用）
export function onDeckInsertAt(player: PlayerState, index: number, count = 1, faceUp = false): void {
    if (count <= 0) return
    const cur = player.deckFaceUp ?? []
    if (cur.length === 0 && !faceUp) return
    const next = cur.map((i) => (i >= index ? i + count : i))
    if (faceUp) {
        for (let k = 0; k < count; k++) next.push(index + k)
    }
    normalize(player, next)
}

// シャッフル・全除外・リスタート・盤面差し替えで表向きの印をすべて消す
export function clearDeckFaceUp(player: PlayerState): void {
    delete player.deckFaceUp
}
