// 効果エントリ（EffectDef）と効果文の節（effectSections）の対応付け。
// 本文中の手がかり語（「とき」「残る」など）や並び順（nth）での推測は行わず、
// 見出しの Lv・見出しのタイミング・【キーワード】・【合体時】・【バースト】の一致だけで絞る（#1630）。
// 1つに決まらないときは推測で1節を選ばず、候補の節をすべて返す。
import type { CardData, EffectDef } from "../../server/src/type"
import { KEYWORD_REGISTRY } from "../keywords"
import { EFFECT_SECTION_TABLE } from "./effectSectionTable"
import { effectSections, isEffectBadgeOnlyLine, isEffectHeadingLine } from "./effectSections"

export interface EffectSection {
    index: number
    heading: string
    headingLines: string[]
    lines: string[]
    body: string
    levels: number[] | null
    combined: boolean
    burst: boolean
    hasKeywordBadge: boolean
}

const TRIGGER_HEADINGS: Record<string, string[]> = {
    onAttack: ["アタック時", "アタック/ブロック時"],
    onBlock: ["ブロック時", "アタック/ブロック時"],
    onSummon: ["召喚時"],
    onFlip: ["転醒時", "転醒/"],
    onDeploy: ["配置時"],
    onKourin: ["煌臨時", "煌臨/アタック時", "煌臨/破壊時"],
    onDestroy: ["破壊時", "破壊/消滅時"],
    onVanish: ["消滅時", "破壊/消滅時"],
    onBattleEnd: ["バトル終了時", "バトル時"],
    onBattleStart: ["バトル時"],
    onBattleResolve: ["バトル解決時", "バトル時"],
    onBattleWin: ["バトル時"],
    onBattleLose: ["バトル時"],
    onBattleDestroy: ["バトル時"],
    onBlocked: ["バトル時"],
    onUnblocked: ["バトル時"],
    onLifeDealt: ["バトル時"],
}

// 「『このスピリットの召喚/破壊時』」のように2つ並ぶ見出し。単独の見出しの節が無いときだけ見る
const JOINT_TRIGGER_HEADINGS: Record<string, RegExp> = {
    onSummon: /召喚\/[^』]*時』/,
    onVanish: /消滅\/[^』]*時』/,
}

const HEADING_TAG_WORDS: Record<string, string[]> = {
    attack: ["アタック時", "アタック/ブロック時"],
    block: ["ブロック時", "アタック/ブロック時"],
    attackOrBlock: ["アタック/ブロック時", "アタック時", "ブロック時"],
}

const PHASE_LABELS: Record<string, string> = {
    start: "スタートステップ",
    core: "コアステップ",
    draw: "ドローステップ",
    refresh: "リフレッシュステップ",
    main: "メインステップ",
    attack: "アタックステップ",
    end: "エンドステップ",
}

const REMINDER_LINE_RE = /^[（(].*[)）]$/
const COMBINED_HEAD_RE = /【(?:合体時|合体中|左合体時|右合体時|左合体中|右合体中)】/
const BURST_HEAD_RE = /【S?バースト/
const KOURIN_HEAD_RE = /^(?:フラッシュ|メイン)?《(?:檀黎斗神|神|超)?煌臨：/m
const FROM_ZONE_RE = /^(?:自分の)?(?:手札|手元|トラッシュ)[^。]*にあるこの/

