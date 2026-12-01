// 突き合わせの前の正規化（docs/design/EFFECT_COMPILER.md §5.1.1）。
// 足してよいのは「比べない欄」と「ハンドラが既定値として読んでいる欄の省略」だけ。
// 構造の書き換え（sequence の平坦化など）はしない
import type { EffectDef } from "../../server/src/type"

export type NormalizeRule = {
    id: string
    what: string // どの欄の何を既定値として扱うか
    evidence: string // ハンドラが「無いときはこの値」と読んでいる箇所（grep -rn で確認済みの行のみ）
    apply: (effect: Record<string, unknown>) => void
}

// 各規則の evidence はすべて 2026-11 時点のハンドラの行。ハンドラが既定値を読む形を変えたら
// この表も追従する（読まなくなった規則はここから消す）
export const NORMALIZE_RULES: NormalizeRule[] = [
    {
        id: "ignore-id",
        what: "id を比べない（コンパイラ側は cli が cardId-eN で振るため、両側で同じ形式にならない）",
        evidence: "scripts/effect-compiler/types.ts:33「id は cli が cardId-eN で振る」＋ docs/design/EFFECT_COMPILER.md §5.1.1（比べない欄は id だけ）",
        apply: (e) => {
            delete e.id
        },
    },
    {
        id: "optional-falsy",
        what: "optional が falsy のとき省略に等しい（ハンドラは真偽として読む）",
        evidence: "server/src/logic/triggers.ts:536 `if (effect.optional && state.interactiveTargets)`（無いときは false として読む）",
        apply: (e) => {
            if ("optional" in e && !e.optional) delete e.optional
        },
    },
    {
        id: "keyword-count-1",
        what: "kind:\"keyword\" の count:1 は省略に等しい（【暴風】の対象数）",
        evidence: "server/src/logic/EffectModules.ts:1060 `(entry.count ?? 1)`",
        apply: (e) => {
            if (e.kind === "keyword" && e.count === 1) delete e.count
        },
    },
    {
        id: "coloras-target-self",
        what: "kind:\"colorAs\" の target:\"self\" は省略に等しい",
        evidence: "server/src/logic/state/continuous.ts:559-562（target が \"ownAll\"/\"ownNexusesAll\" 以外のとき対象は [source]＝self として読む）",
        apply: (e) => {
            if (e.kind === "colorAs" && e.target === "self") delete e.target
        },
    },
    {
        id: "nexusasspiritduringattackstep-mincores-1",
        what: "kind:\"nexusAsSpiritDuringAttackStep\" の minCores:1 は省略に等しい",
        evidence: "server/src/logic/PhaseManager.ts:26 `const minCores = effect.minCores ?? 1`",
        apply: (e) => {
            if (e.kind === "nexusAsSpiritDuringAttackStep" && e.minCores === 1) delete e.minCores
        },
    },
    {
        id: "treatownnexusesasspiritsthisturn-mincores-1",
        what: "アクション treatOwnNexusesAsSpiritsThisTurn の minCores:1 は省略に等しい",
        evidence: "server/src/logic/actions/grant.ts:499 `const minCores = action.minCores ?? 1`",
        apply: (e) => {
            const action = e.action as Record<string, unknown> | undefined
            if (action?.type === "treatOwnNexusesAsSpiritsThisTurn" && action.minCores === 1) delete action.minCores
        },
    },
    {
        id: "refresh-count-1",
        what: "アクション refresh の count:1 は省略に等しい",
        evidence: "server/src/logic/actions/exhaustRefresh.ts:685 `const count = action.count ?? 1`",
        apply: (e) => {
            const action = e.action as Record<string, unknown> | undefined
            if (action?.type === "refresh" && action.count === 1) delete action.count
        },
    },
]

function deepClone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T
}

// 比べる前の正規化。手書き（EffectDef）にもコンパイル結果（CompiledEntry.effect）にも使う
export function normalizeEffect<T extends object>(effect: T): T {
    const clone = deepClone(effect) as unknown as Record<string, unknown>
    for (const rule of NORMALIZE_RULES) rule.apply(clone)
    return clone as unknown as T
}
