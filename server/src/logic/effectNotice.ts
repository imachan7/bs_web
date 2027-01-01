// 効果の解決通知（画面の「どのカードのどの効果か」の表示）。スピリット・ネクサス・ブレイヴの効果だけで、マジック・バーストは別の出来事を持つ
import type { CardData, CardInstance, EffectAction, EffectDef, GameState, Keyword, PendingChoice, PlayerId } from "../type"
import { getCard } from "./GameState"
import { emitEvent } from "./EffectModules"
import { hasEffectId, matchEffectSections, ORACLE_EFFECT_ID, rebirthEffectId, sectionsOfEffectId, type EffectSection } from "../../../shared/rules/effectSectionMatch"

// 誘発の種類ごとに、効果文の段落を探す語。head は見出し行（『このスピリットのアタック時』）、trig は本文の「〜したとき、」の文。
// head が当たる段落を先に採り、無ければ trig で探す。trig だけで探した場合と fieldEvent・battleWon は、画面に誘発の文を出す
// （見出しが『自分のアタックステップ』のように誘発の形を言わないため。2026-11-24 ユーザー報告）
type Spec = { cls: string; head?: RegExp; trig?: RegExp; showTrigger?: boolean }

const TRIGGERED: Record<string, { head?: RegExp; trig?: RegExp }> = {
    onSummon: { head: /召喚時/, trig: /召喚/ },
    onDeploy: { head: /配置時/, trig: /配置/ },
    onKourin: { head: /煌臨時|煌臨\/(?:アタック|破壊)時/ },
    onFlip: { head: /転醒時|転醒\/(?:アタック|破壊|ブロック)時/ },
    onAttack: { head: /アタック時/, trig: /アタックした/ },
    onBlock: { head: /ブロック時/, trig: /ブロックした/ },
    onDestroy: { head: /破壊時/, trig: /破壊された/ },
    onBlocked: { head: /ブロックされ/, trig: /ブロックされ|ブロック(を)?宣言/ },
    onBattleStart: { head: /バトル時/ },
    onBattleResolve: { trig: /バトル解決時/ },
    onBattleEnd: { head: /バトル終了時/, trig: /バトル終了/ },
    onRefreshed: { head: /回復/, trig: /回復/ },
    onBattleWin: { trig: /破壊したとき|破壊するたび|勝った|勝利/ },
    onBattleLose: { trig: /破壊されたとき|負け/ },
    onBattleDestroy: { trig: /破壊したとき/ },
    onLifeDealt: { trig: /ライフ/ },
    onTenshoTarget: { trig: /転召/ },
    onUnblocked: { trig: /ブロックされなかった/ },
    onLeaveField: { trig: /フィールドを離れるとき/ },
}

const FIELD_EVENT: Record<string, RegExp> = {
    anySpiritAttacked: /アタック/,
    ownSpiritDestroyed: /破壊された/,
    opponentSpiritDestroyed: /破壊された/,
    ownSpiritSummoned: /召喚/,
    anySpiritSummoned: /召喚/,
    anyBraveSummoned: /ブレイヴ/,
    ownLifeDamaged: /ライフ/,
    opponentLifeLost: /ライフ/,
    ownSpiritDealtLife: /ライフ/,
    ownBurstActivated: /バースト/,
    opponentBurstActivated: /バースト/,
    ownUltimateDeckMilledMagic: /破棄/,
    ownBurstSet: /バースト/,
    opponentBurstSet: /バースト/,
    ownMagicUsed: /マジック/,
    opponentMagicUsed: /マジック/,
    ownNexusDestroyed: /ネクサス/,
    anyNexusDestroyed: /ネクサス/,
    ownNexusDeployed: /ネクサス/,
    ownSpiritBlocked: /ブロック/,
    ownSpiritDeclaredBlock: /ブロック/,
    anySpiritDeclaredBlock: /ブロック/,
    ownSpiritExhausted: /疲労/,
    anySpiritExhausted: /疲労/,
    opponentSpiritVanished: /消滅/,
    anySpiritVanished: /消滅/,
    opponentSpiritBpReachedZero: /BP/,
    opponentHandAdded: /手札/,
    anyHandAdded: /手札/,
    opponentHandReduced: /手札/,
    opponentDrew: /ドロー/,
    ownDrew: /ドロー/,
    opponentDrewByEffect: /ドロー/,
    ownTensho: /転召/,
    anySpiritRefreshed: /回復/,
    ownSpiritRefreshed: /回復/,
    ownGrandwalkerRefreshed: /回復/,
    ownSpiritReturnedToHand: /手札/,
    ownSpiritReturned: /手札|デッキ/,
    anySpiritReturnedToHand: /手札/,
    coresGainedFromVoid: /ボイド/,
    soulCorePlaced: /ソウルコア/,
    ownCountIncreased: /カウント/,
    ownFlipped: /転醒/,
}

