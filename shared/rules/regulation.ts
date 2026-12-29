// 時代ごとの禁止・制限（#1292。設計は docs/design/BANLIST_ERA.md）。
// 対戦の条件は「from（この時代から）・to（この時代まで）・banlist（to の時代の改定の禁止・制限＜1＞を掛けるか）」の組（#1483）。
// 制限＜2＞と禁止ペアは使う6回分とも0件なので、型にも判定にも持たない（出てきたときに足す。2026-12-17）
import { card } from "../cardDb"
import { ERAS, eraIndexOfCardId } from "../deckEra"

// banlist:true は to 指定があるときだけ（改定データは to の時代のものを使うため）。
// 書けない組み合わせは判別共用体で塞ぐ。from > to は型で塞げないので parseRegulation で弾く
export type Regulation =
    | { from: number | null; to: null; banlist: false }
    | { from: number | null; to: number; banlist: boolean }

export const NO_REGULATION: Regulation = { from: null, to: null, banlist: false }

// 制限なし（範囲の指定も banlist も無い）か。「制限なし」の判定は全部これに寄せる
export function isNoRegulation(regulation: Regulation): boolean {
    return regulation.from === null && regulation.to === null && !regulation.banlist
}

// 改定データ1回分（data/banlist/rev<NN>.json の形。指定はカード名で、同名の別番号もまとめて効く）
export interface Banlist {
    rev: number
    from: string
    to: string
    banned: string[]
    limit1: string[]
    limit20: string[] // 何枚でも入れられるカードへの「20枚まで」（第18回から。BooBooマン）
}

// 時代（ERAS の並び）→ 使う改定番号。編の終わり時点の改定。
// 編だけ先に足して改定の一覧がまだ無い時代では「禁止・制限あり」を選べない（eraHasBanlist）
export const ERA_REVISIONS: readonly number[] = [3, 5, 9, 11, 12, 14, 16, 19, 22, 25]

export function eraHasBanlist(era: number): boolean {
    return ERA_REVISIONS[era] !== undefined
}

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
        const row = e as { rev?: unknown; from?: unknown; to?: unknown; banned?: unknown; limit1?: unknown; limit20?: unknown }
        if (typeof row.rev !== "number") return []
        return [{
            rev: row.rev,
            from: typeof row.from === "string" ? row.from : "",
            to: typeof row.to === "string" ? row.to : "",
            banned: names(row.banned),
            limit1: names(row.limit1),
            limit20: names(row.limit20),
        }]
    })
}

// 外から来た値（socket・HTTP の payload）の検査。未指定は制限なし（現行クライアント互換）。
// 旧い形 {kind:"none"}・{kind:"era",era}（キャッシュの古い画面・保存された選択）は新しい形に読み替える。
// 形が違うものは黙って制限なしに落とさず、エラー文で弾く
export function parseRegulation(value: unknown): { regulation: Regulation } | { error: string } {
    if (value === undefined) return { regulation: NO_REGULATION }
    if (typeof value !== "object" || value === null) return { error: "禁止・制限の指定が不正です" }
    const v = value as { kind?: unknown; era?: unknown; from?: unknown; to?: unknown; banlist?: unknown }
    if (v.kind === "none") return { regulation: NO_REGULATION }
    if (v.kind === "era") {
        if (isEraIndex(v.era)) return { regulation: { from: null, to: v.era, banlist: true } }
        return { error: "禁止・制限の指定が不正です" }
    }
    if (v.kind !== undefined) return { error: "禁止・制限の指定が不正です" }
    const from = v.from === null ? null : isEraIndex(v.from) ? v.from : undefined
    const to = v.to === null ? null : isEraIndex(v.to) ? v.to : undefined
    if (from === undefined || to === undefined || typeof v.banlist !== "boolean") {
        return { error: "禁止・制限の指定が不正です" }
    }
    if (v.banlist && to === null) return { error: "禁止・制限の指定が不正です" }
    if (from !== null && to !== null && from > to) return { error: "禁止・制限の指定が不正です" }
    return { regulation: to === null ? { from, to: null, banlist: false } : { from, to, banlist: v.banlist } }
}

