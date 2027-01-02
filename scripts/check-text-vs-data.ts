/**
 * 効果文と構造化データの突き合わせ検査スクリプト
 *
 * 各カードの効果文を check-effect-gaps.ts と同じ見出し規則で節に分け、
 * 言い回しの正規表現と effects[] エントリの値を規則表で突き合わせる。
 *
 * 使い方:
 *   npx tsx scripts/check-text-vs-data.ts [--check] [--update-baseline] [--json] [--card BS35-039]
 */

import * as fs from "fs"
import * as path from "path"
import { loadAllCards } from "../data/loadCards"
import type { CardData, EffectDef } from "../server/src/type"
import { matchEffectSections, parseEffectSections } from "../shared/rules/effectSectionMatch"
import { isEffectPayPaid, isValidEffectPay } from "../shared/rules/effectPay"

// ---- 型 ----
interface CardEffect {
    id: string
    kind: string
    levels?: number[] | null
    timing?: string
    trigger?: string
    event?: string
    optional?: boolean
    oncePerTurn?: boolean
    onceScope?: string
    [key: string]: unknown
}

interface Card {
    cardId: string
    name: string
    type: string
    effect: string
    effects: CardEffect[]
}

interface TextBlock {
    header: string | null
    levels: number[] | null
    body: string
}

export interface Hit {
    key: string // `${cardId}:${rule}:${entryId}`
    cardId: string
    name: string
    rule: string
    entryId: string
    sentence: string
    detail: string
}

interface Baseline {
    version: number
    description: string
    known: Record<string, { name: string; rule: string; entryId: string; detail: string }>
}

interface RuleDef {
    name: string
    label: string
    pattern: RegExp
    matchHeader?: true
    matchHeaderOrBody?: true // 見出しと本文の両方を対象にする（見出しの有無そのものを見る規則）
    check: (block: TextBlock, matchedSentence: string, entries: CardEffect[], card: Card) => { entryId: string; detail: string } | null
}

// 括弧内の定型注釈（例: (この効果は手札から使用できる)）を落とす
function stripReminderParens(text: string): string {
    return text.replace(/[（(][^）)\n]*(?:手札から使用できる|この効果はターンに|シンボルがあるとき|トラッシュに置く|ライフが減ったとき|発動できる|フィールドを離れるとき破棄する)[^）)\n]*[）)]/g, (m) =>
        m.includes("この効果はターンに1回しか使えない") ? m : ""
    )
}

// ---- 再帰走査ヘルパー ----
function collectNodes(obj: unknown, pred: (n: Record<string, unknown>) => boolean, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
    if (!obj || typeof obj !== "object") return out
    if (Array.isArray(obj)) {
        for (const item of obj) collectNodes(item, pred, out)
        return out
    }
    const rec = obj as Record<string, unknown>
    if (pred(rec)) out.push(rec)
    for (const v of Object.values(rec)) {
        if (v && typeof v === "object") collectNodes(v, pred, out)
    }
    return out
}

function hasKeyVal(obj: unknown, key: string, val?: unknown): boolean {
    return collectNodes(obj, (n) => key in n && (val === undefined ? n[key] !== undefined : n[key] === val)).length > 0
}

function filterHasUltimate(filter: unknown): boolean {
    if (!filter || typeof filter !== "object") return false
    const f = filter as Record<string, unknown>
    if (Array.isArray(f.kinds) && f.kinds.includes("ultimate")) return true
    if (f.includeUltimate === true) return true
    if (Array.isArray(f.anyOf) && f.anyOf.some((sub) => filterHasUltimate(sub))) return true
    return false
}

const SYMBOL_WORDS = new Set(["赤", "紫", "緑", "白", "黄", "青", "究極", "ソウルコア", "神"])
// 無償召喚の文言（コストを支払わずに／ノーコスト）
// 1つの節に「召喚できる」と「この効果で◯を召喚するとき、コストを支払わずに」の両方がある（BSC25-019）。
// 有償と無償の召喚が両方書いてあれば、文ごとの照合はしない
function hasBothSummonPays(e: unknown): boolean {
    const nodes = collectNodes(e as Parameters<typeof collectNodes>[0], (n) => (n.type === "moveCards" && (n.dest === "summon" || n.dest === "summonOrPlace")) || n.type === "summon")
    const paid = (n: Record<string, unknown>): boolean => (n.type === "summon" ? n.payCost === true : isValidEffectPay(n.pay) && isEffectPayPaid(n.pay))
    return nodes.some(paid) && nodes.some((n) => !paid(n))
}

const FREE_SUMMON_RE = /コストを支払わず(?:に)?|ノーコスト/
// 効果による召喚ではなく、通常召喚の手順・キーワード説明に過ぎない文言
const NON_EFFECT_SUMMON_RE = /【神速】|手札からフラッシュ|召喚条件|召喚コストの支払い/
// 文末の可能動詞（〜ける／〜せる／〜れる／〜られる）。使役（〜させる）・受け身（〜される／置かれる等）・非可能（続ける／くれる）は除く
const POTENTIAL_VERB_RE = /(?:ける|せる|れる|られる)[」”\)）]*$/
const NON_POTENTIAL_VERB_RE = /(?:させる|される|置かれる|続ける|くれる|受けられる|与えられる)[」”\)）]*$/
// 効果自体が任意確認を持つ kind（optional 欄を書かない仕様）
const INHERENTLY_OPTIONAL_KINDS = new Set(["activated", "seimeiReplace", "lifeDamageReplace", "handSwapWithField", "swapWithHand", "handSwapOnEvent", "accelUseWhenRevealed"])
// 可能動詞の任意確認が漏れていないか検査する対象 kind（継続・キーワードは除く）
const ACTIONABLE_KINDS = new Set([
    "triggered",
    "fieldEvent",
    "step",
    "magic",
    "burst",
    "handActivated",
    "flashSummonFromHand",
    "reviveOnDestroy",
    "battleWon",
])

function entryHasOptionalAction(e: CardEffect): boolean {
    if (e.optional === true || INHERENTLY_OPTIONAL_KINDS.has(e.kind)) return true
    if (
        collectNodes(
            e,
            (n) =>
                n.optional === true ||
                n.declinable === true ||
                n.upTo === true ||
                n.ask === true ||
                n.thenMayReturnToHand === true ||
                n.type === "pay" ||
                // lifeLossDeckExcludeGuard（BSC33-056）は守り方の選択で任意確認を出し、「その後フィールドに置ける」も聞く
                (n.type === "timedEffect" &&
                    Array.isArray(n.content) &&
                    n.content.some((c) => (c as Record<string, unknown>).type === "lifeLossDeckExcludeGuard")) ||
                (n.type === "chooseActionMode" &&
                    Array.isArray(n.modes) &&
                    n.modes.some((m) => Array.isArray((m as Record<string, unknown>).actions) && ((m as Record<string, unknown>).actions as unknown[]).length === 0))
        ).length > 0
    ) {
        return true
    }
    return false
}

