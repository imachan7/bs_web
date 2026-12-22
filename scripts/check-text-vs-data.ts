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
    check: (block: TextBlock, matchedSentence: string, entries: CardEffect[], card: Card) => { entryId: string; detail: string } | null
}

// ---- 節の切り方（scripts/check-effect-gaps.ts の BLOCK_HEADER_RE / COMBINED_HEADER_RE を踏襲） ----
const BLOCK_HEADER_RE =
    /^(?:(?:フラッシュ|メイン)(?:：?$|\s*【[^】]*】$)|(?:【[^】]+】)?Lv\d(?:[･・/]Lv\d)*(?:：フラッシュ)?(?:\s*(?:【[^】]*】|『[^』]*』|[/･・]))*\s*$)/
const COMBINED_HEADER_RE = /^【(?:合体時|合体中|左合体時|右合体時|左合体中|右合体中)】/
const BURST_HEADER_RE = /^【S?バースト：[^】]+】$/

function parseLevels(headerText: string): number[] | null {
    if ((headerText.includes("フラッシュ") || headerText.includes("メイン")) && !headerText.includes("Lv")) return null
    const matches = headerText.match(/Lv\d/g)
    if (!matches) return null
    return [...new Set(matches.map((m) => parseInt(m.replace("Lv", ""), 10)))]
}

function segmentBlocks(text: string): TextBlock[] {
    const blocks: TextBlock[] = []
    let curHeader: string | null = null
    let curLevels: number[] | null = null
    let bodyLines: string[] = []
    const flush = () => {
        if (curHeader !== null || bodyLines.length > 0) {
            blocks.push({ header: curHeader, levels: curLevels, body: bodyLines.join("\n") })
        }
        bodyLines = []
    }
    for (const rawLine of text.split("\n")) {
        const line = rawLine.trim()
        if (!line) continue
        if (BLOCK_HEADER_RE.test(line) || COMBINED_HEADER_RE.test(line) || BURST_HEADER_RE.test(line)) {
            flush()
            curHeader = line
            curLevels = parseLevels(line)
        } else {
            bodyLines.push(line)
        }
    }
    flush()
    return blocks
}

// 括弧内の定型注釈（例: (この効果は手札から使用できる)）を落とす
function stripReminderParens(text: string): string {
    return text.replace(/[（(][^）)\n]*(?:手札から使用できる|この効果はターンに|シンボルがあるとき|トラッシュに置く|ライフが減ったとき|発動できる)[^）)\n]*[）)]/g, (m) =>
        m.includes("この効果はターンに1回しか使えない") ? m : ""
    )
}