function isEraIndex(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < ERAS.length
}

// 待ち行列を分けるためのキー（条件の組がまったく同じ人どうしだけ組む）
export function regulationKey(regulation: Regulation): string {
    if (isNoRegulation(regulation)) return "none"
    return `f${regulation.from ?? "-"}t${regulation.to ?? "-"}b${regulation.banlist ? 1 : 0}`
}

// 条件がそのまま読める表示用のラベル
export function regulationLabel(regulation: Regulation): string {
    if (isNoRegulation(regulation)) return "制限なし"
    const fromHeading = regulation.from === null ? null : ERAS[regulation.from]?.heading
    const toHeading = regulation.to === null ? null : ERAS[regulation.to]?.heading
    const range =
        fromHeading && toHeading
            ? `${fromHeading}から${toHeading}まで`
            : fromHeading
              ? `${fromHeading}から`
              : toHeading
                ? `${toHeading}まで`
                : "時代指定"
    return `${range}（禁止・制限${regulation.banlist ? "あり" : "なし"}）`
}

// デッキが対戦の条件を通るか。問題をすべて配列で返す（問題がなければ空配列）。
// 制限なしは常に空配列（ケルル・ベロスの禁止は validateDeckCards が持つ。banlist なし全体に当てる。2026-12-18）。
// banlist ありのときは改定の一覧だけが正で、ケルル・ベロスも一覧に無ければ入れられる（2026-12-17）
export function regulationProblems(cards: Record<string, number>, regulation: Regulation): string[] {
    if (isNoRegulation(regulation)) return []
    const fromHeading = regulation.from === null ? null : ERAS[regulation.from]?.heading
    const toHeading = regulation.to === null ? null : ERAS[regulation.to]?.heading
    if ((regulation.from !== null && fromHeading === undefined) || (regulation.to !== null && toHeading === undefined)) {
        return ["禁止・制限の指定が不正です"]
    }
    // banlist ありのときだけ改定データを引く（なしでは禁止・制限を一切見ないので、データ無しでも止めない）
    const banlist = regulation.banlist ? banlistForEra(regulation.to) : undefined
    if (regulation.banlist && !banlist) return [`${toHeading}の禁止・制限データがありません`]
    const banned = new Set(banlist?.banned ?? [])
    const limit1 = new Set(banlist?.limit1 ?? [])
    const limit20 = new Set(banlist?.limit20 ?? [])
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
            // from・to のどちらかを指定したら「その他」は使えない
            problems.push(
                toHeading !== null
                    ? `${name}は${toHeading}の時代区分に入らないカードです`
                    : `${name}は時代区分に入らないカードです（${fromHeading}からの対戦では使えません）`,
            )
            continue
        }
        if (regulation.from !== null && eraIndex < regulation.from) {
            problems.push(`${name}は${fromHeading}より前のカードです`)
            continue
        }
        if (regulation.to !== null && eraIndex > regulation.to) {
            problems.push(`${name}は${toHeading}より後のカードです`)
            continue
        }
        if (banned.has(name)) {
            if (!reportedBanned.has(name)) {
                reportedBanned.add(name)
                problems.push(`${name}は${toHeading}の禁止カードです`)
            }
            continue
        }
        byName.set(name, (byName.get(name) ?? 0) + count)
    }
    for (const [name, count] of byName) {
        if (limit1.has(name) && count > 1) {
            problems.push(`${name}は${toHeading}の制限カード＜1＞です（1枚まで、現在${count}枚）`)
        }
        if (limit20.has(name) && count > 20) {
            problems.push(`${name}は${toHeading}の制限カード＜20＞です（20枚まで、現在${count}枚）`)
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
