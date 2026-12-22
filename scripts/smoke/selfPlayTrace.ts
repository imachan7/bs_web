// 自己対戦の再現記録（#1670）。エンジンは変えず、テスト側で Math.random を
// 種付き乱数に差し替える。種を毎回出し、環境変数で同じ種を渡せば同じ対戦になる
import type { GameState, PlayerId } from "./helpers"

export const SMOKE_SEED_ENV = "SMOKE_SEED"

// 環境変数の種を読む。未指定は null（呼び出し側がその場で決めて出す）。
// 整数でない値は、黙って別の対戦にしないため例外にする
export function parseSmokeSeed(raw: string | undefined): number | null {
    if (raw === undefined || raw === "") return null
    const seed = Number(raw)
    if (!Number.isInteger(seed)) {
        throw new Error(`${SMOKE_SEED_ENV} は整数で指定してください（受け取った値: ${raw}）`)
    }
    return seed
}

// mulberry32。同じ種なら同じ列になる
export function makeSeededRandom(seed: number): () => number {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

export interface SeededRandom {
    seed: number
    fromEnv: boolean
    restore: () => void
}

// Math.random を種付き乱数に差し替える。環境変数が無ければ元の乱数で種を決めるので、
// 普段の自己対戦は毎回違う対戦のまま、落ちたときだけ種で再現できる
export function installSeededRandom(): SeededRandom {
    const original = Math.random
    const envSeed = parseSmokeSeed(process.env[SMOKE_SEED_ENV])
    const seed = envSeed ?? Math.floor(original() * 2147483648)
    Math.random = makeSeededRandom(seed)
    return {
        seed,
        fromEnv: envSeed !== null,
        restore: () => {
            Math.random = original
        },
    }
}

function boardLines(state: GameState): string[] {
    const lines: string[] = [
        `ターン${state.turn} ${state.phase} ターンプレイヤー${state.turnPlayer} 勝者${state.winner ?? "なし"}`,
    ]
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        lines.push(
            `${pid}: ライフ${p.life} リザーブ${p.reserve} トラッシュコア${p.trashCores} ` +
                `手札${p.hand.length}枚 山札${p.deck.length}枚 [ソウルコア]の置き場=${JSON.stringify(p.soulCore)}`,
        )
        const zones = [
            ["スピリット", p.field.spirits],
            ["アルティメット", p.field.ultimates],
            ["ネクサス", p.field.nexuses],
            ["合体ブレイヴ", p.field.combinedBraves],
        ] as const
        for (const [zone, insts] of zones) {
            for (const inst of insts) {
                lines.push(
                    `  ${zone} ${inst.cardId} ${inst.instanceId} コア${inst.cores} ` +
                        `soulCoreOn=${inst.soulCoreOn === true} 疲労=${inst.isRested}`,
                )
            }
        }
    }
    return lines
}

// 不変条件違反の記録。種・再現の渡し方・最後の30手・盤面をまとめて出す
export function formatSoulCoreViolation(
    state: GameState,
    problem: string,
    seed: number,
    recentMoves: string[],
): string {
    const moves = recentMoves.length > 0 ? recentMoves.slice(-30) : state.log.slice(-30)
    return [
        `[自己対戦の記録] 不変条件違反: ${problem}`,
        `乱数の種: ${seed}（再現: ${SMOKE_SEED_ENV}=${seed} npx tsx scripts/smoke/part1387.ts）`,
        `最後の${moves.length}手の行動記録:`,
        ...moves.map((m) => `  ${m}`),
        "違反した時点の盤面:",
        ...boardLines(state).map((l) => `  ${l}`),
    ].join("\n")
}
