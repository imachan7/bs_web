// 出来事で動いた札（破壊されたカード・Uトリガーで置かれたカード）を、moveCards.onlyEventCard の候補に運ぶ。
// 札の一覧は action に入れて渡す（中断・フレームを挟んでも一緒に運ばれる）
import type { BurstDestroyedCond, BurstDestroyedMember, CardType, EffectAction, IfCond, StackedOntoInfo } from "../type"

export function withEventCards(a: EffectAction, ids: string[]): EffectAction {
    if (a.type === "moveCards" && a.onlyEventCard) return { ...a, onlyCardIds: ids }
    if (a.type === "summon" && a.from === "hand" && a.onlyEventCard) return { ...a, onlyCardIds: ids }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withEventCards(x, ids)) }
    if (a.type === "if") return { ...a, then: withEventCards(a.then, ids), ...(a.else ? { else: withEventCards(a.else, ids) } : {}) }
    if (a.type === "pay") return { ...a, then: withEventCards(a.then, ids) }
    return a
}

// 「このバースト発動時に増えた相手のカード1枚につき」「相手の手札が1度に2枚以上増えていた」。
// 増えた枚数は宣言に載せて運び、適用の直前に count へ書き換え、burstEventCountAtLeast を真偽へ解決する。
// countCounter:"burstEventCount" を持つ action 一般が対象（placeCores＝SD28-014、return＝BS30-079-1）
export function withBurstEventCount(a: EffectAction, n: number | undefined, maxN?: number): EffectAction {
    if (n === undefined && maxN === undefined) return a
    if (n !== undefined && "countCounter" in a && a.countCounter === "burstEventCount") {
        const { countCounter: _c, ...rest } = a
        return { ...rest, count: n } as EffectAction
    }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withBurstEventCount(x, n, maxN)) }
    if (a.type === "if") {
        const single = maxN ?? n ?? 0
        const resolveCond = (cond: NonNullable<typeof a.cond>): NonNullable<typeof a.cond> => {
            if ("burstEventCountAtLeast" in cond) return single >= cond.burstEventCountAtLeast ? { allOf: [] } : { anyOf: [] }
            if ("allOf" in cond) return { allOf: cond.allOf.map(resolveCond) }
            if ("anyOf" in cond) return { anyOf: cond.anyOf.map(resolveCond) }
            return cond
        }
        const cond = a.cond !== undefined ? resolveCond(a.cond) : a.cond
        return { ...a, ...(cond !== undefined ? { cond } : {}), then: withBurstEventCount(a.then, n, maxN), ...(a.else ? { else: withBurstEventCount(a.else, n, maxN) } : {}) }
    }
    if (a.type === "pay") return { ...a, then: withBurstEventCount(a.then, n, maxN) }
    return a
}

// 「減ったライフ1つにつき〜」「自分のライフがN以上減っていたとき」。減った数は eventInfo に載せて運び、
// 適用の直前に count へ掛け合わせて書き換え、if.cond の lifeReducedAtLeast を真偽へ解決する。
// countCounter:"lifeReducedThisEvent" を持つ action 一般が対象（draw＝BS24-090、placeCores＝LM16-05-2）。
// ドローは1回でN枚（draw() を N 回呼ぶと opponentDrewByEffect・ownDrew がN回発揮される。Q22566）
export function withLifeReducedCount(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    if ("countCounter" in a && a.countCounter === "lifeReducedThisEvent") {
        const { countCounter: _c, ...rest } = a
        const unit = "count" in a && typeof a.count === "number" ? a.count : 1
        return { ...rest, count: unit * n } as EffectAction
    }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withLifeReducedCount(x, n)) }
    if (a.type === "if") {
        const resolveCond = (cond: NonNullable<typeof a.cond>): NonNullable<typeof a.cond> => {
            if ("lifeReducedAtLeast" in cond) return n >= cond.lifeReducedAtLeast ? { allOf: [] } : { anyOf: [] }
            if ("allOf" in cond) return { allOf: cond.allOf.map(resolveCond) }
            if ("anyOf" in cond) return { anyOf: cond.anyOf.map(resolveCond) }
            return cond
        }
        const cond = a.cond !== undefined ? resolveCond(a.cond) : a.cond
        return { ...a, ...(cond !== undefined ? { cond } : {}), then: withLifeReducedCount(a.then, n), ...(a.else ? { else: withLifeReducedCount(a.else, n) } : {}) }
    }
    if (a.type === "pay") return { ...a, then: withLifeReducedCount(a.then, n) }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withLifeReducedCount(x, n)) })) }
    return a
}