// ---- 規則表（言い回しの正規表現 → エントリに期待する値） ----
const RULES: RuleDef[] = [
    {
        name: "summon-pay-cost",
        label: "「コストを支払わずに」の無い召喚は pay:\"cost\"（無償に倒れていないか）",
        pattern: /(?:手札|トラッシュ|手元|オープンした|デッキ)[^。]*召喚(?:する|できる)/,
        check: (block, sentence, entries) => {
            // バースト効果の節の召喚は書かれていなくても無償（公式 Q5010・Q19265）
            if (/^【S?バースト/.test(block.header ?? "")) return null
            // 【不死】の説明文（「破壊されたとき召喚できる」）はキーワード自体で処理されるため除外
            if (/^【不死/.test(block.header ?? "") || /^【不死/.test(block.body)) return null
            if (FREE_SUMMON_RE.test(sentence) || NON_EFFECT_SUMMON_RE.test(sentence)) return null
            for (const e of entries) {
                if (e.kind === "burst") continue
                if (hasBothSummonPays(e)) continue
                const summons = collectNodes(e, (n) =>
                    (n.type === "moveCards" && (n.dest === "summon" || n.dest === "summonOrPlace")) ||
                    (n.type === "summon" && n.from === "hand")
                )
                for (const s of summons) {
                    if (s.type === "moveCards" && !(isValidEffectPay(s.pay) && isEffectPayPaid(s.pay)) && s.asPaidOriginalCost !== true) {
                        return { entryId: e.id, detail: `moveCards(${String(s.dest)}) に pay の支払い指定が無い` }
                    }
                    if (s.type === "summon" && s.payCost !== true) {
                        return { entryId: e.id, detail: `summon(hand) に payCost:true が無い` }
                    }
                }
            }
            return null
        },
    },
    {
        name: "summon-pay-free",
        label: "「コストを支払わずに召喚」に pay:\"cost\" が付いていないか",
        pattern: /コストを支払わず(?:に)?[^。]*召喚/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                if (hasBothSummonPays(e)) continue
                const summons = collectNodes(e, (n) =>
                    (n.type === "moveCards" && (n.dest === "summon" || n.dest === "summonOrPlace") && isValidEffectPay(n.pay) && isEffectPayPaid(n.pay)) ||
                    (n.type === "summon" && n.payCost === true)
                )
                if (summons.length > 0) {
                    return { entryId: e.id, detail: `無償召喚の文言なのに pay:"cost"/payCost:true がある` }
                }
            }
            return null
        },
    },
    {
        name: "summon-cost-all-for",
        label: "「Nコストで召喚コストすべてを支払う」は summonCostAllFor（pay=N・対象名の完全一致）",
        pattern: /(\d+)コストで召喚コストすべて/,
        check: (_block, sentence, entries) => {
            const pay = Number(sentence.match(/(\d+)コストで召喚コストすべて/)![1])
            const names = [...sentence.matchAll(/\[([^\]\n]{2,})\]/g)].map((m) => m[1]!)
            const hit = entries.find((e) => e.kind === "summonCostAllFor")
            if (!hit) return { entryId: entries[0]?.id ?? "?", detail: `summonCostAllFor のエントリが無い` }
            const rec = hit as unknown as Record<string, unknown>
            if (rec.pay !== pay) return { entryId: hit.id, detail: `summonCostAllFor.pay が文の${pay}と違う（${String(rec.pay)}）` }
            if (names.length > 0 && !names.includes(rec.cardName as string)) {
                return { entryId: hit.id, detail: `summonCostAllFor.cardName が文の対象名と違う（${String(rec.cardName)}）` }
            }
            return null
        },
    },
    {
        name: "exact-card-name",
        label: "角括弧 [カード名] の完全一致指定に nameIncludes を使っていないか",
        pattern: /\[([^\]\n]{2,})\]/,
        check: (_block, sentence, entries) => {
            if (/と入っている|を含む/.test(sentence)) return null
            const names = [...sentence.matchAll(/\[([^\]\n]{2,})\]/g)]
                .map((m) => m[1]!)
                .filter((n) => !SYMBOL_WORDS.has(n) && !n.includes("/"))
            if (names.length === 0) return null
            for (const e of entries) {
                const bad = collectNodes(e, (n) => n.kind !== "nameAsGrant" && typeof n.nameIncludes === "string" && names.includes(n.nameIncludes))
                if (bad.length > 0) {
                    return { entryId: e.id, detail: `[${String(bad[0]!.nameIncludes)}] が name でなく nameIncludes になっている` }
                }
            }
            return null
        },
    },
    {
        name: "up-to-flag",
        label: "「N体まで／N枚まで」に upTo:true（または等価の任意上限）があるか",
        pattern: /[0-9０-９]+(?:体|枚)まで(?!しか)/,
        check: (_block, sentence, entries) => {
            if (/コスト合計|BP合計|手札が\d+枚|枚になるまで|ターンに\d+回まで|までしか/.test(sentence)) return null
            // 「煌臨元カードN枚まで」の上限は moveKourinOrigin の枚数に書く（続くデッキ破棄などの枚数ではない）
            if (/煌臨元カード[^。]*[0-9０-９]+枚まで/.test(sentence)) {
                for (const e of entries) {
                    const bad = collectNodes(e, (n) => n.type === "moveKourinOrigin" && (n.source as { count?: { kind?: string } } | undefined)?.count?.kind !== "upTo")
                    if (bad.length > 0) return { entryId: e.id, detail: "moveKourinOrigin の枚数が upTo でない" }
                }
                return null
            }
            const isBody = /[0-9０-９]+体まで/.test(sentence)
            const actionTypes = isBody
                ? new Set(["destroy", "exhaust", "return", "refresh", "timedEffect", "bpMinus", "directAttack"])
                : new Set(["moveCards", "summon", "revealOpen", "discard", "deployNexus", "toTegamoto"])
            for (const e of entries) {
                const acts = collectNodes(e, (n) => typeof n.type === "string" && actionTypes.has(n.type))
                if (acts.length === 0) continue
                const hasUpTo = acts.some((a) =>
                    a.upTo !== undefined ||
                    a.anyMax !== undefined ||
                    a.count === "any" ||
                    a.count === "all" ||
                    a.costBudget !== undefined ||
                    a.bpBudget !== undefined ||
                    a.budget !== undefined ||
                    a.declinable === true ||
                    a.optional === true ||
                    a.maxTargets !== undefined
                )
                if (!hasUpTo) {
                    return { entryId: e.id, detail: `${String(acts[0]!.type)}(count:${String(acts[0]!.count)}) に upTo:true が無い` }
                }
            }
            return null
        },
    },
    {
        name: "draw-count-before-draw",
        label: "「（ステップ開始時、）〜を破棄することで、ドローの枚数を+N枚する」は通常のドローの前に聞く（step の beforeStepAction）",
        pattern: /ことで、ドローの枚数を\+\d+枚する/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                if (e.kind === "step" && e.step === "draw" && e.beforeStepAction !== true) {
                    return { entryId: e.id, detail: "beforeStepAction:true が無い（通常のドローのあとに聞いてしまい、引いたカードを破棄に使える）" }
                }
            }
            return null
        },
    },
    {
        name: "own-life-lost-cause",
        label: "「自分のライフが減ったとき」は原因を問わない（ownLifeLost）。「相手によって」「相手の〜のアタックで」とあるときだけ ownLifeDamaged（Q6216）",
        pattern: /自分のライフが(?:1度に\d+以上)?減(?:った|る|らされた)とき/,
        check: (_block, sentence, entries) => {
            const byOpponent = /相手(?:の[^、]*)?(?:によって|のアタックで)/.test(sentence)
            const byOpponentSpirit = /相手のスピリットによって/.test(sentence)
            for (const e of entries) {
                if (e.kind === "freeSummonFromHand" && e.event === "ownLifeLost") {
                    if (byOpponentSpirit && e.cause !== "opponentSpirit") return { entryId: e.id, detail: "「相手のスピリットによって」なのに cause が opponentSpirit でない" }
                    if (!byOpponent && e.cause === "opponentSpirit") return { entryId: e.id, detail: "「相手によって」と書かれていないのに cause:opponentSpirit（相手のスピリットによる減少だけ）" }
                    continue
                }
                if (e.kind !== "fieldEvent") continue
                if (!byOpponent && e.event === "ownLifeDamaged") return { entryId: e.id, detail: "「相手によって」と書かれていないのに ownLifeDamaged（相手による減少だけ）" }
                if (byOpponent && e.event === "ownLifeLost") return { entryId: e.id, detail: "「相手によって」なのに ownLifeLost（原因を問わない）" }
            }
            return null
        },
    },
    {
        name: "own-destroyed-cause",
        label: "「相手によって破壊されたとき」はバトルも含む（byOpponentOnly）。「相手の効果で」は含まない（byOpponentEffectOnly）（Q17787・CONFIRMED_RULES）",
        pattern: /(?:相手によって[^。]*|相手の効果で[^。]*)(?:消滅|破壊)(?:\/破壊)?されたとき/,
        check: (_block, sentence, entries) => {
            const byEffect = /相手の効果で[^。]*(?:消滅|破壊)(?:\/破壊)?されたとき/.test(sentence)
            for (const e of entries) {
                if (e.kind !== "fieldEvent" || e.event !== "ownSpiritDestroyed") continue
                if (byEffect && e.byOpponentOnly === true) return { entryId: e.id, detail: "「相手の効果で」なのに byOpponentOnly（バトルでの破壊でも働く）" }
                if (!byEffect && e.byOpponentEffectOnly === true) return { entryId: e.id, detail: "「相手によって」なのに byOpponentEffectOnly（バトルでの破壊で働かない）" }
            }
            return null
        },
    },
    {
        name: "opponent-life-lost-cause",
        label: "「相手のライフが減ったとき」は原因を問わない（opponentLifeLost）。「アタックによって相手のライフを減らしたとき」を opponentLifeLost で書くなら byAttackOnly（Q6216・#1895）",
        pattern: /相手のライフが減ったとき|アタックによって相手のライフを減らしたとき/,
        check: (_block, sentence, entries) => {
            const oppEntries = entries.filter((e) => e.kind === "fieldEvent" && e.event === "opponentLifeLost")
            if (/アタック(?:によって相手のライフを減らした|で相手のライフが減った)とき/.test(sentence)) {
                for (const e of oppEntries) {
                    if (e.byAttackOnly !== true) return { entryId: e.id, detail: "「アタックによって」なのに opponentLifeLost に byAttackOnly が無い（コスト・効果でも働く）" }
                }
                return null
            }
            // 「〜を持つ自分のスピリットの効果で相手のライフが減ったとき」は原因を絞る ownSpiritReducedLife＋byEffectOnly（BS51-024）
            if (/スピリットの効果で相手のライフが減ったとき/.test(sentence) && entries.some((e) => e.kind === "fieldEvent" && e.event === "ownSpiritReducedLife" && e.byEffectOnly === true)) return null
            // 手札からの召喚誘発（C13A-10・CB13-035 等）は freeSummonFromHand(event:"opponentLifeLost")
            if (entries.some((e) => e.kind === "freeSummonFromHand" && e.event === "opponentLifeLost")) return null
            if (oppEntries.length === 0) {
                const first = entries[0]
                return first ? { entryId: first.id, detail: "「相手のライフが減ったとき」なのに opponentLifeLost のエントリが無い" } : null
            }
            for (const e of oppEntries) {
                if (e.byAttackOnly === true) return { entryId: e.id, detail: "原因を問わない「相手のライフが減ったとき」なのに byAttackOnly（アタックによる減少だけ）" }
            }
            return null
        },
    },
    {
        name: "optional-flag",
        label: "「〜オープンできる／ドローできる／指定してアタックできる」や文末の可能動詞に optional 等があるか",
        pattern: /(?:オープンできる|ドローできる|指定してアタックできる|指定し、そのスピリットにアタックできる|ライフに置ける|(?:ける|せる|れる|られる)[」”\)）]*$)/,
        check: (block, sentence, entries, card) => {
            if (/ことで、/.test(sentence)) return null
            const wantsReveal = /オープンできる/.test(sentence)
            const wantsDraw = /ドローできる/.test(sentence)
            // 「指定してアタックできる」は directAttack が既定で requestUpToChoice（0体選択可）を出すため任意。
            // 「指定し、そのスピリットにアタックできる」（Q19704）だけ optional:true が要る
            const wantsDirect = /指定し、そのスピリットにアタックできる/.test(sentence)
            const wantsLife = /ライフに置ける/.test(sentence)
            const isPotential = POTENTIAL_VERB_RE.test(sentence) && !NON_POTENTIAL_VERB_RE.test(sentence)
            // 「かわりに〜ドローできる」は lifeDamageReplace 自体が任意確認を出す（アタック時節に書かれても別エントリになる）
            const drawCoveredByLifeReplace = wantsDraw && /かわりに/.test(sentence) && card.effects.some((x) => x.kind === "lifeDamageReplace")
            for (const e of entries) {
                if (e.optional === true || e.kind === "activated") continue
                if (wantsReveal) {
                    const opens = collectNodes(e, (n) => n.type === "revealOpen")
                    const wrappedAsOptional =
                        // if optional:true で包んだオープン（BSC32-007-1：破棄と同時だが任意）も任意として扱う
                        collectNodes(e, (n) => n.type === "if" && n.optional === true && collectNodes(n.then, (x) => x.type === "revealOpen").length > 0).length > 0 ||
                        collectNodes(e, (n) => n.type === "pay" && (n.cost as Record<string, unknown> | undefined)?.type === "revealOpen").length > 0 ||
                        collectNodes(
                            e,
                            (n) =>
                                n.type === "chooseActionMode" &&
                                Array.isArray(n.modes) &&
                                n.modes.some((m) => Array.isArray((m as Record<string, unknown>).actions) && ((m as Record<string, unknown>).actions as unknown[]).length === 0)
                        ).length > 0
                    if (opens.length > 0 && !wrappedAsOptional && opens.every((o) => o.upTo !== true && o.optional !== true)) {
                        return { entryId: e.id, detail: `revealOpen に optional/upTo が無い` }
                    }
                }
                if (wantsDraw && !drawCoveredByLifeReplace && e.kind !== "lifeDamageReplace") {
                    const draws = collectNodes(e, (n) => n.type === "draw")
                    // if optional:true で包んだドローも任意（ターンに1回を2つのエントリで共有すると、使用済みのときに聞かないよう if の中に置く。CB07-056）
                    const wrapped = collectNodes(e, (n) => n.type === "if" && n.optional === true && collectNodes(n.then, (x) => x.type === "draw").length > 0).length > 0
                    if (draws.length > 0 && !wrapped && draws.every((d) => d.optional !== true && d.upTo !== true) && !hasKeyVal(e, "type", "pay")) {
                        return { entryId: e.id, detail: `draw に optional:true が無い` }
                    }
                }
                if (wantsDirect) {
                    const das = collectNodes(e, (n) => n.type === "directAttack")
                    if (das.length > 0 && das.every((d) => d.optional !== true)) {
                        return { entryId: e.id, detail: `directAttack に optional:true が無い` }
                    }
                }
                if (wantsLife) {
                    const ms = collectNodes(e, (n) => n.type === "moveSoulCore" && n.to === "life")
                    if (ms.length > 0 && ms.every((m) => m.optional !== true)) {
                        return { entryId: e.id, detail: `moveSoulCore(to:"life") に optional:true が無い` }
                    }
                }
            }
            if (isPotential) {
                // 【覚醒】【超覚醒】の説明文（「〜好きなだけ置ける」）はキーワード自体で処理されるため除外
                if (/【超?覚醒/.test(block.header ?? "") || /^【超?覚醒/.test(block.body)) return null
                // 《転醒》《六天転醒》《零転醒》は card.rebirth に構造化されており、card.effects 側の任意フラグでは判定しない
                if (/《(?:零|六天)?転醒/.test(block.header ?? "") || /^《(?:零|六天)?転醒/.test(block.body) || (/裏返せる[」”\)）]*$/.test(sentence) && Array.isArray((card as { rebirth?: unknown }).rebirth))) return null
                // 節内（またはカード内の置換・手札入替など任意kind）に任意確認が1つでもあれば合格
                if (entries.some((e) => entryHasOptionalAction(e))) return null
                const actionable = entries.filter((e) => ACTIONABLE_KINDS.has(e.kind))
                if (actionable.length > 0) {
                    return { entryId: actionable[0]!.id, detail: `可能動詞の任意文言なのに optional 等が無い` }
                }
            }
            return null
        },
    },
    {
        name: "core-dest-trash-void",
        label: "「ライフ/スピリットのコアをトラッシュ/ボイドに置く」の置き場が一致しているか",
        pattern: /相手のライフのコア[0-9０-９X]+個を(?:相手の|持ち主の)?(トラッシュ|ボイド)に置/,
        check: (_block, sentence, entries) => {
            const m = sentence.match(/相手のライフのコア[0-9０-９X]+個を(?:相手の|持ち主の)?(トラッシュ|ボイド)に置/)
            if (!m) return null
            const want = m[1] === "トラッシュ" ? "trash" : "void"
            for (const e of entries) {
                const crushes = collectNodes(e, (n) => n.type === "lifeCrush")
                const lifeRemoves = collectNodes(e, (n) => n.type === "removeCores" && Array.isArray(n.from) && n.from.includes("life"))
                const diffLife = collectNodes(e, (n) => n.type === "lifeCoresBySymbolDiff")
                if (crushes.length === 0 && lifeRemoves.length === 0 && diffLife.length === 0) continue
                const ok =
                    crushes.some((c) => c.dest === want) ||
                    lifeRemoves.some((r) => r.to === want) ||
                    diffLife.some((d) => d.dest === want)
                if (!ok) {
                    const actual = crushes[0]?.dest ?? lifeRemoves[0]?.to ?? diffLife[0]?.dest ?? "既定(reserve)"
                    return { entryId: e.id, detail: `ライフのコア置き場が ${want} でなく ${String(actual)}` }
                }
            }
            return null
        },
    },
    {
        name: "ultimate-target",
        label: "「スピリット/アルティメット」の対象にアルティメット（removeCores は from:\"field\" も）が含まれるか",
        pattern: /(?:スピリット\/アルティメット|アルティメット\/スピリット|スピリットかアルティメット)[^。、]*(?:コア|破壊|疲労|手札に戻|デッキ[^。、]*戻|BP-|指定してアタック)/,
        check: (_block, sentence, entries) => {
            if (/自分の(?:スピリット\/アルティメット|アルティメット\/スピリット|スピリットかアルティメット)[^。、]*相手のスピリット(?!\/アルティメット|かアルティメット)/.test(sentence)) {
                return null
            }
            const isCore = /(?:スピリット\/アルティメット|アルティメット\/スピリット|スピリットかアルティメット)[^。、]*コア/.test(sentence)
            const isDestroy = /(?:スピリット\/アルティメット|アルティメット\/スピリット|スピリットかアルティメット)[^。、]*破壊(?!された|した)/.test(sentence)
            const isExhaust = /(?:スピリット\/アルティメット|アルティメット\/スピリット|スピリットかアルティメット)[^。、]*(?<!重)疲労(?!した|状態)/.test(sentence)
            const isReturn = /(?:スピリット\/アルティメット|アルティメット\/スピリット|スピリットかアルティメット)[^。、]*(?:手札に戻|デッキ[^。、]*戻)(?!った|るとき)/.test(sentence)
            for (const e of entries) {
                if (isCore) {
                    // 盤面（spirit/field）から取る removeCores だけを検査する（self・reserve/trash/life のみは対象外）
                    const rcs = collectNodes(e, (n) => {
                        if (n.type !== "removeCores" || n.target === "self") return false
                        const from = Array.isArray(n.from) ? n.from : ["spirit"]
                        if (from.includes("life")) return false
                        return from.includes("spirit") || from.includes("field")
                    })
                    const hasUltCore = rcs.some((rc) => {
                        const from = Array.isArray(rc.from) ? rc.from : ["spirit"]
                        return from.includes("field") && rc.filter !== undefined && filterHasUltimate(rc.filter)
                    })
                    if (rcs.length > 0 && !hasUltCore) {
                        const rc = rcs[0]!
                        const from = Array.isArray(rc.from) ? rc.from : ["spirit"]
                        if (!from.includes("field")) {
                            return { entryId: e.id, detail: `removeCores の from(${JSON.stringify(rc.from ?? "省略→spirit")}) に "field" が無くアルティメットが漏れる` }
                        }
                        if (rc.filter !== undefined && !filterHasUltimate(rc.filter)) {
                            return { entryId: e.id, detail: `removeCores の filter.kinds に "ultimate" が無い` }
                        }
                        return { entryId: e.id, detail: `removeCores の filter 省略（既定スピリットのみ）でアルティメットが漏れる` }
                    }
                }
                const checks: [boolean, string][] = [
                    [isDestroy, "destroy"],
                    [isExhaust, "exhaust"],
                    [isReturn, "return"],
                ]
                for (const [cond, actType] of checks) {
                    if (!cond) continue
                    const acts = collectNodes(e, (n) => n.type === actType && n.target !== "self" && n.nexus !== "only")
                    const supportsUlt = (a: Record<string, unknown>): boolean =>
                        filterHasUltimate(a.filter) ||
                        // ブレイヴを対象にする return は、合体先の種類を hostKinds に書く
                        (Array.isArray(a.hostKinds) && a.hostKinds.includes("ultimate")) ||
                        (Array.isArray(a.eachFilter) && a.eachFilter.some((f) => filterHasUltimate(f)))
                    if (acts.length > 0 && acts.every((a) => !supportsUlt(a))) {
                        return { entryId: e.id, detail: `${actType} の filter.kinds に "ultimate" が無い` }
                    }
                }
            }
            return null
        },
    },
    {
        name: "cost-pay-field",
        label: "「Nコスト支払うことで」は場のコアからも払える（リザーブだけにしていないか。COST_MODEL.md）",
        pattern: /\dコスト支払(?:うことで|うか)/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                for (const pay of collectNodes(e, (n) => n.type === "pay")) {
                    if (collectNodes(pay.cost, (n) => n.type === "removeCores" && n.to === "trash" && JSON.stringify(n.from) === '["reserve"]').length > 0) {
                        return { entryId: e.id, detail: "支払いがリザーブのコアだけになっている（from は [\"field\", \"reserve\"]、target は \"spread\"）" }
                    }
                }
            }
            return null
        },
    },
    {
        name: "soushitatoki-not-pay",
        label: "「そうしたとき」（ことで無し）を pay で書いていないか",
        pattern: /そうしたとき/,
        check: (block, _sentence, entries) => {
            if (/ことで|ことによって/.test(block.body)) return null
            for (const e of entries) {
                const action = e.action as Record<string, unknown> | undefined
                // 【神技】の pay は〔コアN個をボイドに置く〕の支払いで、「そうしたとき」の前半ではない（BS46-X11）
                if (action && action.type === "pay" && action.costOnly !== true && e.ability !== "skill") {
                    return { entryId: e.id, detail: `「そうしたとき」なのに action.type が "pay"（コスト扱い）になっている` }
                }
            }
            return null
        },
    },
    {
        name: "draw-before-target",
        label: "「ドローし、対象を選ぶ処理」は同時解決なので対象を先に決める（sequence で draw が対象選択より前に無いか）（#2124）",
        pattern: /ドローし、/,
        check: (_block, sentence, entries) => {
            // 対象を選ばない後半（ボイドからコアを置く・このスピリットをBP+・回復して残る等）は順番を問わない
            const after = sentence.slice(sentence.indexOf("ドローし、") + "ドローし、".length)
            if (!/(?:破壊する|疲労させる|手札に戻す|指定する|相手のスピリットのコア|相手の合体しているブレイヴ|自分のフィールドからコア)/.test(after)) return null
            const targetTypes = new Set(["destroy", "destroyBrave", "exhaust", "moveCards", "removeCores", "placeCores", "designate"])
            const isTarget = (n: Record<string, unknown>): boolean =>
                typeof n.type === "string" && targetTypes.has(n.type) && n.target !== "self"
            for (const e of entries) {
                for (const seq of collectNodes(e, (n) => n.type === "sequence" && Array.isArray(n.actions))) {
                    const acts = seq.actions as Record<string, unknown>[]
                    const drawAt = acts.findIndex((a) => a.type === "draw")
                    const targetAt = acts.findIndex((a) => isTarget(a))
                    if (drawAt >= 0 && targetAt > drawAt) {
                        return { entryId: e.id, detail: `sequence が draw → ${String(acts[targetAt]!.type)} の順（引いたカードを見て対象を選べてしまう）` }
                    }
                }
            }
            // 1文が draw のエントリと対象選択のエントリに分かれている形も、引いてから選べてしまう
            const drawEntry = entries.findIndex((e) => collectNodes(e, (n) => n.type === "draw").length > 0)
            const targetEntry = entries.findIndex((e) => collectNodes(e, isTarget).length > 0)
            if (drawEntry >= 0 && targetEntry > drawEntry) {
                return { entryId: entries[drawEntry]!.id, detail: "draw のエントリが対象選択のエントリより前にある（引いたカードを見て対象を選べてしまう）" }
            }
            return null
        },
    },
    {
        name: "draw-before-target-saraani",
        label: "「ドローする。さらに、〜対象を選ぶ処理」も同時なので対象を先に決める（CONFIRMED_RULES「A。さらに、B」）",
        pattern: /^さらに、.*(?:相手の.*(?:破壊する|疲労させる|戻す|置く)|自分のトラッシュにある.*戻す)$/,
        check: (block, sentence, entries) => {
            const flat = block.body.replace(/\n/g, "")
            if (!flat.includes(`ドローする。${sentence}`)) return null
            const isTarget = (n: Record<string, unknown>): boolean =>
                typeof n.type === "string" && ["destroy", "destroyBrave", "exhaust", "moveCards", "removeCores", "return"].includes(n.type) && n.target !== "self"
            for (const e of entries) {
                for (const seq of collectNodes(e, (n) => n.type === "sequence" && Array.isArray(n.actions))) {
                    const acts = seq.actions as Record<string, unknown>[]
                    const drawAt = acts.findIndex((a) => a.type === "draw")
                    if (drawAt >= 0 && acts.findIndex((a) => a.type === "if" && collectNodes(a, isTarget).length > 0) > drawAt) {
                        return { entryId: e.id, detail: "draw のあとの if の中で対象を選んでいる（引いたカードを見て対象を選べてしまう）" }
                    }
                }
            }
            return null
        },
    },
    {
        name: "brave-destroy-scope",
        label: "「相手のブレイヴNつを破壊」（合体と書かれていない）はスピリット状態も対象（destroyBrave でなく removeOneOfAnyType）（#2124）",
        pattern: /相手のブレイヴ\d+つを破壊/,
        check: (_block, sentence, entries) => {
            // 「合体している相手のブレイヴ」は合体中だけが正しい
            if (/合体している相手のブレイヴ/.test(sentence)) return null
            for (const e of entries) {
                if (collectNodes(e, (n) => n.type === "destroyBrave").length > 0) {
                    return { entryId: e.id, detail: "「相手のブレイヴ」なのに destroyBrave（合体中のブレイヴしか選べない）" }
                }
            }
            return null
        },
    },
    {
        name: "once-scope-name",
        label: "「この効果はターンに1回しか使えない」に onceScope:\"name\" があるか",
        pattern: /この効果はターンに1回しか使えない|同じカード名のこの効果はターンに1回/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                // trashReturnOnOwnSpiritDestroyed はトラッシュのカードなので個体が無く、回数は常にカードごと（同名で共有）に数える
                if (e.kind !== "magic" && e.kind !== "trashReturnOnOwnSpiritDestroyed" && e.oncePerTurn === true && e.onceScope !== "name") {
                    return { entryId: e.id, detail: `oncePerTurn:true に onceScope:"name" が無い` }
                }
            }
            return null
        },
    },
    {
        name: "burst-summon-after-effect",
        label: "【バースト】「この効果発揮後、このカードを…召喚する」の召喚の前に settleDerived があるか（無いと、破壊時効果などより先に召喚される）",
        pattern: /この効果発揮後、この(スピリット)?カードをコストを支払わずに召喚する/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                if (e.kind !== "burst") continue
                for (const seq of collectNodes(e, (n) => n.type === "sequence" && Array.isArray(n.actions))) {
                    const actions = seq.actions as Record<string, unknown>[]
                    const at = actions.findIndex((x) => x.type === "summon" && x.from === "burst")
                    if (at > 0 && actions[at - 1]!.type !== "settleDerived") return { entryId: e.id, detail: "召喚の直前に settleDerived が無い" }
                }
            }
            return null
        },
    },
    {
        name: "after-effect-settle",
        label: "「（破壊・戻す・コア除去・召喚）。この効果発揮後、〜」のデータに settleDerived があるか（無いと、破壊時効果などより先に後半が起きる。CONFIRMED_RULES「この効果発揮後」）",
        pattern: /^この効果発揮後、/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                // 同じ節に結びつくほかの効果（起動・貸与の誘発）は対象外。【チェンジ】・thenPay・割り込みは、区切りを部品が持つ
                if (!["burst", "magic", "handActivated", "handBurstEffect"].includes(String(e.kind))) continue
                if (e.thenPay !== undefined || e.timing === "onOpponentMagicUse") continue
                const moves = collectNodes(e, (n) => (n.type === "destroy" || n.type === "return" || n.type === "removeCores" || (n.type === "moveCards" && n.dest === "summon")) && n.target !== "self" && n.side !== "own")
                const settles = collectNodes(e, (n) => n.type === "settleDerived" || n.type === "change")
                if (moves.length > 0 && settles.length === 0) return { entryId: e.id, detail: "「この効果発揮後」の前に settleDerived が無い" }
            }
            return null
        },
    },
    {
        name: "accel-tegamoto-after-effect",
        label: "【アクセル】の「この効果発揮後、このカードはオープンして手元に置く」の前に settleDerived があるか（無いと、破壊時効果などより先に手元へ置かれる）",
        pattern: /この効果発揮後、このカードはオープンして手元に置く/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                if (e.kind !== "handActivated" || e.timing === "onOpponentMagicUse") continue // マジックを無効にする割り込み（BS37-X03）は派生が起きない
                for (const seq of collectNodes(e, (n) => n.type === "sequence" && Array.isArray(n.actions))) {
                    const actions = seq.actions as Record<string, unknown>[]
                    const at = actions.findIndex((x) => x.type === "redirectUsedMagic" && x.to === "tegamoto")
                    if (at > 0 && actions[at - 1]!.type !== "settleDerived") return { entryId: e.id, detail: "手元に置く直前に settleDerived が無い" }
                }
            }
            return null
        },
    },
    {
        name: "armor-keyword",
        label: "【装甲】【重装甲】【超装甲】のキーワードが、効果文の見出しと同じか（超装甲はアルティメットの効果も受けない。取り違えると効きすぎる）",
        pattern: /./,
        matchHeader: true,
        check: (_block, header, entries) => {
            const m = header.match(/【(重装甲|超装甲|装甲)：/)
            if (!m) return null
            const want = { 装甲: "armor", 重装甲: "heavyArmor", 超装甲: "superArmor" }[m[1] as "装甲" | "重装甲" | "超装甲"]
            const wrong = entries.find((e) => e.kind === "keyword" && ["armor", "heavyArmor", "superArmor"].includes(String(e.keyword)) && e.keyword !== want)
            return wrong ? { entryId: wrong.id, detail: `見出しは【${m[1]}】なのに keyword が "${String(wrong.keyword)}"` } : null
        },
    },
    {
        name: "opponent-vanish-or-destroy",
        label: "「相手のスピリットが消滅/破壊されたとき」のデータが、消滅でも働くか（opponentSpiritDestroyed は破壊だけ。alsoOnVanish か消滅の出来事が要る）",
        pattern: /相手の[^、。]*(スピリット|アルティメット)[^、。]*[がを][^、。]*消滅\/破壊(され|し)たとき/,
        check: (_block, _sentence, entries) => {
            const e = entries.find((x) => x.kind === "fieldEvent" && x.event === "opponentSpiritDestroyed" && x.alsoOnVanish !== true)
            if (!e || entries.some((x) => x.kind === "fieldEvent" && (x.event === "anySpiritVanished" || x.event === "opponentSpiritVanished"))) return null
            return { entryId: e.id, detail: "消滅のときに働く形が無い（alsoOnVanish か、消滅の出来事のエントリ）" }
        },
    },
    {
        name: "own-vanish-or-destroy",
        label: "「自分の（この）スピリットが消滅/破壊されたとき」のデータが、消滅でも働くか（ownSpiritDestroyed は破壊だけ）。逆に「破壊されたとき」だけの効果に消滅の欄が無いか",
        pattern: /(自分の|この)[^、。]*(スピリット|アルティメット)[^、。]*が[^、。]*(消滅\/)?破壊されたとき/,
        check: (_block, sentence, entries) => {
            const keys = ["alsoOnVanish", "alsoOnVanishByOpponent", "byOpponentVanishOnly", "removedByEffectSourceTypes", "byKagemushaEffect"]
            const own = entries.filter((x) => x.kind === "fieldEvent" && x.event === "ownSpiritDestroyed")
            if (own.length === 0) return null
            const withVanish = own.find((x) => keys.some((k) => x[k] !== undefined))
            if (/消滅/.test(sentence)) return withVanish || entries.some((x) => /[vV]anish/.test(JSON.stringify(x))) ? null : { entryId: own[0]!.id, detail: "「消滅/破壊」なのに、消滅のときに働く欄が無い" }
            return withVanish ? { entryId: withVanish.id, detail: "「破壊されたとき」だけなのに、消滅でも働く欄がある" } : null
        },
    },
    {
        name: "burst-summon-source-spirit",
        label: "【バースト：相手の『このスピリットの召喚…時』発揮後】に summonSourceTypes:[\"spirit\"] があるか（省くとブレイヴの召喚時でも発動する）",
        pattern: /バースト：相手の『このスピリットの召喚/,
        matchHeader: true,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                if (e.kind === "burst" && e.event === "opponentSummonEffectResolved" && JSON.stringify(e.summonSourceTypes) !== '["spirit"]') {
                    return { entryId: e.id, detail: `スピリットの召喚時だけなのに summonSourceTypes が ${JSON.stringify(e.summonSourceTypes) ?? "無い"}` }
                }
            }
            return null
        },
    },
    {
        name: "burst-set-immunity-opponent",
        label: "「セットしているこのカードは相手の効果を受けない」に burstSetImmunity(from:\"opponent\") があるか",
        pattern: /セットしているこのカードは相手の効果を受けない/,
        check: (_block, _sentence, entries) => {
            const imm = entries.find((e) => e.kind === "burstSetImmunity")
            if (!imm) {
                return { entryId: entries[0]?.id ?? "?", detail: `セット時耐性の文言なのに burstSetImmunity が無い` }
            }
            if (imm.from !== "opponent") {
                return { entryId: imm.id, detail: `「相手の効果を受けない」なのに burstSetImmunity.from が "opponent" ではない（${String(imm.from)}）` }
            }
            return null
        },
    },
    {
        name: "burst-attack-subject-kinds",
        label: "【バースト：相手のスピリット/アルティメットのアタック後】に subjectKinds（spirit・ultimate の両方）があるか",
        pattern: /バースト：相手のスピリット\/アルティメットのアタック後/,
        matchHeader: true,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                const kinds = (e.subjectKinds as string[] | undefined) ?? []
                if (e.kind === "burst" && e.event === "anySpiritAttacked" && !(kinds.includes("spirit") && kinds.includes("ultimate"))) {
                    return { entryId: e.id, detail: "アルティメットのアタック後にも発動するのに subjectKinds が無い（省くとスピリットだけ）" }
                }
            }
            return null
        },
    },
    {
        name: "also-on-return-scope",
        label: "「フィールドを離れるとき」は alsoOnReturn:\"leave\"（手元も含む。Q17032）、「手札かデッキに戻るとき」は \"handOrDeck\"（手元を含まない）",
        pattern: /フィールドを離れるとき|手札かデッキに戻るとき/,
        check: (_block, sentence, entries) => {
            const expected = sentence.includes("フィールドを離れるとき") ? "leave" : "handOrDeck"
            for (const e of entries) {
                if (e.kind !== "reviveOnDestroy" || !("alsoOnReturn" in e)) continue
                if (e.alsoOnReturn !== expected) {
                    return { entryId: e.id, detail: `「${expected === "leave" ? "フィールドを離れるとき" : "手札かデッキに戻るとき"}」なのに alsoOnReturn が ${JSON.stringify(e.alsoOnReturn)}（"${expected}" のはず）` }
                }
            }
            return null
        },
    },
    {
        name: "burst-also-on-kourin",
        label: "「召喚/煌臨時』発揮後」のバーストに alsoOnKourin:true があるか",
        pattern: /召喚\/煌臨時』発揮後/,
        matchHeader: true,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                if (e.kind === "burst" && e.event === "opponentSummonEffectResolved" && e.alsoOnKourin !== true) {
                    return { entryId: e.id, detail: `「召喚/煌臨時』発揮後」のバーストなのに alsoOnKourin:true が無い` }
                }
            }
            return null
        },
    },
    {
        name: "no-hand-gain",
        label: "「手札を増やせない」に playerRule noHandGain があるか（C-18・BSC33-X03）",
        pattern: /手札を増やせない/,
        check: (_block, _sentence, entries) => {
            if (entries.some((e) => hasKeyVal(e, "type", "noHandGain"))) return null
            return { entryId: entries[0]?.id ?? "?", detail: "「手札を増やせない」の文言なのに playerRule noHandGain が無い" }
        },
    },
    {
        name: "destroyed-own-effects",
        label: "「この効果で破壊した〜の効果は発揮されない」の destroy が suppressOwnEffects:true か（破壊時だけを止める suppressOnDestroy では「フィールドに残る」「手札に戻る」が止まらない。CONFIRMED_RULES）",
        pattern: /この効果で破壊した[^。]*の効果は発揮されない/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                if (collectNodes(e, (n) => n.type === "destroy" && n.suppressOnDestroy === true && n.suppressOwnEffects !== true).length > 0) {
                    return { entryId: e.id, detail: "「この効果で破壊した〜の効果は発揮されない」なのに suppressOwnEffects:true が無い" }
                }
            }
            return null
        },
    },
    {
        name: "repeat-by-grandwalker-pay",
        label: "「コアN個までをボイドに置くことで、ボイドに置いたコア1個につき、この効果を1回発揮する」に repeatByGrandwalkerPay（max=N）があるか（C-19・BSC33-X04）",
        pattern: /コア(\d+)個までをボイドに置くことで、ボイドに置いたコア1個につき、この効果を1回発揮する/,
        check: (_block, sentence, entries) => {
            const m = sentence.match(/コア(\d+)個までをボイドに置くことで/)
            const max = m ? Number(m[1]) : NaN
            const nodes = entries.flatMap((e) => collectNodes(e, (n) => n.type === "removeCores" && n.repeatByGrandwalkerPay !== undefined))
            if (nodes.length === 0) {
                return { entryId: entries[0]?.id ?? "?", detail: "支払い連動の追加発揮の文言なのに removeCores.repeatByGrandwalkerPay が無い" }
            }
            const repeat = nodes[0]!.repeatByGrandwalkerPay as Record<string, unknown>
            if (repeat.max !== max || repeat.to !== "void") {
                return { entryId: entries[0]?.id ?? "?", detail: `repeatByGrandwalkerPay が max:${max}・to:"void" でない（max:${String(repeat.max)}・to:${String(repeat.to)}）` }
            }
            return null
        },
    },
    {
        name: "leaving-cores-partial",
        label: "「コア（合計）N個は、リザーブではなくトラッシュ/ボイドに置かれる」に leavingCoresPartial（count・dest・scope）があるか（C-20）",
        pattern: /コア(合計)?(\d+)個は、リザーブではなく(トラッシュ|ボイド)に置かれる/,
        check: (_block, sentence, entries) => {
            // 「この効果で戻した〜」は戻す効果そのものの指定（return の coresToTrash:N。BSC33-013）
            const m = /この効果で戻した/.test(sentence) ? null : sentence.match(/コア(合計)?(\d+)個は、リザーブではなく(トラッシュ|ボイド)に置かれる/)
            if (!m) return null
            const scope = m[1] ? "perBatch" : "perSpirit"
            const count = Number(m[2])
            const dest = m[3] === "トラッシュ" ? "trash" : "void"
            const entry = entries.find((e) => e.kind === "leavingCoresPartial")
            if (!entry) {
                return { entryId: entries[0]?.id ?? "?", detail: "リザーブではなく置かれるコアの文言なのに leavingCoresPartial が無い" }
            }
            if (entry.count !== count || entry.dest !== dest || entry.scope !== scope) {
                return { entryId: entry.id, detail: `leavingCoresPartial が count:${count}・dest:"${dest}"・scope:"${scope}" でない（count:${String(entry.count)}・dest:${String(entry.dest)}・scope:${String(entry.scope)}）` }
            }
            return null
        },
    },
    {
        name: "place-cores-spread",
        label: "置く先の体数が書かれていない「コアN個を〜スピリットに置く」は spread:true（分けて置ける。個数が数え方で決まる「〜1体につき、コア1個を」も同じ）",
        pattern: /コア(\d+)個(?:まで)?を[^。]*スピリットに置/,
        check: (_block, sentence, entries) => {
            const m = sentence.match(/コア(\d+)個(?:まで)?を([^。]*?)スピリットに置/)
            if (!m) return null
            const count = Number(m[1])
            const dest = m[2]!
            // 置く先が1体に決まっている言い回し（「このスピリット以外の〜」は決まっていないので除く）
            if (/1体|すべて|そのスピリット|それらのスピリット|召喚されたスピリット/.test(dest)) return null
            if (/このスピリット(?!以外)/.test(dest)) return null
            // コア1個は分ける余地が無い。ただし「〜につき」で個数が数え方で決まる形は合計が2個以上になりうる
            const counted = sentence.slice(0, m.index).includes("につき")
            if (count < 2 && !counted) return null
            for (const e of entries) {
                const nodes = collectNodes(e, (n) => n.type === "placeCores" && n.to === "spirit")
                for (const n of nodes) {
                    if (n.target === "self" || n.target === "all") continue
                    if (typeof n.count === "number" && n.count < 2 && n.countCounter === undefined) continue
                    if (n.spread !== true) {
                        return { entryId: e.id, detail: `置く先の体数が書かれていないのに placeCores に spread:true が無い（target:${JSON.stringify(n.target) ?? "無い"}）` }
                    }
                }
            }
            return null
        },
    },
    {
        name: "milled-before-trash",
        label: "「破棄されるとき、トラッシュに置くかわりに」「トラッシュに置かれる前に」はトラッシュの効果を使えない間も働く（beforeTrash）。「破棄されたとき」「破棄されたこのカードは」は働かない",
        pattern: /破棄効果」で破棄され|トラッシュに置かれたとき/,
        check: (_block, sentence, entries) => {
            const before = /トラッシュに置(?:くかわりに|かれる前に)/.test(sentence)
            const bad = entries.find((e) => hasKeyVal(e, "kind", "onMilledFromDeck") && !hasKeyVal(e, "interceptBeforeTrash", true) && hasKeyVal(e, "beforeTrash", true) !== before)
            return bad ? { entryId: bad.id, detail: before ? "beforeTrash が無い" : "トラッシュで発揮する効果に beforeTrash が付いている" } : null
        },
    },
    {
        name: "color-as-symbol-only",
        label: "「シンボルは◯としても扱う」は symbolOnly:true（カードの色は足さない。Q18137）。「色とシンボルは◯としても扱う」は symbolOnly を付けない",
        pattern: /シンボル(?:と軽減シンボル)?は、?[^。]*としても扱う/,
        check: (_block, sentence, entries) => {
            // 手元・トラッシュのシンボルをフィールドにあるものとして扱う文は色の付与ではない
            if (/フィールドにあるものとしても扱う/.test(sentence)) return null
            // 軽減シンボルだけの文は reductionAlsoColor の担当（「シンボルと軽減シンボルは」は下で見る）
            if (/軽減シンボルは/.test(sentence) && !/シンボルと軽減シンボルは/.test(sentence)) return null
            const colorAs = entries.filter((e) => e.kind === "colorAs" && e.colorOnly !== true)
            if (colorAs.length === 0) return null
            if (/色とシンボルは/.test(sentence)) {
                const bad = colorAs.find((e) => e.symbolOnly === true)
                return bad ? { entryId: bad.id, detail: "「色とシンボルは◯としても扱う」なのに symbolOnly:true が付いている（色が足されない）" } : null
            }
            // 「シンボルは神／究極としても扱う」だけの文は alsoGodSymbol／alsoUltimateSymbol の担当で、
            // colors は元の色の写しなので symbolOnly は要らない（CB10-017）
            const granted = sentence.slice(sentence.indexOf("は") + 1)
            if (!/[赤紫緑白黄青]/.test(granted)) return null
            const bad = colorAs.find((e) => e.symbolOnly !== true)
            return bad ? { entryId: bad.id, detail: "「シンボルは◯としても扱う」なのに symbolOnly:true が無く、カードの色まで足されている" } : null
        },
    },
    {
        name: "flash-summon-effect-heading",
        label: "フラッシュ召喚（flashSummonFromHand／flashSummonFromTrash）の flashEffect は見出しと一致する：見出しに「フラッシュ」があれば true（フラッシュ効果）、見出しが無く「フラッシュタイミングで」とだけあれば false（BS53-X04 Q8430・CB10-067）",
        pattern: /フラッシュ/,
        matchHeaderOrBody: true,
        check: (block, sentence, entries) => {
            const flashSummon = entries.filter((e) => e.kind === "flashSummonFromHand" || e.kind === "flashSummonFromTrash")
            if (flashSummon.length === 0) return null
            const headingFlash = /(^|\n)フラッシュ(?!タイミング)/.test(block.header ?? "")
            if (headingFlash) {
                const bad = flashSummon.find((e) => e.flashEffect !== true)
                return bad ? { entryId: bad.id, detail: "見出しに「フラッシュ」があるのに flashEffect:true でない（「フラッシュ効果を使えない」で止まらなくなる）" } : null
            }
            if (!sentence.includes("フラッシュタイミングで")) return null
            const bad = flashSummon.find((e) => e.flashEffect !== false)
            return bad ? { entryId: bad.id, detail: "見出しが無く「フラッシュタイミングで」とだけあるのに flashEffect:false でない（フラッシュ効果ではない）" } : null
        },
    },
    {
        name: "last-spirit-includes-brave",
        label: "場から破壊した/戻したものを「スピリット」と見る条件は、スピリット状態のブレイヴも入れる（cond.last の cardType は [\"spirit\", \"brave\"]）",
        pattern: /スピリット/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                for (const seq of collectNodes(e, (n) => n.type === "sequence" && Array.isArray(n.actions))) {
                    const actions = seq.actions as Record<string, unknown>[]
                    const bad = actions.some(
                        (a, i) => a.type === "if" && ["destroy", "return"].includes(String(actions[i - 1]?.type)) && collectNodes(a.cond, (n) => hasKeyVal(n.last, "cardType", "spirit")).length > 0,
                    )
                    if (bad) return { entryId: e.id, detail: '破壊した/戻した直後の cond.last が cardType:"spirit" だけで、スピリット状態のブレイヴで働かない' }
                }
            }
            return null
        },
    },
    {
        name: "burst-destroyed-spirit-card-pick",
        label: "「このバースト発動時に…破壊された…スピリットカード」の onlyEventCard に pick.cardType:\"spirit\" があるか（表がネクサス等の両面カード除外・Q1302）",
        pattern: /このバースト発動時に[^。]*破壊された[^。]*スピリットカード/,
        check: (_block, _sentence, entries) => {
            for (const e of entries) {
                for (const n of collectNodes(e, (x) => x.onlyEventCard === true)) {
                    const pick = n.pick as Record<string, unknown> | undefined
                    const ct = pick?.cardType
                    const hasSpirit = ct === "spirit" || (Array.isArray(ct) && ct.includes("spirit"))
                    if (!hasSpirit) {
                        return { entryId: e.id, detail: 'onlyEventCard:true なのに pick.cardType に "spirit" が無い（表がネクサス等の両面カードまで拾う）' }
                    }
                }
            }
            return null
        },
    },
]