// その種類の効果なら必ず書いてある言い回し（先のものから順に見る）。見出しだけでは決まらないときに節を絞る
function kindPhrase(entry: EffectDef): RegExp[] | undefined {
    switch (entry.kind) {
        case "freeSummonFromHand":
        case "trashReturnAtStep":
        case "freeMagicFromHandOnEvent":
        case "beforeOwnLifeDamagedFromHand":
        case "handDiscardSelfToTegamoto":
        case "onHandDiscardedOrToTegamoto":
        case "trashReturnOnNameSummoned":
        case "flashSummonFromHand":
            return [FROM_ZONE_RE]
        case "openedBy":
            return [/オープンされたこの/]
        case "tegamotoLifeDamageGuard":
            return [/ライフが減るとき/]
        case "replaceSelfHandGainWithLife":
            return [/手札が増えるとき/]
        case "magicBeforeOpponentMill":
            return [/発揮前に使用できる/]
        case "handActivated":
            return ["keyword" in entry && entry.keyword === "change" ? /【チェンジ：/ : "pay" in entry.cost ? /【アクセル：/ : FROM_ZONE_RE]
        case "accelUseWhenRevealed":
            return [/オープンされた/]
        case "onMilledFromDeck":
        case "freeSummonFromHandOnDiscarded":
            return [/破棄されるこの|(?:破棄|除外)された(?:とき|この)|(?:破棄|除外)されるとき|トラッシュに置かれ(?:た|る)/]
        case "reviveOnDestroy":
            // 「手元に置ける」と書くものと「手元に戻せる」と書くものがある（CB13-021）
            if ("toTegamoto" in entry.revived) return [/手元に(?:置|戻)/, /(?:手札|手元|デッキ)[^。]*戻/]
            if ("toHand" in entry.revived || "handOrDeckTop" in entry.revived) {
                return [/(?:手札|手元|デッキ)[^。]*戻/]
            }
            return [/フィールドに(?:残|戻)/, /(?:手札|手元|デッキ)[^。]*戻/] // 残す効果が先。無ければ、行き先を変える効果
        case "spiritTriggerNegate":
            return [/無効にする/]
        default:
            return undefined
    }
}
const REBIRTH_HEAD_RE = /《(?:六天|零)?転醒：/
const NON_KW_BADGE_RE = /^【(?:合体時|合体中|左合体時|右合体時|左合体中|右合体中|封印時|S?バースト[^】]*|召喚条件[^】]*|ミラージュ[^】]*)】$/

function escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

// 【封印】が【封印時】に誤爆しないよう、直後が】・：・: のどれかであることを確かめる
function hasKeywordBadgeLabel(heading: string, label: string): boolean {
    return new RegExp(`【${escapeRegex(label)}(?:】|：|:)`).test(heading)
}

export function parseEffectSections(effect: string, opts?: { stripReminders?: boolean }): EffectSection[] {
    const stripReminders = opts?.stripReminders ?? false
    const rawLines = effect
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && (!stripReminders || !REMINDER_LINE_RE.test(l)))
    if (rawLines.length === 0) return []
    return effectSections(rawLines.join("\n")).map((section, index) => {
        // 見出しは札だけの行＋その次の見出し行まで（札の次が本文なら札だけが見出し）
        const headEnd = section.findIndex((l) => !isEffectBadgeOnlyLine(l))
        const headingLines =
            headEnd === -1
                ? section
                : section.slice(0, isEffectHeadingLine(section[headEnd]!) ? headEnd + 1 : headEnd)
        const heading = headingLines.join("\n")
        const noQuote = heading.replace(/『[^』]*』/g, "")
        const lvs = [...new Set([...noQuote.matchAll(/Lv(\d)/g)].map((m) => Number(m[1])))]
        const badges = [...heading.matchAll(/【[^】]+】/g)].map((m) => m[0])
        const lastHead = headingLines[headingLines.length - 1]
        const quoteEnd = lastHead !== undefined ? lastHead.lastIndexOf("』") : -1
        const inlineRest = quoteEnd !== -1 ? lastHead!.slice(quoteEnd + 1).trim() : ""
        const bodyLines = [
            ...(inlineRest !== "" ? [inlineRest] : []),
            ...section.slice(headingLines.length),
        ]
        return {
            index,
            heading,
            headingLines,
            lines: section,
            body: bodyLines.join("\n"),
            levels: lvs.length > 0 ? lvs : null,
            combined: COMBINED_HEAD_RE.test(heading),
            burst: BURST_HEAD_RE.test(heading),
            hasKeywordBadge: badges.some((b) => !NON_KW_BADGE_RE.test(b)),
        }
    })
}