// fieldEvent の eventCount（「増えたカード1枚につき」など。SD52-013-2）。
// 適用の直前に countCounter:"fieldEventCount" を count へ掛け合わせて書き換える（withLifeReducedCount と同型）
export function withFieldEventCount(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    if ("countCounter" in a && a.countCounter === "fieldEventCount") {
        const { countCounter: _c, ...rest } = a
        const unit = "count" in a && typeof a.count === "number" ? a.count : 1
        return { ...rest, count: unit * n } as EffectAction
    }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withFieldEventCount(x, n)) }
    if (a.type === "if") return { ...a, then: withFieldEventCount(a.then, n), ...(a.else ? { else: withFieldEventCount(a.else, n) } : {}) }
    if (a.type === "pay") return { ...a, then: withFieldEventCount(a.then, n) }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withFieldEventCount(x, n)) })) }
    return a
}

// 「系統：「神銃」を持つスピリット状態のブレイヴに《煌臨》していたとき」（BS42-036-2 等）。
// 重ねる直前の重ね先の情報は煌臨時誘発の引数で運び、適用の直前に if.cond の stackedOnto を
// 真偽へ解決する（lifeReducedAtLeast 方式。state に一時欄を作らない）。info が無い発揮
// （『召喚時』側・煌臨でない誘発）では条件不一致＝偽。降りる範囲は
// sequence／simultaneous／if／pay（cost・then）／chooseActionMode
export function withStackedOnto(a: EffectAction, info: StackedOntoInfo | undefined): EffectAction {
    const resolveCond = (cond: IfCond): IfCond => {
        if ("stackedOnto" in cond) {
            const want = cond.stackedOnto
            const hit =
                info !== undefined &&
                info.kind === want.kind &&
                (want.whileKourin !== true || info.kourin) &&
                (want.family === undefined || info.families.includes(want.family)) &&
                (want.team === undefined || info.teams.includes(want.team)) &&
                (want.nameContains === undefined || info.names.some((n) => n.includes(want.nameContains!))) &&
                (want.allColors === undefined || want.allColors.every((col) => info.colors.includes(col))) &&
                (want.maxCost === undefined || info.cost <= want.maxCost)
            return hit ? { allOf: [] } : { anyOf: [] }
        }
        if ("allOf" in cond) {
            const subs = cond.allOf.map(resolveCond)
            return subs.every((s, i) => s === cond.allOf[i]) ? cond : { allOf: subs }
        }
        if ("anyOf" in cond) {
            const subs = cond.anyOf.map(resolveCond)
            return subs.every((s, i) => s === cond.anyOf[i]) ? cond : { anyOf: subs }
        }
        return cond
    }
    if (a.type === "sequence" || a.type === "simultaneous") {
        const actions = a.actions.map((x) => withStackedOnto(x, info))
        return actions.every((x, i) => x === a.actions[i]) ? a : { ...a, actions }
    }
    if (a.type === "if") {
        const cond = a.cond !== undefined ? resolveCond(a.cond) : a.cond
        const then = withStackedOnto(a.then, info)
        const els = a.else ? withStackedOnto(a.else, info) : a.else
        return cond === a.cond && then === a.then && els === a.else
            ? a
            : { ...a, ...(cond !== undefined ? { cond } : {}), then, ...(els ? { else: els } : {}) }
    }
    if (a.type === "pay") {
        const cost = withStackedOnto(a.cost, info)
        const then = withStackedOnto(a.then, info)
        return cost === a.cost && then === a.then ? a : { ...a, cost, then }
    }
    if (a.type === "chooseActionMode") {
        const modes = a.modes.map((m) => {
            const actions = m.actions.map((x) => withStackedOnto(x, info))
            const cond = m.cond !== undefined ? resolveCond(m.cond) : m.cond
            return actions.every((x, i) => x === m.actions[i]) && cond === m.cond
                ? m
                : { ...m, actions, ...(cond !== undefined ? { cond } : {}) }
        })
        return modes.every((m, i) => m === a.modes[i]) ? a : { ...a, modes }
    }
    return a
}

