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

// 入れ子になったアクション（sequence / if / pay）も同じハンドラで実行されるため再帰的に辿る
function walkActions(a: unknown, fn: (obj: Record<string, unknown>) => void): void {
    if (!a || typeof a !== "object") return
    const obj = a as Record<string, unknown>
    fn(obj)
    if (obj.type === "sequence" && Array.isArray(obj.actions)) {
        for (const sub of obj.actions) walkActions(sub, fn)
    } else if (obj.type === "if") {
        walkActions(obj.then, fn)
        walkActions(obj.else, fn)
    } else if (obj.type === "pay") {
        walkActions(obj.cost, fn)
        walkActions(obj.then, fn)
    }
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
            walkActions(e.action, (action) => {
                if (action.type === "treatOwnNexusesAsSpiritsThisTurn" && action.minCores === 1) delete action.minCores
            })
        },
    },
    {
        id: "refresh-count-1",
        what: "アクション refresh の count:1 は省略に等しい",
        evidence: "server/src/logic/actions/exhaustRefresh.ts:685 `const count = action.count ?? 1`",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type === "refresh" && action.count === 1) delete action.count
            })
        },
    },
    {
        id: "return-deck-count-1",
        what: "アクション return の to:\"deckTop\"/\"deckBottom\" の count:1 は省略に等しい（手札に戻す方は count 必須のため対象外）",
        evidence: "server/src/logic/actions/bounce.ts:732 `const count = action.count ?? 1`（returnToDeck。deckTop・deckBottom の両方）・:418 `(action.count ?? 1)`（bounceNexusOnly）",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type === "return" && (action.to === "deckTop" || action.to === "deckBottom") && action.count === 1) delete action.count
            })
        },
    },
    {
        id: "removecores-default-side-from-to",
        what: "アクション removeCores の side:\\\"opponent\\\"・from:[\\\"spirit\\\"]・to:\\\"reserve\\\" は省略に等しい",
        evidence: "server/src/logic/actions/removeCores.ts:212 `pidsFor(action.side ?? \\\"opponent\\\", …)`・:294 `action.from ?? [\\\"spirit\\\"]`・:249 `action.to ?? \\\"reserve\\\"`（他の経路でも同じ既定値：:305・:368・:379・:625・:631）",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type !== "removeCores") return
                if (action.side === "opponent") delete action.side
                if (JSON.stringify(action.from) === JSON.stringify(["spirit"])) delete action.from
                if (action.to === "reserve") delete action.to
            })
        },
    },
    {
        id: "placecores-target-one",
        what: "アクション placeCores の target:\\\"one\\\" は省略に等しい",
        evidence: "server/src/logic/actions/placeCores.ts:297-299（target が \\\"self\\\"/\\\"all\\\" 以外のときの既定の分岐。コメント「\\\"one\\\"（既定）」と `const picks = action.targets ?? 1`）",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type === "placeCores" && action.target === "one") delete action.target
            })
        },
    },
    {
        id: "timedeffect-count-1",
        what: "アクション timedEffect の count:1 は省略に等しい",
        evidence: "server/src/logic/actions/timedEffect.ts:1273 `(action.count ?? 1)`・:866 `typeof action.count === \\\"number\\\" ? action.count : 1`（count:1 と省略は同じ1体分として読む）",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type === "timedEffect" && action.count === 1) delete action.count
            })
        },
    },
    {
        id: "bpminus-count-1",
        what: "アクション bpMinus の count:1 は省略に等しい",
        evidence: "server/src/logic/actions/buff.ts:82 `(action.count ?? 1)`（count:1 と省略は同じ1体分として読む）",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type === "bpMinus" && action.count === 1) delete action.count
            })
        },
    },
    {
        id: "removecores-target-one",
        what: "アクション removeCores の target:\"one\"・（1体指定のときの）targets:1 は省略に等しい",
        evidence: "server/src/logic/actions/removeCores.ts:405-409 defaultTarget（from が spirit/field/nexus を含むとき既定は \"one\"）・:760 `const picks = action.targets ?? 1`",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type !== "removeCores") return
                const from = (action.from as string[] | undefined) ?? ["spirit"]
                const hasUnit = from.includes("spirit") || from.includes("field") || from.includes("nexus")
                if (hasUnit && action.target === "one") delete action.target
                if (hasUnit && action.target === undefined && action.targets === 1) delete action.targets
            })
        },
    },
    {
        id: "pick-color-single-element",
        what: "moveCards の pick.color の1要素配列は文字列と同じ意味",
        evidence: "server/src/logic/actions/revealAction.ts:120 `Array.isArray(pick.color) ? pick.color : [pick.color]`",
        apply: (e) => {
            walkActions(e.action, (action) => {
                const pick = action.pick as Record<string, unknown> | undefined
                if (pick && Array.isArray(pick.color) && pick.color.length === 1) pick.color = pick.color[0]
            })
        },
    },
    {
        id: "return-decktop-nexus-count-1",
        what: "アクション return の to:\\\"deckTop\\\"・nexus:\\\"only\\\" の count:1 は省略に等しい",
        evidence: "server/src/logic/actions/bounce.ts:418（ネクサス戻しのハンドラ。`for (let i = action.bounceProgress ?? 0; i < (action.count ?? 1); i++)`）",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type === "return" && action.to === "deckTop" && action.nexus === "only" && action.count === 1) delete action.count
            })
        },
    },
    {
        id: "destroy-all-ignores-count",
        what: "アクション destroy の all:true のとき count:0 と count:1 は同じ意味（ハンドラは all のとき count を読まない）",
        evidence: "server/src/logic/actions/destroy.ts:170-172（`if (action.all) { destroyAllTargets(ctx, action); return }` と count を読む前に委譲）・:744-746（「all指定時はcountを無視」。destroyAllTargets は count を読まない）",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type === "destroy" && action.all === true && (action.count === 0 || action.count === 1)) delete action.count
            })
        },
    },
    {
        id: "symboladdgrant-count-1",
        what: "kind:\"symbolAddGrant\" の count:1 は省略に等しい",
        evidence: "server/src/logic/state/continuous.ts:949 `(effect.count ?? 1)`",
        apply: (e) => {
            if (e.kind === "symbolAddGrant" && e.count === 1) delete e.count
        },
    },
    {
        id: "discard-burst-count-1",
        what: "アクション discard の from:\"burst\" の count:1 は省略に等しい",
        evidence: "server/src/logic/actions/drawDiscard.ts:380（`if (action.from === \"burst\") discardBurstOf(...)` は count を読まず常に相手のバースト1つを破棄する）",
        apply: (e) => {
            walkActions(e.action, (action) => {
                if (action.type === "discard" && action.from === "burst" && action.count === 1) delete action.count
            })
        },
    },
    {
        id: "filter-family-single-element",
        what: "filter.family・filter.familyExclude の1要素の配列は文字列と同じ意味（配列＝いずれかのOR）",
        evidence: "shared/rules/keywordState.ts:424-427 matchesFamilyFilter（`Array.isArray(filter) ? filter.some(…) : spiritHasFamily(…, filter)`。1要素の配列は文字列と同じ判定になる）",
        apply: (e) => {
            // family/familyExclude は TargetFilter の欄で、アクションの filter・aura の filter など
            // 入れ子のどこにあっても同じ関数で読まれるため、再帰的に1要素の配列を文字列へ戻す
            const walk = (value: unknown): void => {
                if (Array.isArray(value)) {
                    for (const v of value) walk(v)
                    return
                }
                if (value === null || typeof value !== "object") return
                const obj = value as Record<string, unknown>
                for (const key of ["family", "familyExclude"]) {
                    const v = obj[key]
                    if (Array.isArray(v) && v.length === 1) obj[key] = v[0]
                }
                for (const v of Object.values(obj)) walk(v)
            }
            walk(e)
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