// 【連鎖】【六天連鎖】は「上に書かれている効果に続けて発揮する効果」（Q24294）なので、上の節とつなげて1つの効果として扱う
const RENSA_HEAD_RE = /^【(?:六天)?連鎖[：】]/
function joinRensa(sections: EffectSection[]): EffectSection[] {
    const out: EffectSection[] = []
    for (const s of sections) {
        const prev = out[out.length - 1]
        if (prev === undefined || !RENSA_HEAD_RE.test(s.heading)) {
            out.push(s)
            continue
        }
        out[out.length - 1] = {
            ...prev,
            heading: `${prev.heading}\n${s.heading}`,
            headingLines: [...prev.headingLines, ...s.headingLines],
            lines: [...prev.lines, ...s.lines],
            body: [prev.body, ...s.lines].filter((l) => l !== "").join("\n"),
        }
    }
    return out
}

function phaseHeadingWords(phase: string, turn?: string): string[] {
    const label = PHASE_LABELS[phase]
    if (label === undefined) return []
    const turns =
        turn === "own"
            ? ["自分の"]
            : turn === "opponent"
              ? ["相手の"]
              : turn === "both"
                ? ["お互いの"]
                : ["お互いの", "自分の", "相手の"]
    return turns.map((t) => `${t}${label}`)
}

function headingTimingWords(entry: EffectDef): string[] {
    if (entry.kind === "triggered") {
        if ("heading" in entry && entry.heading !== undefined) {
            return HEADING_TAG_WORDS[entry.heading] ?? []
        }
        return TRIGGER_HEADINGS[entry.trigger] ?? []
    }
    if (entry.kind === "fieldEvent") {
        if (entry.phase !== undefined) return phaseHeadingWords(entry.phase, entry.turn)
        if (entry.event === "ownBurstActivated") return ["バースト発動後"]
        if (entry.turn === "own") return ["自分のターン", "自分の"]
        if (entry.turn === "opponent") return ["相手のターン", "相手の"]
        if (entry.turn === "both") return ["お互いのターン", "お互いの"]
        return []
    }
    if (entry.kind === "step") {
        return phaseHeadingWords(entry.step, entry.turn)
    }
    if (entry.kind === "activated" || entry.kind === "magic" || entry.kind === "handActivated") {
        if ("timing" in entry) {
            if (entry.timing === "main") return ["メイン"]
            if (entry.timing === "flash") return ["フラッシュ"]
            if (entry.timing === "zeroCounter") return ["【ゼロカウンター】"]
            if (entry.timing === "paidZeroCounter") return ["1コストも支払わずに"]
        }
        return []
    }
    if (entry.kind === "flashSummonFromHand" || entry.kind === "battleSwapSummon" || entry.kind === "flashSummonFromTrash") {
        return ["フラッシュ"]
    }
    if (entry.kind === "kongenKaiki") return ["【根幻回帰】"]
    if (entry.kind === "triggerCounterSummon") {
        return ["【トリガーカウンター】"]
    }
    if (entry.kind === "battleWon") {
        const turn = "turn" in entry ? (entry.turn as string | undefined) : undefined
        return [...phaseHeadingWords("attack", turn), "バトル時", "アタック時", "ブロック時"]
    }
    if ("phase" in entry && typeof entry.phase === "string") {
        const turn = "turn" in entry ? (entry.turn as string | undefined) : undefined
        return phaseHeadingWords(entry.phase, turn)
    }
    if ("turn" in entry && typeof entry.turn === "string") {
        if (entry.turn === "own") return ["自分のターン"]
        if (entry.turn === "opponent") return ["相手のターン"]
        if (entry.turn === "both") return ["お互いのターン"]
    }
    if ("phaseTurn" in entry && entry.phaseTurn !== undefined && "phase" in entry.phaseTurn && entry.phaseTurn.phase !== undefined) return phaseHeadingWords(entry.phaseTurn.phase, entry.phaseTurn.turn)
    if (entry.kind === "drawStepBonus") return ["ドローステップ"]
    return []
}