// ---- 走査 ----
export function runCheck(cardFilter: string | null = null): Hit[] {
    const cards = loadAllCards() as unknown as Card[]
    const hits: Hit[] = []
    const seenKeys = new Set<string>()

    for (const card of cards) {
        if (cardFilter && card.cardId !== cardFilter) continue
        if (!card.effect || !Array.isArray(card.effects) || card.effects.length === 0) continue

        const sections = parseEffectSections(card.effect)
        for (const [i, section] of sections.entries()) {
            // 「フラッシュ：」の次の行が【アクセル：】【チェンジ：】の見出しだと、効果は中身の無い「フラッシュ：」の節に結びつく。本文は次の節にある
            const body = section.body === "" && sections[i + 1] !== undefined ? sections[i + 1]!.body : section.body
            const block: TextBlock = { header: section.heading || null, levels: section.levels, body }
            const entries = card.effects.filter((e) =>
                matchEffectSections(card as unknown as CardData, e as unknown as EffectDef).some((m) => m.index === section.index),
            )
            if (entries.length === 0) continue
            const cleaned = stripReminderParens(block.body)
            const sentences = cleaned.split(/[。\n]+/).map((s) => s.trim()).filter(Boolean)

            for (const rule of RULES) {
                const targets = rule.matchHeaderOrBody ? [...(block.header ? [block.header] : []), ...sentences] : rule.matchHeader ? (block.header ? [block.header] : []) : sentences
                for (const sentence of targets) {
                    if (!rule.pattern.test(sentence)) continue
                    const res = rule.check(block, sentence, entries, card)
                    if (!res) continue
                    const key = `${card.cardId}:${rule.name}:${res.entryId}`
                    if (seenKeys.has(key)) continue
                    seenKeys.add(key)
                    hits.push({
                        key,
                        cardId: card.cardId,
                        name: card.name,
                        rule: rule.name,
                        entryId: res.entryId,
                        sentence,
                        detail: res.detail,
                    })
                    break
                }
            }
        }
    }
    return hits
}

