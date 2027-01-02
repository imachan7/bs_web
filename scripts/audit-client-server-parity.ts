// クライアントが出すボタンと、サーバーが受理する操作がズレていないかを**両向き・全カード**で検査する監査。
//
// 既存の向き（UI → サーバー）: 起動能力・手札・手元・バーストセット・トラッシュ召喚で
//   「ボタンが出る（usable）のにサーバーに拒否される」ズレを検出する。
// 逆向き（サーバー → UI）: エンジン（handleAction）が受理する（null を返す）のに
//   画面が使う一覧関数（handUsageOptions・tegamotoUsageOptions・activatableAbility・
//   trashSummonable・バーストセット判定）が「使える」を出さないズレを検出する（#770・#1756 の形）。
//
//   npm run audit:parity
import { handleAction } from "../server/src/logic/GameEngine"
import { viewFor } from "../server/src/logic/GameState"
import { computeHandUseDenials } from "../server/src/logic/handUseDenials"
import { validateActivateAbility } from "../server/src/logic/RuleValidator"
import { trashSummonPayment } from "../server/src/logic/trashSummon"
import { activatableAbility, isMagicCard } from "../shared/rules"
import { handUsageOptions, tegamotoUsageOptions, type HandUsageOption } from "../shared/rules/handUsage"
import { setBurstDenial } from "../shared/rules/setBurst"
import { summonModesFor, type SummonMode } from "../shared/rules/summonModes"
import type { GameAction, GameState } from "../server/src/type"
import {
    ALL_AUDIT_CARDS,
    AUDIT_ME,
    buildActivatedAuditBoard,
    buildAuditBoard,
    SITUATIONS,
    type AuditCardRow,
    type SoulCoreLoc,
} from "./audit-parity-boards"

type MismatchDir = "UIのみ" | "エンジンのみ"
interface Mismatch {
    dir: MismatchDir
    op: string
    cardId: string
    name: string
    situation: string
    variant: string
    detail: string
}

interface OpStats {
    tested: number
    accepted: number
    uiOnly: number
    engineOnly: number
}

const t0 = Date.now()
const RUN_ALL = process.argv.includes("--all") || process.env["AUDIT_PARITY_ALL"] === "1"

// 間引き版（既定、CI で 30 秒以内）に必ず含める代表カード（#770・#1756・4種類の回帰検知用）
const PINNED_CARDS = new Set<string>([
    // #770 アルティメット【神速】
    "BS26-060",
    // #1756 【アクセル】・【神速封印】
    "BS36-003", "BS36-026", "BS36-053",
    // 対象なしマジック
    "BS01-114", "BS01-118",
    // 【転召】
    "BS04-010", "BS07-009",
    // 時の違い（自ターン不可・メイン不可）
    "BS12-080", "BS14-109", "BS02-097", "BS04-089",
    // 召喚条件・手札破棄
    "BS12-007", "X13-12", "BS33-X02",
    // 支払い理由（1コスト以上支払わなければ）
    "BS23-X07", "X13-17",
    // GX バーストセット不可・通常バースト
    "GX12-01", "SD06-013",
])

function selectAuditCards(): AuditCardRow[] {
    if (RUN_ALL) return ALL_AUDIT_CARDS
    const picked = new Map<string, AuditCardRow>()
    const bucketCount = new Map<string, number>()
    const add = (c: AuditCardRow, bucket: string, limit: number) => {
        if (picked.has(c.cardId)) return
        const n = bucketCount.get(bucket) ?? 0
        if (n >= limit) return
        picked.set(c.cardId, c)
        bucketCount.set(bucket, n + 1)
    }
    for (const c of ALL_AUDIT_CARDS) {
        if (PINNED_CARDS.has(c.cardId)) picked.set(c.cardId, c)
    }
    for (const c of ALL_AUDIT_CARDS) {
        const effs = c.effects ?? []
        if (effs.some((e) => e["kind"] === "activated")) add(c, "activated", 20)
        if (effs.some((e) => e["kind"] === "kourin")) add(c, "kourin", 15)
        if (effs.some((e) => e["kind"] === "handActivated")) add(c, "handActivated", 15)
        if (effs.some((e) => e["kind"] === "handSwapWithField")) add(c, "handSwapWithField", 15)
        if (effs.some((e) => e["kind"] === "flashSummonFromHand")) add(c, "flashSummonFromHand", 25)
        if (effs.some((e) => e["kind"] === "flashSummonFromTrash")) add(c, "flashSummonFromTrash", 15)
        if (effs.some((e) => e["kind"] === "keyword" && e["keyword"] === "soku")) add(c, `soku:${c.type}`, 15)
        if (effs.some((e) => e["kind"] === "keyword" && e["keyword"] === "soulSoku")) add(c, "soulSoku", 15)
        if (effs.some((e) => e["kind"] === "keyword" && e["keyword"] === "resshinsoku")) add(c, "resshinsoku", 15)
        if (effs.some((e) => e["kind"] === "keyword" && e["keyword"] === "tensho")) add(c, "tensho", 15)
        if (effs.some((e) => e["kind"] === "burst")) add(c, `burst:${c.type}`, 15)
        if (effs.some((e) => e["kind"] === "magicAs")) add(c, "magicAs", 15)
        if (effs.some((e) => e["kind"] === "castRestriction")) add(c, "castRestriction", 15)
        if (effs.some((e) => e["kind"] === "summonExtraDiscard")) add(c, "summonExtraDiscard", 15)
        if (effs.some((e) => e["kind"] === "summonNeedsCost")) add(c, "summonNeedsCost", 15)
        if (effs.some((e) => e["kind"] === "accelNeedsCost")) add(c, "accelNeedsCost", 15)
        if (c.type === "ultimate") add(c, "ultimate", 20)
        if ((c.family ?? []).includes("呪鬼")) add(c, "juki", 10)
        add(c, `type:${c.type}`, 25)
    }
    return [...picked.values()]
}