// 効果エントリに対応する候補の節を返す（1件＝一意特定、複数＝候補すべて）。
// 推測（本文の手がかり語・並び順 nth）は使わない。
export function matchEffectSections(
    card: CardData,
    entry: EffectDef,
    opts?: { stripReminders?: boolean },
): EffectSection[] {
    const sections = joinRensa(parseEffectSections(card.effect, opts))
    if (sections.length <= 1) return sections

    let candidates = sections
    const keyword = "keyword" in entry ? entry.keyword : undefined

    // 1. バースト見出し（バースト転召の keyword エントリも【バースト転召】節に属する）
    if (entry.kind === "burst" || keyword === "burstTensho") {
        const bursts = candidates.filter((s) => s.burst)
        if (bursts.length > 0) candidates = bursts
    } else {
        const nonBursts = candidates.filter((s) => !s.burst)
        if (nonBursts.length > 0) candidates = nonBursts
    }

    // 《煌臨》《神煌臨》の行は、その効果だけの節（「フラッシュ」だけを見ると、手札から使う効果がこの節を引いてしまう）
    const kourinSections = candidates.filter((s) => KOURIN_HEAD_RE.test(s.heading) === (entry.kind === "kourin"))
    if (kourinSections.length > 0) candidates = kourinSections
    // 《転醒》は effects の外にあるので、効果の候補にはならない（番号は rebirthEffectId）
    const notRebirth = candidates.filter((s) => !REBIRTH_HEAD_RE.test(s.heading))
    if (notRebirth.length > 0) candidates = notRebirth

    // 効果の種類ごとに決まった言い回しがあるもの（見出しの無い「手札にあるこのカードは、〜召喚できる」など）
    const phrase = kindPhrase(entry)
    if (phrase !== undefined) {
        for (const re of phrase) {
            const byPhrase = candidates.filter((s) => s.lines.some((l) => re.test(l)))
            if (byPhrase.length === 0) continue
            candidates = byPhrase
            break
        }
    }

    // 2. 合体時・合体中の見出し
    const whileCombined = "whileCombined" in entry ? entry.whileCombined : undefined
    if (whileCombined !== undefined) {
        const combined = candidates.filter((s) => s.combined)
        if (combined.length > 0) candidates = combined
        // 異魔神の左右どちらかの節（【左合体時】【右合体時】【左合体時/右合体時】など）
        if (whileCombined === "left" || whileCombined === "right") {
            const mark = whileCombined === "left" ? "左合体" : "右合体"
            const side = candidates.filter((s) => s.heading.includes(mark))
            if (side.length > 0) candidates = side
        }
    } else {
        const nonCombined = candidates.filter((s) => !s.combined)
        if (nonCombined.length > 0) candidates = nonCombined
    }

    // 3. 【キーワード】の一致
    if (keyword !== undefined) {
        const label = KEYWORD_REGISTRY[keyword].label
        const byKeyword = candidates.filter((s) => hasKeywordBadgeLabel(s.heading, label))
        if (byKeyword.length > 0) candidates = byKeyword
    }

    // 4. 見出しのタイミング（『〜時』『〜ステップ』・メイン／フラッシュ等）
    const words = headingTimingWords(entry)
    if (words.length > 0) {
        const byTiming = candidates.filter((s) => words.some((w) => s.heading.includes(w)))
        const joint = entry.kind === "triggered" ? JOINT_TRIGGER_HEADINGS[entry.trigger] : undefined
        const byJoint = byTiming.length === 0 && joint !== undefined ? candidates.filter((s) => joint.test(s.heading)) : []
        if (byTiming.length > 0) candidates = byTiming
        else if (byJoint.length > 0) candidates = byJoint
    }

    // 4b. 起動効果のステップ・手番の明示（phaseTurn）。同じ Lv・同じ「フラッシュ」見出しが
    // 2つあるカード（SD54-009 クシャトリヤ：『お互いのアタックステップ』と『自分のアタックステップ』）は、
    // ここで分けないとどちらの節か決まらず、選択肢の文言が同じになって区別できない
    if (entry.kind === "activated" && entry.phaseTurn !== undefined && candidates.length > 1) {
        const phaseWords = phaseHeadingWords(entry.phaseTurn.phase, entry.phaseTurn.turn)
        const byPhase = candidates.filter((s) => phaseWords.some((w) => s.heading.includes(w)))
        if (byPhase.length > 0) candidates = byPhase
    }

    // 5. 見出しの Lv（完全一致 → 指定 Lv をすべて含む最小範囲 → Lv 指定なし）
    const levels = "levels" in entry ? entry.levels : null
    if (Array.isArray(levels) && levels.length > 0) {
        const exact = candidates.filter(
            (s) => s.levels !== null && s.levels.length === levels.length && levels.every((l) => s.levels!.includes(l)),
        )
        if (exact.length > 0) {
            candidates = exact
        } else {
            const covering = candidates.filter((s) => s.levels !== null && levels.every((l) => s.levels!.includes(l)))
            if (covering.length > 0) {
                const minLen = Math.min(...covering.map((s) => s.levels!.length))
                candidates = covering.filter((s) => s.levels!.length === minLen)
            } else {
                const noLv = candidates.filter((s) => s.levels === null)
                if (noLv.length > 0) candidates = noLv
            }
        }
    }

    // 6. keyword を持たないエントリで複数残ったときは、キーワード札の無い節を優先
    if (keyword === undefined && candidates.length > 1) {
        const plain = candidates.filter((s) => !s.hasKeywordBadge)
        if (plain.length > 0) candidates = plain
    }

    return candidates
}