const STEP_WORD: Record<string, string> = { start: "スタート", draw: "ドロー", refresh: "リフレッシュ", main: "メイン", attack: "アタック", end: "エンド", core: "コア" }
const TURN_WORD: Record<string, string> = { own: "自分の", opponent: "相手の", both: "お互いの" }

function specOf(effect: EffectDef): Spec | undefined {
    switch (effect.kind) {
        case "triggered": {
            const s = TRIGGERED[effect.trigger]
            return s && { cls: `t:${effect.trigger}`, ...s, showTrigger: s.head === undefined }
        }
        case "fieldEvent":
            return { cls: `f:${effect.event}`, ...(effect.event === "ownBurstActivated" ? { head: /バースト発動後/ } : {}), trig: FIELD_EVENT[effect.event] ?? /./, showTrigger: true }
        case "battleWon":
            return { cls: "battleWon", trig: /破壊したとき|破壊するたび|勝った|勝利/, showTrigger: true }
        case "reviveOnDestroy":
            return { cls: "revive", trig: /破壊された/, showTrigger: true }
        case "step": {
            const w = TURN_WORD[effect.turn as string]
            const st = STEP_WORD[effect.step as string]
            return w && st ? { cls: `s:${effect.step}:${effect.turn}`, head: new RegExp(`${w}${st}ステップ`) } : undefined
        }
        case "activated":
            return { cls: `a:${effect.timing}`, head: effect.timing === "main" ? /メイン/ : /フラッシュ/ }
        default:
            return undefined
    }
}

// 節の見出し行から「Lv1･Lv2『…』」部分だけを取り出す
function sectionQuoteHead(section: EffectSection): string | undefined {
    for (const line of section.headingLines) {
        const at = line.indexOf("』")
        if (line.includes("『") && at !== -1) return line.slice(0, at + 1)
    }
    return undefined
}

function sectionTriggers(section: EffectSection): string[] {
    return [...section.body.matchAll(/[^。\n]*?(?:とき|たび|時、)/g)].map((m) => m[0].replace(/、$/, ""))
}

// 節の対応付けは shared/rules/effectSectionMatch.ts（matchEffectSections）を使う（#1630）。
// 決められないときは何も返さない（違う段落を出すより出さないほうがよい）
export function noticeOf(cardId: string, effect: EffectDef): { heading?: string; trigger?: string } {
    const spec = specOf(effect)
    if (!spec) return {}
    const card = getCard(cardId)
    const matched = matchEffectSections(card, effect)
    if (matched.length === 0) return {}

    // 複数候補があるときは、trigger 節の本文に合うものがあれば絞る（推測で nth は取らない）
    let cands = matched
    if (cands.length > 1 && spec.trig !== undefined) {
        const byTrig = cands.filter((s) => sectionTriggers(s).some((t) => spec.trig!.test(t)))
        if (byTrig.length > 0) cands = byTrig
    }

    let hit: EffectSection | undefined = cands.length === 1 ? cands[0] : undefined
    let ambiguous = false
    if (cands.length > 1) {
        const heads = cands.map(sectionQuoteHead)
        const first = heads[0]
        if (
            first !== undefined &&
            heads.every((h) => h !== undefined && h.slice(h.indexOf("『")) === first.slice(first.indexOf("『")))
        ) {
            hit = cands[0]
            ambiguous = true
        }
    }
    if (!hit) return {}

    const head = sectionQuoteHead(hit)
    const hasHeadingMatch = spec.head !== undefined && head !== undefined && spec.head.test(head)
    const needsTrigger = !hasHeadingMatch || spec.showTrigger === true
    const trigger = !ambiguous && needsTrigger ? sectionTriggers(hit).find((t) => spec.trig?.test(t)) : undefined
    // 誘発の文（trigger）が要る効果で本文に該当する誘発文が無ければ、違う節を出さないよう空を返す
    if (!ambiguous && !hasHeadingMatch && spec.trig !== undefined && trigger === undefined) return {}
    if (!ambiguous && effect.kind === "fieldEvent" && spec.trig !== undefined && trigger === undefined && !hasHeadingMatch) return {}
    return { ...(head !== undefined ? { heading: head } : {}), ...(trigger !== undefined ? { trigger } : {}) }
}