// `--part=2/4` でカードを分けて回す（CI は組ごとに並列。全組を合わせると分けないときと同じ）
function partOf(cards: AuditCardRow[]): AuditCardRow[] {
    const arg = process.argv.find((a) => a.startsWith("--part="))
    if (arg === undefined) return cards
    const m = /^--part=(\d+)\/(\d+)$/.exec(arg)
    const [k, n] = [Number(m?.[1]), Number(m?.[2])]
    if (!(k >= 1 && k <= n)) throw new Error(`--part の書き方が違う: ${arg}（例：--part=2/4）`)
    return cards.filter((_, i) => i % n === k - 1)
}

const TARGET_CARDS = partOf(selectAuditCards())
const stats = new Map<string, OpStats>()
const mismatches: Mismatch[] = []
// 支払い条件（支払いの選び方で初めて決まるため viewFor の handUseDenials には入れない）として理由つきで残すもの
const ALLOWED_PAYMENT_UI_ONLY: { op: string; cardId: string; serverError: string; reason: string }[] = [
    {
        op: "summon:normal",
        cardId: "BS23-X07",
        serverError: "1コスト以上支払わなければ召喚できません",
        reason: "コスト軽減で0コストになった場合の支払い条件（支払い時に判定）",
    },
    {
        op: "summon:normal",
        cardId: "X13-17",
        serverError: "1コスト以上支払わなければ召喚できません",
        reason: "コスト軽減で0コストになった場合の支払い条件（支払い時に判定）",
    },
]
const allowedPaymentHits: { op: string; cardId: string; name: string; reason: string }[] = []

function isAllowedPaymentUiOnly(op: string, cardId: string, name: string, err: string): boolean {
    const found = ALLOWED_PAYMENT_UI_ONLY.find((e) => e.op === op && e.cardId === cardId && e.serverError === err)
    if (!found) return false
    allowedPaymentHits.push({ op, cardId, name, reason: found.reason })
    return true
}
// 「そのカードにとって該当しうる操作」ごとに、1回でもエンジンが受理したかを記録する
const applicableCards = new Map<string, Set<string>>()
const acceptedCards = new Map<string, Set<string>>()

function statOf(op: string): OpStats {
    let s = stats.get(op)
    if (!s) {
        s = { tested: 0, accepted: 0, uiOnly: 0, engineOnly: 0 }
        stats.set(op, s)
    }
    return s
}

function markApplicable(op: string, cardId: string): void {
    let set = applicableCards.get(op)
    if (!set) {
        set = new Set()
        applicableCards.set(op, set)
    }
    set.add(cardId)
}

function markAccepted(op: string, cardId: string): void {
    let set = acceptedCards.get(op)
    if (!set) {
        set = new Set()
        acceptedCards.set(op, set)
    }
    set.add(cardId)
}

function recordMismatch(m: Mismatch): void {
    mismatches.push(m)
    const st = statOf(m.op)
    if (m.dir === "UIのみ") st.uiOnly += 1
    else st.engineOnly += 1
}

function tryActionOnBase(base: GameState, mutate: (s: GameState) => void, action: GameAction): string | null {
    const cloned = structuredClone(base)
    mutate(cloned)
    return handleAction(cloned, AUDIT_ME, action)
}

function modeKey(mode: SummonMode): string {
    return mode.kind === "flashSummon" ? "summon:flashSummon" : `summon:${mode.kind}`
}

function sameMode(a: SummonMode, b: SummonMode): boolean {
    if (a.kind !== b.kind) return false
    if (a.kind === "flashSummon" && b.kind === "flashSummon") return a.effectId === b.effectId && a.trashCoreToFieldPay === b.trashCoreToFieldPay
    return true
}

function hasEffectKind(card: AuditCardRow, kind: string): boolean {
    return (card.effects ?? []).some((e) => e["kind"] === kind)
}

function hasKeyword(card: AuditCardRow, kw: string): boolean {
    return (card.effects ?? []).some((e) => e["kind"] === "keyword" && e["keyword"] === kw)
}

function optionShowsUsable(opt: HandUsageOption | undefined): boolean {
    return opt !== undefined && (opt.usable || opt.usableField)
}

// 盤面テンプレートを先に1回だけ作って使い回す（全カードで毎回 createGame すると数分かかるため）
interface BaseBoardEntry {
    sitIndex: number
    label: string
    state: GameState
    // handUsageOptions / tegamotoUsageOptions に渡す読み取り専用ビュー
    view: ReturnType<typeof viewFor>
}