// ---- 基準ファイル読み書き・検証 ----
export const BASELINE_PATH = path.resolve(__dirname, "..", "data", "text-vs-data-baseline.json")

export function writeBaseline(hits: Hit[], baselinePath = BASELINE_PATH): number {
    const known: Baseline["known"] = {}
    for (const h of [...hits].sort((a, b) => a.key.localeCompare(b.key))) {
        known[h.key] = { name: h.name, rule: h.rule, entryId: h.entryId, detail: h.detail }
    }
    const out: Baseline = {
        version: 1,
        description: "効果文とデータの突き合わせ検査（scripts/check-text-vs-data.ts）の既知の検出一覧。増えたら落ちる。直したら --update-baseline で縮める。",
        known,
    }
    fs.writeFileSync(baselinePath, JSON.stringify(out, null, 2) + "\n", "utf-8")
    return Object.keys(known).length
}

export function diffBaseline(hits: Hit[], baselinePath = BASELINE_PATH): { added: Hit[]; resolved: string[]; knownCount: number } {
    const baseline: Baseline = JSON.parse(fs.readFileSync(baselinePath, "utf-8"))
    const detected = new Map(hits.map((h) => [h.key, h]))
    const added = hits.filter((h) => !(h.key in baseline.known))
    const resolved = Object.keys(baseline.known).filter((k) => !detected.has(k))
    return { added, resolved, knownCount: Object.keys(baseline.known).length }
}