// 《転醒》は effects の外（CardData.rebirth）にあるので、効果の番号の代わりにこの形で指す。番号はカードの中だけで通じる
export const rebirthEffectId = (rebirthIndex: number): string => `rebirth:${rebirthIndex}`
const REBIRTH_ID_RE = /^rebirth:(\d+)$/
// 創界神ネクサスの《神託》（カードデータの oracle）も effects の外にある。1枚に1つなので番号は固定
export const ORACLE_EFFECT_ID = "oracle"

// 効果の番号（EffectDef.id・rebirthEffectId・ORACLE_EFFECT_ID）が、このカードのものか
export function hasEffectId(card: CardData, effectId: string | undefined): boolean {
    if (effectId === undefined) return false
    if (effectId === ORACLE_EFFECT_ID) return card.nexusKind === "grandwalker"
    const rebirth = effectId.match(REBIRTH_ID_RE)
    return rebirth ? card.face === "front" && card.rebirth[Number(rebirth[1])] !== undefined : card.effects.some((e) => e.id === effectId)
}

// 効果の番号から、対応する候補の節を引く。番号から節を引く表示は、すべてここを通す
export function sectionsOfEffectId(card: CardData, effectId: string | undefined, opts?: { stripReminders?: boolean }): EffectSection[] {
    if (effectId === undefined || !hasEffectId(card, effectId)) return []
    if (effectId === ORACLE_EFFECT_ID) {
        // 見出しではなく、先頭の節の中に《神託》の行がある。ルールの説明（「創界神ネクサス対象の効果しか受けない」など）を除き、そこから節の終わりまで
        for (const s of parseEffectSections(card.effect, opts)) {
            const from = s.lines.findIndex((l) => l.startsWith("《神託》"))
            if (from >= 0) return [{ ...s, lines: s.lines.slice(from), body: s.lines.slice(from).join("\n") }]
        }
        return []
    }
    const rebirth = effectId.match(REBIRTH_ID_RE)
    const fixed = EFFECT_SECTION_TABLE[effectId]
    if (fixed !== undefined) return parseEffectSections(card.effect, { stripReminders: true }).slice(fixed, fixed + 1)
    if (!rebirth) return matchEffectSections(card, card.effects.find((e) => e.id === effectId)!, opts)
    // 《転醒》の節は、効果文に出てくる順が rebirth の並びと同じ（validate:text が数を照らす）
    const hit = parseEffectSections(card.effect, opts).filter((s) => REBIRTH_HEAD_RE.test(s.heading))[Number(rebirth[1])]
    return hit ? [hit] : []
}

// 起動効果の選択肢に出す見出しと本文。節が1つに決まるときだけ返し、決まらないときは null
// （推測で1節を選ぶと、違う効果の文言で選ばせることになる）
export function effectSectionChoiceText(
    card: CardData,
    effectId: string,
): { heading: string; body: string } | null {
    const entry = card.effects.find((e) => e.id === effectId)
    if (entry === undefined) return null
    const matched = matchEffectSections(card, entry, { stripReminders: true })
    if (matched.length !== 1) return null
    const section = matched[0]!
    return { heading: section.headingLines.join(" "), body: section.body }
}