// 「増えたコア1個につき」。増えた数は出来事の引数で運び、適用の直前に count へ掛け合わせて書き換える。
// countCounter:"coresGainedThisEvent" を持つ action 一般が対象
export function withCoresGainedCount(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    if ("countCounter" in a && a.countCounter === "coresGainedThisEvent") {
        const { countCounter: _c, ...rest } = a
        const unit = "count" in a && typeof a.count === "number" ? a.count : 1
        return { ...rest, count: unit * n } as EffectAction
    }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withCoresGainedCount(x, n)) }
    if (a.type === "if") return { ...a, then: withCoresGainedCount(a.then, n), ...(a.else ? { else: withCoresGainedCount(a.else, n) } : {}) }
    if (a.type === "pay") return { ...a, then: withCoresGainedCount(a.then, n) }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withCoresGainedCount(x, n)) })) }
    return a
}

// sequence.bindCount で解決開始時に1回だけ数えた値を、actions 内の countCounter:"boundCount" へ展開して運ぶ（BS34-009-2）
export function withBoundCount(a: EffectAction, n: number): EffectAction {
    if ("countCounter" in a && a.countCounter === "boundCount") {
        const { countCounter: _c, ...rest } = a
        const unit = "count" in a && typeof a.count === "number" ? a.count : 1
        return { ...rest, count: unit * n } as EffectAction
    }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withBoundCount(x, n)) }
    if (a.type === "if") return { ...a, then: withBoundCount(a.then, n), ...(a.else ? { else: withBoundCount(a.else, n) } : {}) }
    if (a.type === "pay") return { ...a, then: withBoundCount(a.then, n) }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withBoundCount(x, n)) })) }
    return a
}

// 「破壊されたスピリットのコストと同じ枚数」。コストは eventInfo に載せて運び、適用の直前に discard の count へ書き換える。
// if の中の discard にも届く（同じ出来事の中だけで使う）
export function withEventSubjectCost(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    if (a.type === "discard" && a.side !== "either" && a.countCounter === "eventSubjectCost") {
        const { countCounter: _c, ...rest } = a
        return { ...rest, count: n }
    }
    if (a.type === "sequence") return { ...a, actions: a.actions.map((x) => withEventSubjectCost(x, n)) }
    if (a.type === "if") return { ...a, then: withEventSubjectCost(a.then, n), ...(a.else ? { else: withEventSubjectCost(a.else, n) } : {}) }
    return a
}

// 「このバースト発動時に『このブレイヴの召喚時』効果が発揮されていたら」（BSC17-006-2。F6）。
// 発生源の種別は eventInfo.summonSourceType → 宣言（DeclaredBurst.summonSourceType）に載せて運び、
// 適用の直前に if の条件を真偽へ解決する（盤面を後から読まない）。出来事が無い発動（条件無視）は偽
export function withBurstSummonSourceType(a: EffectAction, sourceType: CardType | undefined): EffectAction {
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withBurstSummonSourceType(x, sourceType)) }
    if (a.type === "if") {
        const cond = a.cond !== undefined && "burstSummonSourceType" in a.cond ? (a.cond.burstSummonSourceType === sourceType ? { allOf: [] } : { anyOf: [] }) : a.cond
        return { ...a, ...(cond !== undefined ? { cond } : {}), then: withBurstSummonSourceType(a.then, sourceType), ...(a.else ? { else: withBurstSummonSourceType(a.else, sourceType) } : {}) }
    }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withBurstSummonSourceType(x, sourceType)) })) }
    return a
}

