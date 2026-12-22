// 同時誘発の解決順の札に出す効果文。効果エントリ（effectId）に対応する印刷の節を選ぶ。
// 以前は本文中の語（fieldEvent は「とき」）の最初の出現で節を引いていたため、
// 前の節の本文に「〜したとき」があるカードでは別の節が出た（SD26-007 Lv4 の
// fieldEvent で Lv3･Lv4【Uトリガー】の節が出た。2026-12-19 ユーザー報告）。
// 節の見出し（『〜時』『自分のアタックステップ』等）と Lv 指定で対応付ける。
import type { CardData } from "../../server/src/type"
import { effectSections, isEffectBadgeOnlyLine, isEffectHeadingLine } from "./effectSections"
import { KEYWORD_REGISTRY } from "../keywords"

const TRIGGER_HEADINGS: Record<string, string> = {
    onAttack: "アタック時",
    onBlock: "ブロック時",
    onSummon: "召喚時",
    onDeploy: "配置時",
    onDestroy: "破壊時",
    onVanish: "消滅時",
    onBattleEnd: "バトル終了時",
    onBattleStart: "バトル時",
    onBattleResolve: "バトル解決時",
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

interface Section {
    heading: string
    lines: string[]
    levels: number[] | null
}

function sectionsOf(card: CardData): Section[] {
    // 「(Uトリガー：〜)」のような括弧の注釈は判断に要らないので出さない
    const lines = card.effect.split("\n").map((l) => l.trim()).filter((l) => l.length > 0 && !/^[（(].*[)）]$/.test(l))
    // 【封印時】だけの行は節の頭に付いている（effectSections。#1761）。
    // 見出しと Lv は、札だけの行の次にある見出し行から取る
    return effectSections(lines.join("\n")).map((section) => {
        // 見出しは札だけの行＋その次の見出し行まで（札の次が本文なら札だけが見出し）
        const headEnd = section.findIndex((l) => !isEffectBadgeOnlyLine(l))
        const headingLines = headEnd === -1 ? section : section.slice(0, isEffectHeadingLine(section[headEnd]!) ? headEnd + 1 : headEnd)
        const heading = (headingLines.length > 0 ? headingLines : [section[0]!]).join("\n")
        const lv = /((?:Lv\d･?)+)/.exec(heading)
        return {
            heading,
            lines: section,
            levels: lv ? [...lv[1]!.matchAll(/Lv(\d)/g)].map((m) => Number(m[1])) : null,
        }
    })
}

type Entry = CardData["effects"][number]

// エントリの印刷見出しとしてありうる語。まず見出し行の中だけを見る（本文の言及で引かない）
function headingWords(entry: Entry): string[] {
    if (entry.kind === "triggered") {
        const w = TRIGGER_HEADINGS[entry.trigger]
        return w !== undefined ? [w] : []
    }
    if (entry.kind === "fieldEvent" && entry.phase !== undefined) {
        const phase = PHASE_LABELS[entry.phase]
        if (phase === undefined) return []
        const turns = entry.turn === "own" ? ["自分の"] : entry.turn === "opponent" ? ["相手の"] : ["お互いの", "自分の", "相手の"]
        return turns.map((t) => `${t}${phase}`)
    }
    return []
}

// 見出しで引けないエントリの本文の手がかり（見出しの無い fieldEvent・reviveOnDestroy、
// 『アタック時』節の中で「バトル終了時」と書く onBattleEnd、付与文の引用など）
function bodyHints(entry: Entry): string[] {
    if (entry.kind === "reviveOnDestroy") return ["残る"]
    if (entry.kind === "fieldEvent") return ["とき"]
    if (entry.kind === "triggered") {
        const w = TRIGGER_HEADINGS[entry.trigger]
        return w !== undefined ? [w] : []
    }
    return []
}

export function triggerOrderEffectText(card: CardData, effectId?: string): string {
    if (effectId === undefined) return card.effect
    const entry = card.effects.find((e) => e.id === effectId)
    if (entry === undefined) return card.effect
    const sections = sectionsOf(card)
    const words = headingWords(entry)
    let candidates = words.length > 0 ? sections.filter((s) => words.some((w) => s.heading.includes(w))) : []
    // キーワードのラベルを持つエントリは、見出しにその【キーワード】がある節を優先する
    // （BS37-X01 は【封印】と【封印時】【砲撃】で見出しも Lv も同じで、誘発の種類だけでは分けられない。#1761）
    const keyword = "keyword" in entry ? entry.keyword : undefined
    if (keyword !== undefined) {
        const label = `【${KEYWORD_REGISTRY[keyword].label}`
        const byKeyword = candidates.filter((s) => s.heading.includes(label))
        if (byKeyword.length > 0) candidates = byKeyword
    }
    if (candidates.length === 0) {
        const hints = bodyHints(entry)
        if (hints.length > 0) candidates = sections.filter((s) => s.lines.some((l) => hints.some((h) => l.includes(h))))
    }
    if (candidates.length === 0) return card.effect
    const levels = "levels" in entry ? entry.levels : null
    if (levels !== null && levels !== undefined) {
        // Lv 指定がちょうど合う節を最優先（キーワード宣言と対のエントリは Lv が部分集合になるので、
        // 次点は指定 Lv を全部含む節のうち最も狭いもの）
        const exact = candidates.find((s) => s.levels !== null && s.levels.length === levels.length && levels.every((l) => s.levels!.includes(l)))
        if (exact) return exact.lines.join("\n")
        const covering = candidates
            .filter((s) => s.levels !== null && levels.every((l) => s.levels!.includes(l)))
            .sort((a, b) => a.levels!.length - b.levels!.length)
        if (covering.length > 0) return covering[0]!.lines.join("\n")
        const noLv = candidates.filter((s) => s.levels === null)
        if (noLv.length > 0) candidates = noLv
    }
    // 同じ見出しの効果が複数あるカードは、エントリの並び（＝印刷の順）で何番目かを見る
    const same = (e: Entry): boolean =>
        entry.kind === "triggered" ? e.kind === "triggered" && e.trigger === entry.trigger : e.kind === entry.kind
    const nth = card.effects.filter(same).findIndex((e) => e.id === effectId)
    const picked = candidates[Math.min(Math.max(0, nth), candidates.length - 1)]!
    return picked.lines.join("\n")
}