const SOUL_LOCS: SoulCoreLoc[] = ["reserve", "instance", "life"]
const baseBoardCache = new Map<string, BaseBoardEntry>()
function getBaseBoard(sitIndex: number, candidates: boolean, soulLoc: SoulCoreLoc, supportGrant: "handBurst" | "trashSummon" | "none"): BaseBoardEntry {
    const key = `${sitIndex}:${candidates ? 1 : 0}:${soulLoc}:${supportGrant}`
    let entry = baseBoardCache.get(key)
    if (!entry) {
        const sit = SITUATIONS[sitIndex]!
        const { state } = buildAuditBoard(key, { sit, candidates, soulLoc, supportGrant })
        const label = `${candidates ? "候補あり" : "候補なし"}/SC${soulLoc === "reserve" ? "リザーブ" : soulLoc === "instance" ? "場" : "ライフ"}`
        entry = { sitIndex, label, state, view: viewFor(state, { kind: "player", pid: AUDIT_ME }) }
        baseBoardCache.set(key, entry)
    }
    return entry
}

function applyDenials(view: ReturnType<typeof viewFor>, denials: Record<string, string> | undefined): void {
    if (denials !== undefined) view.handUseDenials = denials
    else delete view.handUseDenials
}

// 読み取り専用の hand/tegamoto 切り替え（viewFor と同じ computeHandUseDenials を反映し、終了前に戻す）
function withHandView<T>(entry: BaseBoardEntry, cardId: string, fn: (view: ReturnType<typeof viewFor>) => T): T {
    const sPlayer = entry.state.players[AUDIT_ME]
    const vPlayer = entry.view.players[AUDIT_ME]
    const prevStateHand = sPlayer.hand
    const prevViewHand = vPlayer.hand
    const prevDenials = entry.view.handUseDenials
    sPlayer.hand = [cardId]
    vPlayer.hand = [cardId]
    applyDenials(entry.view, computeHandUseDenials(entry.state, AUDIT_ME))
    try {
        return fn(entry.view)
    } finally {
        sPlayer.hand = prevStateHand
        vPlayer.hand = prevViewHand
        applyDenials(entry.view, prevDenials)
    }
}

function withTegamotoView<T>(entry: BaseBoardEntry, cardId: string, fn: (view: ReturnType<typeof viewFor>) => T): T {
    const sPlayer = entry.state.players[AUDIT_ME]
    const vPlayer = entry.view.players[AUDIT_ME]
    const prevStateTg = sPlayer.tegamoto
    const prevViewTg = vPlayer.tegamoto
    const prevDenials = entry.view.handUseDenials
    sPlayer.tegamoto = [cardId]
    vPlayer.tegamoto = [cardId]
    applyDenials(entry.view, computeHandUseDenials(entry.state, AUDIT_ME))
    try {
        return fn(entry.view)
    } finally {
        sPlayer.tegamoto = prevStateTg
        vPlayer.tegamoto = prevViewTg
        applyDenials(entry.view, prevDenials)
    }
}

// 1. 起動能力（kind:"activated"）：UI → サーバー & サーバー → UI
const ACTIVATED_TARGETS = TARGET_CARDS.filter((c) => hasEffectKind(c, "activated"))
const ACTIVATED_VARIANTS = [
    { label: "候補なし", candidates: false },
    { label: "候補あり", candidates: true },
]
for (const card of ACTIVATED_TARGETS) {
    markApplicable("activateAbility", card.cardId)
    const effIds = (card.effects ?? [])
        .filter((e) => e["kind"] === "activated" && typeof e["id"] === "string")
        .map((e) => e["id"] as string)
    for (const sit of SITUATIONS) {
        for (const variant of ACTIVATED_VARIANTS) {
            const { state, instanceId } = buildActivatedAuditBoard(card, sit, variant.candidates)
            const inst = [...state.players[AUDIT_ME].field.spirits, ...state.players[AUDIT_ME].field.nexuses]
                .find((x) => x.instanceId === instanceId)
            if (!inst) continue
            const client = activatableAbility(state as never, AUDIT_ME, inst)
            const st = statOf("activateAbility")
            st.tested += 1
            if (client) {
                const err = validateActivateAbility(state, AUDIT_ME, instanceId, client.effectId)
                if (err === null) {
                    st.accepted += 1
                    markAccepted("activateAbility", card.cardId)
                } else {
                    recordMismatch({
                        dir: "UIのみ",
                        op: "activateAbility",
                        cardId: card.cardId,
                        name: card.name,
                        situation: sit.label,
                        variant: variant.label,
                        detail: `[${client.effectId}] サーバー拒否:「${err}」`,
                    })
                }
            } else {
                for (const eid of effIds) {
                    const err = validateActivateAbility(state, AUDIT_ME, instanceId, eid)
                    if (err === null) {
                        st.accepted += 1
                        markAccepted("activateAbility", card.cardId)
                        recordMismatch({
                            dir: "エンジンのみ",
                            op: "activateAbility",
                            cardId: card.cardId,
                            name: card.name,
                            situation: sit.label,
                            variant: variant.label,
                            detail: `[${eid}] エンジンは受理するが画面に出ない`,
                        })
                        break
                    }
                }
            }
        }
    }
}