// 破壊された自身の誘発は包みの内部アクションで来る（効果自身の action はその中で発揮され、入れ子なので通知しない）。
// 同じ種類のエントリが複数あれば先頭の見出しを出す（2026-11-24 ユーザー報告：破壊されたときの誘発の見出しが出なかった）
const WRAPPED: Partial<Record<EffectAction["type"], "onDestroy" | "onBattleLose" | "onVanish" | "onKourin">> = { resolveOwnDestroyTriggers: "onDestroy", resolveOwnBattleLoseTriggers: "onBattleLose", resolveOwnVanishTriggers: "onVanish", resolveKourinTriggers: "onKourin" }

function effectOf(card: CardData, action: EffectAction): EffectDef | undefined {
    const wrapped = WRAPPED[action.type]
    if (wrapped !== undefined) return card.effects.find((e) => e.kind === "triggered" && e.trigger === wrapped)
    if (action.type === "applyReviveOnDestroy" || action.type === "applyBounceStay") return card.effects.find((e) => e.id === action.effectId)
    // action は EffectDef が持つ同じオブジェクトで来るので、参照一致で引く（ターン1回の包み直しなどで外れたら見出しだけ省く）
    const same = card.effects.find((e) => "action" in e && e.action === action)
    if (same !== undefined) return same
    // 確認済みの印（markPays）やアタック時の印を付けた写しで来ることがあるので、印を除いた形で引く。見出しの違う効果が同じ形なら決めない
    const shape = shapeOf(action)
    const hits = card.effects.filter((e) => "action" in e && (e.action as EffectAction).type === action.type && shapeOf(e.action) === shape)
    if (hits.length > 0) return new Set(hits.map((e) => noticeOf(card.cardId, e).heading)).size === 1 ? hits[0] : undefined
    return enclosingEffectOf(card, action)
}

// 効果の途中の手（「破壊した後、手札を破棄する」の破棄など）や、包み直した action から、それを含む効果を引く。
// 同じ形の手を含む効果が1つだけのときに限る（推測で選ばない）
function enclosingEffectOf(card: CardData, action: EffectAction): EffectDef | undefined {
    const shapes = new Set<string>()
    for (let a: unknown = action; a !== null && typeof a === "object" && "type" in a; a = (a as { action?: unknown }).action) shapes.add(shapeOf(a))
    const contains = (node: unknown): boolean =>
        node !== null && typeof node === "object" && (("type" in node && shapes.has(shapeOf(node))) || Object.values(node).some(contains))
    const hits = card.effects.filter((e) => contains(e))
    // 「召喚/アタック時」を2つのエントリに分けて書いたものなど、同じ節の効果なら、どれを指しても出す文は同じ
    const sections = new Set(hits.map((e) => sectionsOfEffectId(card, e.id, { stripReminders: true }).map((s) => s.index).join(",")))
    return sections.size === 1 ? hits[0] : undefined
}

// 選んでいる途中の印。効果の形には含めない
const RUNTIME_KEYS = new Set(["choosing", "picked", "chosenIds", "chosen", "remaining", "pickedIds"])

function shapeOf(action: unknown): string {
    return JSON.stringify(action, (k, v) => (k === "confirmed" || k === "onceRevert" || k === "rensa" || k === "fromOnAttack" || k === "magicSlot" || RUNTIME_KEYS.has(k) ? undefined : v))
}