// ---- CLI 実行 ----
if (require.main === module) {
    const args = process.argv.slice(2)
    const checkMode = args.includes("--check")
    const updateBaseline = args.includes("--update-baseline")
    const jsonOutput = args.includes("--json")
    const cardFilter = args.includes("--card") ? args[args.indexOf("--card") + 1] ?? null : null

    const hits = runCheck(cardFilter)

    if (updateBaseline) {
        const count = writeBaseline(hits)
        console.log(`基準ファイルを更新しました: ${count} 件`)
        process.exit(0)
    }

    if (checkMode) {
        if (!fs.existsSync(BASELINE_PATH)) {
            console.error("❌ data/text-vs-data-baseline.json がありません。--update-baseline で作成してください。")
            process.exit(1)
        }
        const baseline: Baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf-8"))
        const { added, resolved, knownCount } = diffBaseline(hits)

        if (added.length === 0 && resolved.length === 0) {
            console.log(`効果文とデータの突き合わせ検査：新しい食い違いはありません（既知 ${knownCount} 件）✅`)
            process.exit(0)
        }
        if (added.length > 0) {
            console.error("❌ 新しい食い違いが検出されました:")
            for (const h of added) {
                console.error(`   ${h.key} ${h.name}：${h.detail}（文: ${h.sentence.slice(0, 60)}）`)
            }
        }
        if (resolved.length > 0) {
            console.error("❌ 基準ファイルに残ったままの項目があります（修正済み）:")
            for (const k of resolved) {
                console.error(`   ${k} ${baseline.known[k]?.name ?? ""}`)
            }
            console.error("   npx tsx scripts/check-text-vs-data.ts --update-baseline を実行して基準ファイルを縮めてください。")
        }
        process.exit(1)
    }

    if (jsonOutput) {
        console.log(JSON.stringify(hits, null, 2))
        process.exit(0)
    }

    console.log(`効果文とデータの突き合わせレポート（合計 ${hits.length} 件）`)
    const byRule = new Map<string, Hit[]>()
    for (const r of RULES) byRule.set(r.name, [])
    for (const h of hits) byRule.get(h.rule)?.push(h)
    for (const r of RULES) {
        const list = byRule.get(r.name) ?? []
        console.log(`\n[${r.name}] ${r.label} : ${list.length} 件`)
        for (const h of list.slice(0, 8)) {
            console.log(`  - ${h.entryId} (${h.name}): ${h.detail} | 「${h.sentence.slice(0, 75)}」`)
        }
    }
}
