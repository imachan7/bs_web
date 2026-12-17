// 時代ごとの禁止・制限（#1292。設計は docs/design/BANLIST_ERA.md）。
// 時代を選ぶと「その時代までのカード」＋「編の終わり時点の改定の禁止・制限＜1＞」でデッキを確かめる。
// 制限＜2＞と禁止ペアは使う6回分とも0件なので、型にも判定にも持たない（出てきたときに足す。2026-12-17）
import { card } from "../cardDb"
import { ERAS, eraIndexOfCardId } from "../deckEra"

export type Regulation = { kind: "none" } | { kind: "era"; era: number }

export const NO_REGULATION: Regulation = { kind: "none" }

// 改定データ1回分（data/banlist/rev<NN>.json の形。指定はカード名で、同名の別番号もまとめて効く）
export interface Banlist {
    rev: number
    from: string
    to: string
    banned: string[]
    limit1: string[]
}

// 時代（ERAS の並び）→ 使う改定番号。編の終わり時点の改定
export const ERA_REVISIONS: readonly number[] = [3, 5, 9, 11, 12, 14]

// 改定データの注入。サーバー・スクリプトは data/loadBanlists.ts（fs）から、
// クライアントと AI戦 Worker は GET /api/banlist から受け取る（shared は fs を使えない）
let banlists = new Map<number, Banlist>()

export function setBanlists(list: readonly Banlist[]): void {
    banlists = new Map(list.map((b) => [b.rev, b]))
}

export function banlistForEra(era: number): Banlist | undefined {
    const rev = ERA_REVISIONS[era]
    return rev === undefined ? undefined : banlists.get(rev)
}

// GET /api/banlist の応答（区分ごとにカード名と当たる cardId）から、判定に要る名前の列だけ取り出す
export function banlistsFromApi(data: unknown): Banlist[] {
    const eras = (data as { eras?: unknown })?.eras
    if (!Array.isArray(eras)) return []
    const names = (rows: unknown): string[] =>
        Array.isArray(rows)
            ? rows.flatMap((r) => (typeof (r as { name?: unknown })?.name === "string" ? [(r as { name: string }).name] : []))
            : []
    return eras.flatMap((e) => {
        const row = e as { rev?: unknown; from?: unknown; to?: unknown; banned?: unknown; limit1?: unknown }
        if (typeof row.rev !== "number") return []
        return [{
            rev: row.rev,
            from: typeof row.from === "string" ? row.from : "",
            to: typeof row.to === "string" ? row.to : "",
            banned: names(row.banned),
            limit1: names(row.limit1),
        }]
    })
}

// 外から来た値（socket・HTTP の payload）の検査。未指定は制限なし（現行クライアント互換）。
// 形が違うものは黙って制限なしに落とさず、エラー文で弾く
export function parseRegulation(value: unknown): { regulation: Regulation } | { error: string } {
    if (value === undefined) return { regulation: NO_REGULATION }
    if (typeof value !== "object" || value === null) return { error: "禁止・制限の指定が不正です" }
    const kind = (value as { kind?: unknown }).kind
    if (kind === "none") return { regulation: NO_REGULATION }
    if (kind === "era") {
        const era = (value as { era?: unknown }).era
        if (typeof era === "number" && Number.isInteger(era) && era >= 0 && era < ERAS.length) {
            return { regulation: { kind: "era", era } }
        }
    }
    return { error: "禁止・制限の指定が不正です" }
}

// 待ち行列を分けるためのキー（同じ選択同士だけ組む）
export function regulationKey(regulation: Regulation): string {
    return regulation.kind === "none" ? "none" : `era${regulation.era}`
}

export function regulationLabel(regulation: Regulation): string {
    return regulation.kind === "none" ? "制限なし" : ERAS[regulation.era]?.heading ?? "時代指定"
}

// デッキが時代の禁止・制限を通るか。問題をすべて配列で返す（問題がなければ空配列）。
// 制限なしは常に空配列（ケルル・ベロスの禁止は現行経路 deckPolicy.ts が持つ）。
// 時代指定時は改定の一覧だけが正で、ケルル・ベロスも一覧に無ければ入れられる（2026-12-17）
export function regulationProblems(cards: Record<string, number>, regulation: Regulation): string[] {
    if (regulation.kind === "none") return []
    const heading = ERAS[regulation.era]?.heading
    if (heading === undefined) return ["禁止・制限の指定が不正です"]
    const banlist = banlistForEra(regulation.era)
    if (!banlist) return [`${heading}の禁止・制限データがありません`]
    const banned = new Set(banlist.banned)
    const limit1 = new Set(banlist.limit1)
    const problems: string[] = []
    const reportedBanned = new Set<string>()
    const byName = new Map<string, number>()
    for (const [cardId, count] of Object.entries(cards)) {
        if (count <= 0) continue
        let name: string
        try {
            name = card(cardId).name
        } catch {
            problems.push(`存在しないカードIDが含まれています: ${cardId}`)
            continue
        }
        const eraIndex = eraIndexOfCardId(cardId)
        if (eraIndex === null) {
            problems.push(`${name}は${heading}の時代区分に入らないカードです`)
            continue
        }
        if (eraIndex > regulation.era) {
            problems.push(`${name}は${heading}より後のカードです`)
            continue
        }
        if (banned.has(name)) {
            if (!reportedBanned.has(name)) {
                reportedBanned.add(name)
                problems.push(`${name}は${heading}の禁止カードです`)
            }
            continue
        }
        byName.set(name, (byName.get(name) ?? 0) + count)
    }
    for (const [name, count] of byName) {
        if (limit1.has(name) && count > 1) {
            problems.push(`${name}は${heading}の制限カード＜1＞です（1枚まで、現在${count}枚）`)
        }
    }
    return problems
}

// デッキが時代の禁止・制限を通るか。問題があれば先頭のエラー文、なければ null
export function checkRegulation(cards: Record<string, number>, regulation: Regulation): string | null {
    return regulationProblems(cards, regulation)[0] ?? null
}

// おまかせ抽選の候補を、その regulation を通るデッキだけに絞る（判定はここ、クライアントは呼ぶだけ）
export function decksPassingRegulation<T extends { cards: Record<string, number> }>(
    candidates: readonly T[],
    regulation: Regulation,
): T[] {
    return candidates.filter((c) => checkRegulation(c.cards, regulation) === null)
}