// 効果の action ではなく専用の手順で聞く待ちの、もとになる効果の種類。番号を運んでいないので、種類で引く
const SELF_DEPLOY: readonly EffectDef["kind"][] = ["freeSummonFromHand", "triggerCounterSummon", "onMilledFromDeck", "freeSummonFromHandOnDiscarded", "flashSummonFromHand", "accelUseWhenRevealed"]
function waitKinds(pc: PendingChoice): { kinds: readonly EffectDef["kind"][]; keyword?: Keyword } | undefined {
    if (pc.handFreeSummon !== undefined || pc.trashFreeSummon !== undefined || pc.spiritMillFreeSummon !== undefined) return { kinds: SELF_DEPLOY }
    if (pc.milledMagicFreeCast !== undefined) return { kinds: ["onMilledFromDeck"] }
    if (pc.burstActivate !== undefined) return { kinds: ["burst"] }
    if (pc.renjinSecondBlocker !== undefined) return { kinds: ["keyword"], keyword: "renjin" }
    if (pc.magicRepeat !== undefined) return { kinds: ["magicRepeatGrant"] }
    if (pc.reviveCostPick !== undefined || pc.reviveDestination !== undefined || pc.reviveConfirm !== undefined) return { kinds: ["reviveOnDestroy"] }
    if ("tegamotoGuardDecided" in pc.action && pc.kind === "option") return { kinds: ["tegamotoLifeDamageGuard"] }
    switch (pc.action.type) {
        case "summonFreeIndexInternal":
        case "resolveHandFreeSummon":
        case "trashSummonPaidInternal":
        case "summon":
            return { kinds: SELF_DEPLOY }
        case "offerTrashToHand":
            return { kinds: ["onMilledFromDeck"] }
        case "trashReturnToHandInternal":
            return { kinds: ["trashReturnAtStep"] }
        case "declareRevealedAccel":
        case "resolveRevealedAccel":
            return { kinds: ["accelUseWhenRevealed"] }
        case "changeSwapInternal":
            return { kinds: ["handActivated"], keyword: "change" }
        case "shoraiDecide":
            return { kinds: ["keyword"], keyword: "shorai" }
        default:
            return undefined
    }
}

// 種類の合う効果が、どれも同じ節なら、その番号を返す
function ownKindIdOf(card: CardData, pc: PendingChoice): string | undefined {
    const want = waitKinds(pc)
    if (want === undefined) return undefined
    const hits = card.effects.filter((e) => want.kinds.includes(e.kind) && (want.keyword === undefined || ("keyword" in e && e.keyword === want.keyword)))
    const sections = new Set(hits.map((e) => sectionsOfEffectId(card, e.id, { stripReminders: true }).map((s) => s.index).join(",")))
    return sections.size === 1 ? hits[0]!.id : undefined
}

// 《転醒》の手順（選ぶ・払う・コアを置く・裏返す）は、どの段でもその《転醒》の効果
function rebirthIdOf(card: CardData, action: EffectAction): string | undefined {
    if (action.type !== "rebirthBundleInternal" || card.face !== "front") return undefined
    const entry = action.chosen ?? action.entries[0]
    return entry === undefined ? undefined : rebirthEffectId(entry.rebirthIndex)
}

// 《神託》（effects の外）と【根幻回帰】。どちらも手順の action に効果の番号を持たない
function fixedIdOf(card: CardData, action: EffectAction): string | undefined {
    if (action.type === "oracleArrival" || action.type === "oracleDeploy") return hasEffectId(card, ORACLE_EFFECT_ID) ? ORACLE_EFFECT_ID : undefined
    if (action.type === "kongenKaikiInternal") return card.effects.find((e) => e.kind === "kongenKaiki")?.id
    return undefined
}

// いま解決する action が、発生源カードのどの効果（EffectDef.id）か。resolveAction の入口と、順番を選ぶ札（GameState.triggerOrderSource）が呼ぶ。
// 効果の途中の手は、別の効果の action と同じ形でも、外側・中断前の効果（inherited）の続きとして扱う。分からなければ undefined（画面は効果文の全体を出す）
export function resolvingEffectDefId(cardId: string | undefined, action: EffectAction, inherited: string | undefined): string | undefined {
    if (cardId === undefined) return inherited
    const card = getCard(cardId)
    const same = card.effects.find((e) => "action" in e && e.action === action)
    if (same !== undefined) return same.id
    return rebirthIdOf(card, action) ?? fixedIdOf(card, action) ?? (hasEffectId(card, inherited) ? inherited : effectOf(card, action)?.id)
}

// 選択待ちが、発生源カードのどの効果か。復活のコストなど、効果の番号を自分の欄に持つ待ちはそれを使い、
// 効果を解決する前の確認（「発動しますか」）は action から引く
export function choiceEffectDefId(cardId: string, pc: PendingChoice): string | undefined {
    const card = getCard(cardId)
    const own = Object.values(pc).map((v) => (v !== null && typeof v === "object" && "effectId" in v ? (v as { effectId?: unknown }).effectId : undefined))
    const hit = card.effects.find((e) => own.includes(e.id))?.id ?? rebirthIdOf(card, pc.action) ?? (hasEffectId(card, pc.effectDefId) ? pc.effectDefId : undefined)
    return hit ?? effectOf(card, pc.action)?.id ?? ownKindIdOf(card, pc)
}