// 節の見出しとレベルから対応する effects[] エントリを絞る
function entriesForBlock(effects: CardEffect[], block: TextBlock): CardEffect[] {
    let pool = effects
    const h = block.header ?? ""
    if (h.startsWith("【バースト") || h.startsWith("【Sバースト")) {
        const bursts = pool.filter((e) => e.kind === "burst")
        if (bursts.length > 0) return bursts
    } else if (h !== "") {
        // バースト見出しでない節には burst エントリを当てない
        const nonBursts = pool.filter((e) => e.kind !== "burst")
        if (nonBursts.length > 0) pool = nonBursts
    }
    if (COMBINED_HEADER_RE.test(h)) {
        const combined = pool.filter((e) => e.whileCombined === true)
        if (combined.length > 0) pool = combined
    }
    if (h.startsWith("メイン【アクセル") || h.startsWith("フラッシュ【アクセル") || h.startsWith("フラッシュ") || h.startsWith("メイン")) {
        const timing = h.startsWith("メイン") ? "main" : "flash"
        const matched = pool.filter((e) => (e.kind === "magic" || e.kind === "handActivated") && e.timing === timing)
        if (matched.length > 0) return matched
    }
    if (block.levels !== null) {
        // 見出しのレベルと完全一致するエントリがあれば優先し、別節の重複レベルを除外する
        const exactLv = pool.filter(
            (e) =>
                Array.isArray(e.levels) &&
                e.levels.length === block.levels!.length &&
                block.levels!.every((lv) => e.levels!.includes(lv))
        )
        if (exactLv.length > 0) {
            pool = exactLv
        } else {
            const byLv = pool.filter((e) => !Array.isArray(e.levels) || e.levels.some((lv) => block.levels!.includes(lv)))
            if (byLv.length > 0) pool = byLv
        }
    }
    if (/『自分(?:の|のターン)/.test(h)) {
        const own = pool.filter((e) => e.turn === "own")
        if (own.length > 0) pool = own
    } else if (/『相手(?:の|のターン)/.test(h)) {
        const opp = pool.filter((e) => e.turn === "opponent")
        if (opp.length > 0) pool = opp
    }
    if (h.includes("召喚時』")) {
        const t = pool.filter((e) => e.kind === "triggered" && e.trigger === "onSummon")
        if (t.length > 0) return t
    }
    if (h.includes("破壊時』")) {
        const t = pool.filter((e) => e.kind === "triggered" && e.trigger === "onDestroy")
        if (t.length > 0) return t
    }
    if (h.includes("アタック時』") && !h.includes("ブロック時")) {
        const t = pool.filter((e) => e.kind === "triggered" && (e.trigger === "onAttack" || e.heading === "attack"))
        if (t.length > 0) return t
    }
    if (h.includes("ブロック時』") && !h.includes("アタック")) {
        const t = pool.filter((e) => e.kind === "triggered" && (e.trigger === "onBlock" || e.heading === "block"))
        if (t.length > 0) return t
    }
    return pool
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
const FREE_SUMMON_RE = /コストを支払わず(?:に)?|ノーコスト/
// 効果による召喚ではなく、通常召喚の手順・キーワード説明に過ぎない文言
const NON_EFFECT_SUMMON_RE = /【神速】|手札からフラッシュ|召喚条件|召喚コストの支払い/
// 文末の可能動詞（〜ける／〜せる／〜れる／〜られる）。使役（〜させる）・受け身（〜される／置かれる等）・非可能（続ける／くれる）は除く
const POTENTIAL_VERB_RE = /(?:ける|せる|れる|られる)[」”\)）]*$/
const NON_POTENTIAL_VERB_RE = /(?:させる|される|置かれる|続ける|くれる|受けられる|与えられる)[」”\)）]*$/
// 効果自体が任意確認を持つ kind（optional 欄を書かない仕様）
const INHERENTLY_OPTIONAL_KINDS = new Set(["activated", "seimeiReplace", "lifeDamageReplace", "handSwapWithField"])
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
                n.type === "pay" ||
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
                const summons = collectNodes(e, (n) =>
                    (n.type === "moveCards" && (n.dest === "summon" || n.dest === "summonOrPlace")) ||
                    (n.type === "summon" && n.from === "hand")
                )
                for (const s of summons) {
                    if (s.type === "moveCards" && s.pay !== "cost" && s.asPaidOriginalCost !== true) {
                        return { entryId: e.id, detail: `moveCards(${String(s.dest)}) に pay:"cost" が無い` }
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
                const summons = collectNodes(e, (n) =>
                    (n.type === "moveCards" && (n.dest === "summon" || n.dest === "summonOrPlace") && n.pay === "cost") ||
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
                    if (draws.length > 0 && draws.every((d) => d.optional !== true) && !hasKeyVal(e, "type", "pay")) {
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
            const isExhaust = /(?:スピリット\/アルティメット|アルティメット\/スピリット|スピリットかアルティメット)[^。、]*疲労(?!した|状態)/.test(sentence)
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
                        filterHasUltimate(a.filter) || (Array.isArray(a.eachFilter) && a.eachFilter.some((f) => filterHasUltimate(f)))
                    if (acts.length > 0 && acts.every((a) => !supportsUlt(a))) {
                        return { entryId: e.id, detail: `${actType} の filter.kinds に "ultimate" が無い` }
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
                if (action && action.type === "pay" && action.costOnly !== true) {
                    return { entryId: e.id, detail: `「そうしたとき」なのに action.type が "pay"（コスト扱い）になっている` }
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
                if (e.kind !== "magic" && e.oncePerTurn === true && e.onceScope !== "name") {
                    return { entryId: e.id, detail: `oncePerTurn:true に onceScope:"name" が無い` }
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

        const blocks = segmentBlocks(card.effect)
        for (const block of blocks) {
            const entries = entriesForBlock(card.effects, block)
            if (entries.length === 0) continue
            const cleaned = stripReminderParens(block.body)
            const sentences = cleaned.split(/[。\n]+/).map((s) => s.trim()).filter(Boolean)

            for (const rule of RULES) {
                for (const sentence of sentences) {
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