// 2. 全カード × 場面 × 置き場所（手札・手元・トラッシュ）の両向き突き合わせ
function variantSpecsForCard(card: AuditCardRow): { candidates: boolean; soulLoc: SoulCoreLoc }[] {
    const base: { candidates: boolean; soulLoc: SoulCoreLoc }[] = [
        { candidates: false, soulLoc: "reserve" },
        { candidates: true, soulLoc: "reserve" },
    ]
    const soulSensitive =
        hasKeyword(card, "soulSoku") ||
        hasKeyword(card, "soku") ||
        hasEffectKind(card, "kourin") ||
        hasEffectKind(card, "flashSummonFromHand") ||
        hasEffectKind(card, "flashSummonFromTrash")
    if (soulSensitive) {
        for (const loc of SOUL_LOCS) {
            if (loc !== "reserve") base.push({ candidates: true, soulLoc: loc })
        }
    }
    return base
}

for (const card of TARGET_CARDS) {
    const cid = card.cardId
    const isSummonableType = card.type === "spirit" || card.type === "brave" || card.type === "ultimate"
    const isNexus = card.type === "nexus"
    const isMagic = card.type === "magic" || hasEffectKind(card, "magicAs")
    const hasBurst = hasEffectKind(card, "burst")
    const hasHandAct = hasEffectKind(card, "handActivated")
    const hasHandSwap = hasEffectKind(card, "handSwapWithField")
    const hasKourin = hasEffectKind(card, "kourin")
    const hasFlashSummonEff = hasEffectKind(card, "flashSummonFromHand")
    const hasTrashFlash = hasEffectKind(card, "flashSummonFromTrash")
    const hasJukiFamily = (card.family ?? []).includes("呪鬼")

    const flashEffIds = (card.effects ?? [])
        .filter((e) => e["kind"] === "flashSummonFromHand" && typeof e["id"] === "string")
        .map((e) => e["id"] as string)
    const handActEffIds = (card.effects ?? [])
        .filter((e) => e["kind"] === "handActivated" && typeof e["id"] === "string")
        .map((e) => e["id"] as string)
    const handSwapEffIds = (card.effects ?? [])
        .filter((e) => e["kind"] === "handSwapWithField" && typeof e["id"] === "string")
        .map((e) => e["id"] as string)

    if (isSummonableType) {
        markApplicable("summon:normal", cid)
        if (hasKeyword(card, "soku")) markApplicable("summon:soku", cid)
        if (hasKeyword(card, "soulSoku")) markApplicable("summon:soulSoku", cid)
        if (hasKeyword(card, "resshinsoku")) markApplicable("summon:resshinsoku", cid)
        if (hasFlashSummonEff) markApplicable("summon:flashSummon", cid)
    }
    if (isNexus) markApplicable("setNexus", cid)
    if (hasBurst) markApplicable("setBurst", cid)
    if (isMagic) {
        markApplicable("castMagic:main", cid)
        markApplicable("castMagic:flash", cid)
        if (hasBurst) markApplicable("useHandBurstEffect", cid)
    }
    if (hasHandAct) markApplicable("useHandAbility", cid)
    if (hasHandSwap) markApplicable("handSwapWithField", cid)
    if (hasKourin) markApplicable("kourin", cid)
    if (hasTrashFlash || (isSummonableType && hasJukiFamily)) markApplicable("summonFromTrash", cid)

    const vSpecs = variantSpecsForCard(card)

    // --- 手札 ---
    for (let si = 0; si < SITUATIONS.length; si++) {
        const sit = SITUATIONS[si]!
        for (const vs of vSpecs) {
            const entry = getBaseBoard(si, vs.candidates, vs.soulLoc, "none")
            const handOpts = withHandView(entry, cid, (view) => handUsageOptions(view as never, AUDIT_ME, 0))
            const setHand = (s: GameState) => {
                s.players[AUDIT_ME].hand = [cid]
            }

            // 2a. summon（全方式）
            if (isSummonableType) {
                const probeModes: SummonMode[] = [{ kind: "normal" }]
                if (hasKeyword(card, "soku")) probeModes.push({ kind: "soku" })
                if (hasKeyword(card, "soulSoku")) probeModes.push({ kind: "soulSoku" })
                if (hasKeyword(card, "resshinsoku")) probeModes.push({ kind: "resshinsoku" })
                for (const eid of flashEffIds) probeModes.push({ kind: "flashSummon", effectId: eid })
                for (const def of summonModesFor(entry.view as never, AUDIT_ME, cid, "hand")) {
                    if (!probeModes.some((m) => sameMode(m, def.mode))) probeModes.push(def.mode)
                }

                for (const mode of probeModes) {
                    const op = modeKey(mode)
                    const st = statOf(op)
                    st.tested += 1
                    const uiOpt = handOpts.find((o) => o.kind === "summon" && sameMode(o.mode, mode))
                    const uiUsable = optionShowsUsable(uiOpt)
                    const action: GameAction =
                        uiOpt?.kind === "summon"
                            ? uiOpt.action
                            : {
                                  type: "summon",
                                  handIndex: 0,
                                  mode,
                                  ...(mode.kind === "soku" && !sit.flash ? { paySources: [], placeSoulCoreFromReserve: false } : {}),
                              }
                    const err = tryActionOnBase(entry.state, setHand, action)
                    if (err === null) {
                        st.accepted += 1
                        markAccepted(op, cid)
                    }
                    if (uiUsable && err !== null) {
                        if (!isAllowedPaymentUiOnly(op, cid, card.name, err)) {
                            recordMismatch({
                                dir: "UIのみ",
                                op,
                                cardId: cid,
                                name: card.name,
                                situation: sit.label,
                                variant: entry.label,
                                detail: `サーバー拒否:「${err}」`,
                            })
                        }
                    } else if (!uiUsable && err === null) {
                        recordMismatch({
                            dir: "エンジンのみ",
                            op,
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: entry.label,
                            detail: uiOpt ? `UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : "handUsageOptionsに項目なし",
                        })
                    }
                }
            }

            // 2b. setNexus
            if (isNexus) {
                const st = statOf("setNexus")
                st.tested += 1
                const uiOpt = handOpts.find((o) => o.kind === "summon")
                const uiUsable = optionShowsUsable(uiOpt)
                const err = tryActionOnBase(entry.state, setHand, { type: "setNexus", handIndex: 0 })
                if (err === null) {
                    st.accepted += 1
                    markAccepted("setNexus", cid)
                }
                if (uiUsable && err !== null) {
                    recordMismatch({
                        dir: "UIのみ",
                        op: "setNexus",
                        cardId: cid,
                        name: card.name,
                        situation: sit.label,
                        variant: entry.label,
                        detail: `サーバー拒否:「${err}」`,
                    })
                } else if (!uiUsable && err === null) {
                    recordMismatch({
                        dir: "エンジンのみ",
                        op: "setNexus",
                        cardId: cid,
                        name: card.name,
                        situation: sit.label,
                        variant: entry.label,
                        detail: uiOpt ? `UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : "handUsageOptionsに項目なし",
                    })
                }
            }

            // 2c. setBurst（shared/rules/setBurst.ts の setBurstDenial で UI とサーバーが共用）
            if (hasBurst) {
                const st = statOf("setBurst")
                st.tested += 1
                const uiUsable = withHandView(entry, cid, (view) => !view.pendingChoice && setBurstDenial(view as never, AUDIT_ME, 0) === null)
                const err = tryActionOnBase(entry.state, setHand, { type: "setBurst", handIndex: 0 })
                if (err === null) {
                    st.accepted += 1
                    markAccepted("setBurst", cid)
                }
                if (uiUsable && err !== null) {
                    recordMismatch({
                        dir: "UIのみ",
                        op: "setBurst",
                        cardId: cid,
                        name: card.name,
                        situation: sit.label,
                        variant: entry.label,
                        detail: `サーバー拒否:「${err}」`,
                    })
                } else if (!uiUsable && err === null) {
                    recordMismatch({
                        dir: "エンジンのみ",
                        op: "setBurst",
                        cardId: cid,
                        name: card.name,
                        situation: sit.label,
                        variant: entry.label,
                        detail: "エンジンは受理するがバーストセットボタンが無効",
                    })
                }
            }

            // 2d. castMagic（main / flash）
            if (isMagic) {
                for (const timing of ["main", "flash"] as const) {
                    const op = `castMagic:${timing}`
                    const st = statOf(op)
                    st.tested += 1
                    const uiOpt = handOpts.find((o) => o.kind === "magic" && o.timing === timing)
                    const uiUsable = optionShowsUsable(uiOpt)
                    let err = tryActionOnBase(entry.state, setHand, { type: "castMagic", handIndex: 0, timing })
                    if (err !== null && entry.state.players[AUDIT_ME].soulCore?.zone === "reserve") {
                        const errSoul = tryActionOnBase(entry.state, setHand, {
                            type: "castMagic",
                            handIndex: 0,
                            timing,
                            paySoulCoreFromReserve: true,
                        })
                        if (errSoul === null) err = null
                    }
                    if (err === null) {
                        st.accepted += 1
                        markAccepted(op, cid)
                    }
                    if (uiUsable && err !== null) {
                        recordMismatch({
                            dir: "UIのみ",
                            op,
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: entry.label,
                            detail: `サーバー拒否:「${err}」`,
                        })
                    } else if (!uiUsable && err === null) {
                        recordMismatch({
                            dir: "エンジンのみ",
                            op,
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: entry.label,
                            detail: uiOpt ? `UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : "handUsageOptionsに項目なし",
                        })
                    }
                }
            }

            // 2e. useHandAbility
            if (hasHandAct) {
                for (const eid of handActEffIds) {
                    const st = statOf("useHandAbility")
                    st.tested += 1
                    const uiOpt = handOpts.find((o) => o.kind === "handAbility" && o.effectId === eid)
                    const uiUsable = optionShowsUsable(uiOpt)
                    const err = tryActionOnBase(entry.state, setHand, { type: "useHandAbility", handIndex: 0, effectId: eid })
                    if (err === null) {
                        st.accepted += 1
                        markAccepted("useHandAbility", cid)
                    }
                    if (uiUsable && err !== null) {
                        recordMismatch({
                            dir: "UIのみ",
                            op: "useHandAbility",
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: entry.label,
                            detail: `[${eid}] サーバー拒否:「${err}」`,
                        })
                    } else if (!uiUsable && err === null) {
                        recordMismatch({
                            dir: "エンジンのみ",
                            op: "useHandAbility",
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: entry.label,
                            detail: uiOpt ? `[${eid}] UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : `[${eid}] handUsageOptionsに項目なし`,
                        })
                    }
                }
            }

            // 2f. handSwapWithField
            if (hasHandSwap) {
                for (const eid of handSwapEffIds) {
                    const st = statOf("handSwapWithField")
                    st.tested += 1
                    const uiOpt = handOpts.find((o) => o.kind === "handSwap" && o.effectId === eid)
                    const uiUsable = optionShowsUsable(uiOpt)
                    const fieldTargets = entry.state.players[AUDIT_ME].field.spirits.map((s) => s.instanceId)
                    let acceptedErr: string | null = "候補なし"
                    let acceptedAny = false
                    for (const tid of fieldTargets.length > 0 ? fieldTargets : [undefined]) {
                        const err = tryActionOnBase(entry.state, setHand, {
                            type: "handSwapWithField",
                            handIndex: 0,
                            effectId: eid,
                            ...(tid ? { targetInstanceId: tid } : {}),
                        })
                        if (err === null) {
                            acceptedAny = true
                            acceptedErr = null
                            break
                        }
                        acceptedErr = err
                    }
                    if (acceptedAny) {
                        st.accepted += 1
                        markAccepted("handSwapWithField", cid)
                    }
                    if (uiUsable && !acceptedAny) {
                        recordMismatch({
                            dir: "UIのみ",
                            op: "handSwapWithField",
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: entry.label,
                            detail: `[${eid}] サーバー拒否:「${acceptedErr}」`,
                        })
                    } else if (!uiUsable && acceptedAny) {
                        recordMismatch({
                            dir: "エンジンのみ",
                            op: "handSwapWithField",
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: entry.label,
                            detail: uiOpt ? `[${eid}] UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : `[${eid}] handUsageOptionsに項目なし`,
                        })
                    }
                }
            }

            // 2g. kourin
            if (hasKourin) {
                const st = statOf("kourin")
                st.tested += 1
                const uiOpt = handOpts.find((o) => o.kind === "kourin")
                const uiUsable = optionShowsUsable(uiOpt)
                const fieldTargets = entry.state.players[AUDIT_ME].field.spirits.map((s) => s.instanceId)
                let acceptedErr: string | null = "候補なし"
                let acceptedAny = false
                const preferred = uiOpt?.kind === "kourin" && uiOpt.candidateIds[0] ? [uiOpt.candidateIds[0]] : fieldTargets
                for (const tid of preferred) {
                    const err = tryActionOnBase(entry.state, setHand, { type: "kourin", handIndex: 0, targetInstanceId: tid })
                    if (err === null) {
                        acceptedAny = true
                        acceptedErr = null
                        break
                    }
                    acceptedErr = err
                }
                if (acceptedAny) {
                    st.accepted += 1
                    markAccepted("kourin", cid)
                }
                if (uiUsable && !acceptedAny) {
                    recordMismatch({
                        dir: "UIのみ",
                        op: "kourin",
                        cardId: cid,
                        name: card.name,
                        situation: sit.label,
                        variant: entry.label,
                        detail: `サーバー拒否:「${acceptedErr}」`,
                    })
                } else if (!uiUsable && acceptedAny) {
                    recordMismatch({
                        dir: "エンジンのみ",
                        op: "kourin",
                        cardId: cid,
                        name: card.name,
                        situation: sit.label,
                        variant: entry.label,
                        detail: uiOpt ? `UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : "handUsageOptionsに項目なし",
                    })
                }
            }
        }
    }

    // 2h. useHandBurstEffect（BS17-043 + 【光芒】アタッカー盤面で検査）
    if (isMagic && hasBurst) {
        for (let si = 0; si < SITUATIONS.length; si++) {
            const sit = SITUATIONS[si]!
            const entry = getBaseBoard(si, true, "reserve", "handBurst")
            const handOpts = withHandView(entry, cid, (view) => handUsageOptions(view as never, AUDIT_ME, 0))
            const st = statOf("useHandBurstEffect")
            st.tested += 1
            const uiOpt = handOpts.find((o) => o.kind === "handBurstEffect")
            const uiUsable = optionShowsUsable(uiOpt)
            const err = tryActionOnBase(entry.state, (s) => {
                s.players[AUDIT_ME].hand = [cid]
            }, { type: "useHandBurstEffect", handIndex: 0 })
            if (err === null) {
                st.accepted += 1
                markAccepted("useHandBurstEffect", cid)
            }
            if (uiUsable && err !== null) {
                recordMismatch({
                    dir: "UIのみ",
                    op: "useHandBurstEffect",
                    cardId: cid,
                    name: card.name,
                    situation: sit.label,
                    variant: "光芒支援あり",
                    detail: `サーバー拒否:「${err}」`,
                })
            } else if (!uiUsable && err === null) {
                recordMismatch({
                    dir: "エンジンのみ",
                    op: "useHandBurstEffect",
                    cardId: cid,
                    name: card.name,
                    situation: sit.label,
                    variant: "光芒支援あり",
                    detail: "handUsageOptionsに項目なし/不可",
                })
            }
        }
    }

    // --- 手元（召喚方式を持つカード・マジックカードのみ高速走査）---
    if (hasKeyword(card, "soku") || hasKeyword(card, "soulSoku") || hasFlashSummonEff || isMagic) {
        for (let si = 0; si < SITUATIONS.length; si++) {
            const sit = SITUATIONS[si]!
            const entry = getBaseBoard(si, true, "reserve", "none")
            const tgOpts = withTegamotoView(entry, cid, (view) => tegamotoUsageOptions(view as never, AUDIT_ME, 0))
            const setTg = (s: GameState) => {
                s.players[AUDIT_ME].tegamoto = [cid]
            }
            if (isSummonableType) {
                for (const def of summonModesFor(entry.view as never, AUDIT_ME, cid, "tegamoto")) {
                    const op = `tegamoto:${modeKey(def.mode)}`
                    const st = statOf(op)
                    st.tested += 1
                    const uiOpt = tgOpts.find((o) => o.kind === "summon" && sameMode(o.mode, def.mode))
                    const uiUsable = optionShowsUsable(uiOpt)
                    const err = tryActionOnBase(entry.state, setTg, uiOpt?.kind === "summon" ? uiOpt.action : { type: "summon", handIndex: 0, fromTegamoto: true, mode: def.mode })
                    if (err === null) {
                        st.accepted += 1
                        markAccepted(op, cid)
                    }
                    if (uiUsable && err !== null) {
                        recordMismatch({
                            dir: "UIのみ",
                            op,
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: "手元",
                            detail: `サーバー拒否:「${err}」`,
                        })
                    } else if (!uiUsable && err === null) {
                        recordMismatch({
                            dir: "エンジンのみ",
                            op,
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: "手元",
                            detail: uiOpt ? `UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : "tegamotoUsageOptionsに項目なし",
                        })
                    }
                }
            }
            if (isMagicCard(card as never, "tegamoto", entry.view as never, AUDIT_ME)) {
                for (const timing of ["main", "flash"] as const) {
                    const op = `tegamoto:castMagic:${timing}`
                    const st = statOf(op)
                    st.tested += 1
                    const uiOpt = tgOpts.find((o) => o.kind === "magic" && o.timing === timing)
                    const uiUsable = optionShowsUsable(uiOpt)
                    let err = tryActionOnBase(entry.state, setTg, { type: "castMagic", handIndex: 0, fromTegamoto: true, timing })
                    if (err !== null && entry.state.players[AUDIT_ME].soulCore?.zone === "reserve") {
                        const errSoul = tryActionOnBase(entry.state, setTg, {
                            type: "castMagic",
                            handIndex: 0,
                            fromTegamoto: true,
                            timing,
                            paySoulCoreFromReserve: true,
                        })
                        if (errSoul === null) err = null
                    }
                    if (err === null) {
                        st.accepted += 1
                        markAccepted(op, cid)
                    }
                    if (uiUsable && err !== null) {
                        recordMismatch({
                            dir: "UIのみ",
                            op,
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: "手元",
                            detail: `サーバー拒否:「${err}」`,
                        })
                    } else if (!uiUsable && err === null) {
                        recordMismatch({
                            dir: "エンジンのみ",
                            op,
                            cardId: cid,
                            name: card.name,
                            situation: sit.label,
                            variant: "手元",
                            detail: uiOpt ? `UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : "tegamotoUsageOptionsに項目なし",
                        })
                    }
                }
            }
            if (hasKourin) {
                const op = "tegamoto:kourin"
                const st = statOf(op)
                st.tested += 1
                const uiOpt = tgOpts.find((o) => o.kind === "kourin")
                const uiUsable = optionShowsUsable(uiOpt)
                const fieldTargets = entry.state.players[AUDIT_ME].field.spirits.map((s) => s.instanceId)
                let acceptedErr: string | null = "候補なし"
                let acceptedAny = false
                const preferred = uiOpt?.kind === "kourin" && uiOpt.candidateIds[0] ? [uiOpt.candidateIds[0]] : fieldTargets
                for (const tid of preferred) {
                    const err = tryActionOnBase(entry.state, setTg, { type: "kourin", handIndex: 0, fromTegamoto: true, targetInstanceId: tid })
                    if (err === null) {
                        acceptedAny = true
                        acceptedErr = null
                        break
                    }
                    acceptedErr = err
                }
                if (acceptedAny) {
                    st.accepted += 1
                    markAccepted(op, cid)
                }
                if (uiUsable && !acceptedAny) {
                    recordMismatch({
                        dir: "UIのみ",
                        op,
                        cardId: cid,
                        name: card.name,
                        situation: sit.label,
                        variant: "手元",
                        detail: `サーバー拒否:「${acceptedErr}」`,
                    })
                } else if (!uiUsable && acceptedAny) {
                    recordMismatch({
                        dir: "エンジンのみ",
                        op,
                        cardId: cid,
                        name: card.name,
                        situation: sit.label,
                        variant: "手元",
                        detail: uiOpt ? `UI不可理由:「${uiOpt.denial ?? "コア不足"}」` : "tegamotoUsageOptionsに項目なし",
                    })
                }
            }
        }
    }

    // --- トラッシュ（flashSummonFromTrash または呪鬼の BS31-088 支援）---
    if (hasTrashFlash || (isSummonableType && hasJukiFamily)) {
        for (let si = 0; si < SITUATIONS.length; si++) {
            const sit = SITUATIONS[si]!
            const entry = getBaseBoard(si, true, "reserve", hasJukiFamily ? "trashSummon" : "none")
            const cloned = structuredClone(entry.state)
            cloned.players[AUDIT_ME].trashCards = [cid]
            const view = viewFor(cloned, { kind: "player", pid: AUDIT_ME })
            const st = statOf("summonFromTrash")
            st.tested += 1
            const uiUsable = view.trashSummonable?.includes(0) ?? false
            const pay = trashSummonPayment(cloned, AUDIT_ME, 0)
            const action: GameAction = pay
                ? {
                      type: "summonFromTrash",
                      trashIndex: 0,
                      ...(pay.level !== undefined ? { level: pay.level } : {}),
                      ...(pay.cores !== undefined ? { cores: pay.cores } : {}),
                      ...(pay.paySources !== undefined ? { paySources: pay.paySources } : {}),
                      ...(pay.paySoulCoreFromReserve !== undefined ? { paySoulCoreFromReserve: pay.paySoulCoreFromReserve } : {}),
                      ...(pay.placeSoulCoreFromReserve !== undefined ? { placeSoulCoreFromReserve: pay.placeSoulCoreFromReserve } : {}),
                      ...(pay.exReductionTrashIndices !== undefined ? { exReductionTrashIndices: pay.exReductionTrashIndices } : {}),
                      ...(pay.conditionExhaustSourceId !== undefined ? { conditionExhaustSourceId: pay.conditionExhaustSourceId } : {}),
                  }
                : { type: "summonFromTrash", trashIndex: 0, paySoulCoreFromReserve: true }
            const err = handleAction(cloned, AUDIT_ME, action)
            if (err === null) {
                st.accepted += 1
                markAccepted("summonFromTrash", cid)
            }
            if (uiUsable && err !== null) {
                recordMismatch({
                    dir: "UIのみ",
                    op: "summonFromTrash",
                    cardId: cid,
                    name: card.name,
                    situation: sit.label,
                    variant: hasJukiFamily ? "トラッシュ/呪鬼支援" : "トラッシュ",
                    detail: `サーバー拒否:「${err}」`,
                })
            } else if (!uiUsable && err === null) {
                recordMismatch({
                    dir: "エンジンのみ",
                    op: "summonFromTrash",
                    cardId: cid,
                    name: card.name,
                    situation: sit.label,
                    variant: hasJukiFamily ? "トラッシュ/呪鬼支援" : "トラッシュ",
                    detail: "trashSummonableに含まれないがエンジンは受理",
                })
            }
        }
    }
}

const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2)
const modeLabel = RUN_ALL ? "全カード" : "間引き（全件は --all）"
console.log(`${modeLabel} ${String(TARGET_CARDS.length)}/${String(ALL_AUDIT_CARDS.length)}枚 × ${String(SITUATIONS.length)}場面を両向きで突き合わせ（${elapsedSec}s）`)
console.log()
console.log("操作ごとの集計:")
for (const [op, st] of [...stats.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(
        `  ${op}: 試した ${String(st.tested)} / 受理 ${String(st.accepted)} / UIのみ ${String(st.uiOnly)} / エンジンのみ ${String(st.engineOnly)}`,
    )
}

// エンジンが一度も受理しなかったカード×操作を出す（黙って飛ばさない）
console.log()
let totalUnaccepted = 0
for (const [op, appSet] of [...applicableCards.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const accSet = acceptedCards.get(op) ?? new Set<string>()
    const missing = [...appSet].filter((id) => !accSet.has(id)).sort()
    if (missing.length === 0) continue
    totalUnaccepted += missing.length
    const sample = missing.slice(0, 15).join(", ")
    const suffix = missing.length > 15 ? ` ...ほか ${String(missing.length - 15)}枚` : ""
    console.log(`  [未受理] ${op}: ${String(missing.length)}/${String(appSet.size)}枚 (${sample}${suffix})`)
}
if (totalUnaccepted === 0) {
    console.log("全操作で、対象カードは少なくとも1回エンジンに受理されました。")
}

console.log()
if (allowedPaymentHits.length > 0) {
    console.log(`支払い理由のため除外 ${String(allowedPaymentHits.length)}件:`)
    for (const h of allowedPaymentHits) {
        console.log(`  [支払い理由] ${h.op} ${h.cardId} ${h.name} | ${h.reason}`)
    }
}
if (mismatches.length === 0) {
    console.log("食い違い 0件（UIとエンジンが一致） ✅")
} else {
    console.log(`★ 食い違い ${String(mismatches.length)}件`)
    const limit = 80
    for (const m of mismatches.slice(0, limit)) {
        console.log(`  [${m.dir}] ${m.op} ${m.cardId} ${m.name} | ${m.situation} / ${m.variant} | ${m.detail}`)
    }
    if (mismatches.length > limit) {
        console.log(`  ...ほか ${String(mismatches.length - limit)}件`)
    }
    process.exitCode = 1
}