// 「起導でこのバーストが発動していたら」（BS32）。発動の経路は activateBurstCard の引数で運び、
// 適用の直前に if の条件を真偽へ解決する（盤面を後から読まない。state の一時欄に置かない）。
// 通常条件・起導でない条件無視発動は via が無いので偽（Q453。後続はそのまま続行する）。
// 降りる範囲は sequence／simultaneous／if／chooseActionMode（withBurstSummonSourceType と同じ）。
// 範囲外（pay の then 等）に書かれた burstActivatedVia は validate-cards が落とす
export function withBurstActivatedVia(a: EffectAction, via: "kido" | undefined): EffectAction {
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withBurstActivatedVia(x, via)) }
    if (a.type === "if") {
        const resolveCond = (cond: NonNullable<typeof a.cond>): NonNullable<typeof a.cond> => {
            if ("burstActivatedVia" in cond) return cond.burstActivatedVia === via ? { allOf: [] } : { anyOf: [] }
            if ("allOf" in cond) return { allOf: cond.allOf.map(resolveCond) }
            if ("anyOf" in cond) return { anyOf: cond.anyOf.map(resolveCond) }
            return cond
        }
        const cond = a.cond !== undefined ? resolveCond(a.cond) : a.cond
        return { ...a, ...(cond !== undefined ? { cond } : {}), then: withBurstActivatedVia(a.then, via), ...(a.else ? { else: withBurstActivatedVia(a.else, via) } : {}) }
    }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withBurstActivatedVia(x, via)) })) }
    return a
}

// 「このバーストが手札から発動していたら」（BS38-076・RV021・RV041。F21）。
// 発動元のゾーンは宣言・直接発動の origin から運び、適用の直前に if の条件を真偽へ解決する（state の一時欄に置かない）。
// 降りる範囲は withBurstActivatedVia と同じ（sequence／simultaneous／if／chooseActionMode）。範囲外は validate-cards が落とす
export function withBurstActivatedFromHand(a: EffectAction, fromHand: boolean): EffectAction {
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withBurstActivatedFromHand(x, fromHand)) }
    if (a.type === "if") {
        const resolveCond = (cond: NonNullable<typeof a.cond>): NonNullable<typeof a.cond> => {
            if ("burstActivatedFromHand" in cond) return fromHand ? { allOf: [] } : { anyOf: [] }
            if ("allOf" in cond) return { allOf: cond.allOf.map(resolveCond) }
            if ("anyOf" in cond) return { anyOf: cond.anyOf.map(resolveCond) }
            return cond
        }
        const cond = a.cond !== undefined ? resolveCond(a.cond) : a.cond
        return { ...a, ...(cond !== undefined ? { cond } : {}), then: withBurstActivatedFromHand(a.then, fromHand), ...(a.else ? { else: withBurstActivatedFromHand(a.else, fromHand) } : {}) }
    }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withBurstActivatedFromHand(x, fromHand)) })) }
    return a
}

// 【起導】で発動したバースト効果の action 群に kidoBurst の印を付ける（BS38-005。Q6103・Q6104）。
// バースト効果本体だけに刻印し、thenPay で後から解決するマジックのフラッシュ/メイン効果には付けない
export function stampKidoBurst(a: EffectAction): EffectAction {
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map(stampKidoBurst) }
    if (a.type === "if") return { ...a, then: stampKidoBurst(a.then), ...(a.else !== undefined ? { else: stampKidoBurst(a.else) } : {}) }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map(stampKidoBurst) })) }
    if (a.type === "pay") return { ...a, then: stampKidoBurst(a.then), kidoBurst: true } as unknown as EffectAction
    return { ...a, kidoBurst: true } as unknown as EffectAction
}

// 破壊後バーストの破壊メンバー判定（burst.condition と IfCond の両方から使う。BSC24-050-1）。
// 同時破壊のうち1体でも指定（色OR・コスト・系統OR・名前部分一致／名前扱い）をすべて満たせば真
export function matchesBurstDestroyed(cond: BurstDestroyedCond, members: BurstDestroyedMember[] | undefined): boolean {
    const { colors, minCost, family, nameContains } = cond
    const fam = family === undefined ? undefined : Array.isArray(family) ? family : [family]
    return (members ?? []).some(
        (m) =>
            (colors === undefined || colors.some((c) => m.colors.includes(c))) &&
            (minCost === undefined || m.cost >= minCost) &&
            (fam === undefined || fam.some((f) => m.families.includes(f))) &&
            (nameContains === undefined || m.name.includes(nameContains) || (m.namesAs ?? []).some((n) => n.includes(nameContains))),
    )
}