// timedEffect の grantTrigger で与えられた誘発の中身（バトル終了時など）は、カードの効果の入れ子の奥にある。
// 与えた側の効果の見出しと、与えた誘発の名前（TRIGGERED の見出しの語）を返す
function grantedNoticeOf(card: CardData, action: EffectAction): { heading?: string; trigger?: string } | undefined {
    const inner = action.type === "grantedTriggerAskInternal" ? action.action : action
    const find = (node: unknown, parent: EffectDef | undefined): { parent: EffectDef; trigger: string } | undefined => {
        if (node === null || typeof node !== "object") return undefined
        const o = node as Record<string, unknown>
        if (o.type === "grantTrigger" && o.action === inner && parent !== undefined) return { parent, trigger: String(o.trigger) }
        for (const v of Object.values(o)) { const r = find(v, parent); if (r) return r }
        return undefined
    }
    for (const e of card.effects) {
        const hit = find(e, e)
        if (!hit) continue
        const { heading } = noticeOf(card.cardId, hit.parent)
        const trig = TRIGGERED[hit.trigger]?.head?.source
        return { ...(heading !== undefined ? { heading } : {}), ...(trig !== undefined ? { trigger: trig } : {}) }
    }
    return undefined
}

export function emitEffectNotice(state: GameState, owner: PlayerId, self: CardInstance, action: EffectAction): void {
    const card = getCard(self.cardId)
    // 与えた誘発の中身は、与えた側の効果にも含まれるので、先に見る（後だと「バトル終了時」などの誘発の名前が消える）
    if (!card.effects.some((e) => "action" in e && e.action === action)) {
        const granted = grantedNoticeOf(card, action)
        if (granted) return emitNotice(state, owner, self, granted)
    }
    emitEffectNoticeFor(state, owner, self, effectOf(card, action))
}

// 発生源の個体を持たない予約（ターン終了時・エンドステップ）の解決通知。どのカードの予約かは action の記録（sourceCardId）が運ぶ
export function emitReservedNotice(state: GameState, owner: PlayerId, sourceCardId: string | undefined, trigger: string): void {
    if (sourceCardId === undefined) return
    emitEvent(state, { type: "effect", pid: owner, cardId: sourceCardId, cardName: getCard(sourceCardId).name, trigger, logAt: state.log.length })
}

function emitNotice(state: GameState, owner: PlayerId, source: { cardId: string; instanceId?: string }, n: { heading?: string; trigger?: string }): void {
    const last = state.events[state.events.length - 1]
    if (last?.type === "effect" && source.instanceId !== undefined && last.instanceId === source.instanceId) return
    emitEvent(state, { type: "effect", pid: owner, cardId: source.cardId, cardName: getCard(source.cardId).name, ...(source.instanceId !== undefined ? { instanceId: source.instanceId } : {}), ...(n.heading !== undefined ? { heading: n.heading } : {}), ...(n.trigger !== undefined ? { trigger: n.trigger } : {}), logAt: state.log.length })
}

// self が発生源でない解決（合体中ブレイヴの効果をホストを self にして解く形）の通知。
// 発生源は sourceCardId／sourceInstanceId が運ぶ（#1113：ホストのカードで出ていた）。
// マジック・バーストは別の出来事を持つので出さない
export function emitSourceEffectNotice(state: GameState, owner: PlayerId, sourceCardId: string, sourceInstanceId: string | undefined, action: EffectAction): void {
    const card = getCard(sourceCardId)
    if (card.type === "magic") return
    const effect = effectOf(card, action)
    const { heading, trigger } = effect ? noticeOf(sourceCardId, effect) : ({} as { heading?: string; trigger?: string })
    emitNotice(state, owner, { cardId: sourceCardId, ...(sourceInstanceId !== undefined ? { instanceId: sourceInstanceId } : {}) }, { ...(heading !== undefined ? { heading } : {}), ...(trigger !== undefined ? { trigger } : {}) })
}

// 効果の定義が手元にある入口（fieldEvent の解決）から直接出す。fieldEvent は self がイベントの主語になることがあり、
// resolveAction の入口では発生源が分からないため（2026-11-24 ユーザー報告：破壊・BP勝ちの誘発が出ない）
export function emitEffectNoticeFor(state: GameState, owner: PlayerId, source: CardInstance, effect: EffectDef | undefined): void {
    // 同じ発生源の通知が直前に出ていれば重ねない（fieldEvent の入口と resolveAction の入口の両方を通る場合）
    const { heading, trigger } = effect ? noticeOf(source.cardId, effect) : ({} as { heading?: string; trigger?: string })
    emitNotice(state, owner, source, { ...(heading !== undefined ? { heading } : {}), ...(trigger !== undefined ? { trigger } : {}) })
}