// バースト効果内の if 条件 { burstDestroyed } を宣言記録の members から真偽へ解決する。
// 起導など条件無視発動時は members が undefined で偽になる。降りる範囲は withBurstActivatedVia と同じ
export function withBurstDestroyed(a: EffectAction, members: BurstDestroyedMember[] | undefined): EffectAction {
    // 「消滅/破壊された自分のスピリットすべてのコストを合計し、それと同じ枚数」（BS47-RV006）。
    // 合計は members のうちスピリットだけ（アルティメットは数えない。場に残したブレイヴは除く）から作る。
    // 条件無視発動では members が無く0
    if ("countCounter" in a && a.countCounter === "burstEventCostTotal") {
        const { countCounter: _c, ...rest } = a
        const unit = "count" in a && typeof a.count === "number" ? a.count : 1
        return { ...rest, count: unit * (members ?? []).filter((m) => m.type === "spirit").reduce((sum, m) => sum + m.cost, 0) } as EffectAction
    }
    if (a.type === "sequence" || a.type === "simultaneous") return { ...a, actions: a.actions.map((x) => withBurstDestroyed(x, members)) }
    if (a.type === "if") {
        const resolveCond = (cond: NonNullable<typeof a.cond>): NonNullable<typeof a.cond> => {
            if ("burstDestroyed" in cond) return matchesBurstDestroyed(cond.burstDestroyed, members) ? { allOf: [] } : { anyOf: [] }
            if ("allOf" in cond) return { allOf: cond.allOf.map(resolveCond) }
            if ("anyOf" in cond) return { anyOf: cond.anyOf.map(resolveCond) }
            return cond
        }
        const cond = a.cond !== undefined ? resolveCond(a.cond) : a.cond
        return { ...a, ...(cond !== undefined ? { cond } : {}), then: withBurstDestroyed(a.then, members), ...(a.else ? { else: withBurstDestroyed(a.else, members) } : {}) }
    }
    if (a.type === "chooseActionMode") return { ...a, modes: a.modes.map((m) => ({ ...m, actions: m.actions.map((x) => withBurstDestroyed(x, members)) })) }
    if (a.type === "pay") return { ...a, then: withBurstDestroyed(a.then, members) }
    return a
}

// 「オープンしたカードのコスト合計」（BS36-047。Q5919）。合計は eventInfo に載せて運び、
// 適用の直前に filter.maxCostAsOpenedTotal を cost.max へ、countCounter:"openedCostTotal" を
// count へ書き換える。出来事の外で書かれた分は束縛されず、filter は対象なし・count は0になる
export function withOpenedCostTotal(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    const bind = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(bind)
        if (v === null || typeof v !== "object") return v
        const o = v as Record<string, unknown>
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) out[k] = bind(x)
        const f = out.filter as Record<string, unknown> | undefined
        if (f && f.maxCostAsOpenedTotal === true) {
            const { maxCostAsOpenedTotal: _m, ...rest } = f
            const cost = (rest.cost as Record<string, unknown> | undefined) ?? {}
            out.filter = { ...rest, cost: { ...cost, max: typeof cost.max === "number" ? Math.min(cost.max, n) : n } }
        }
        if (out.countCounter === "openedCostTotal") {
            delete out.countCounter
            const unit = typeof out.count === "number" ? out.count : 1
            out.count = unit * n
        }
        return out
    }
    return bind(a) as EffectAction
}

// 発動したバーストのカードのコスト以下（BS38-044-2。F17）。コストは eventInfo.burstCost に載せて運び、
// 適用の直前に filter.maxCostAsBurstEvent を cost.max へ書き換える。出来事の外で書かれた分は束縛されず対象なしになる
export function withBurstCost(a: EffectAction, n: number | undefined): EffectAction {
    if (n === undefined) return a
    const bind = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(bind)
        if (v === null || typeof v !== "object") return v
        const o = v as Record<string, unknown>
        const out: Record<string, unknown> = {}
        for (const [k, x] of Object.entries(o)) out[k] = bind(x)
        const f = out.filter as Record<string, unknown> | undefined
        if (f && f.maxCostAsBurstEvent === true) {
            const { maxCostAsBurstEvent: _m, ...rest } = f
            const cost = (rest.cost as Record<string, unknown> | undefined) ?? {}
            out.filter = { ...rest, cost: { ...cost, max: typeof cost.max === "number" ? Math.min(cost.max, n) : n } }
        }
        return out
    }
    return bind(a) as EffectAction
}
