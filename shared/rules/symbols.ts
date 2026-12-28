// シンボルの数と色（shared/rules.ts から分割。判定の規約は shared/rules.ts 冒頭）

import { allBraveHosts } from "./sagaBrave"
import { referencedNexuses } from "./grandwalker"
import type {
    CardData,
    CardInstance,
    CardPick,
    Color,
    FamilyFilter,
    Keyword,
    PlayerId,
    SymbolMark,
} from "../../server/src/type"
import type { Board, BoardPlayer } from "../board"
import { tegamotoFaceDownCountOf } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { matchesPick } from "./cardPick"
import { battlers, cardMatchesSummonPick, instColors } from "./level"
import { spiritHasFamily } from "./keywordState"

// ---- シンボル ----

// 手元にある「シンボルをフィールドにあるものとしても扱う」（kind:"tegamotoSymbolAsField"）カードのシンボル列（1シンボル＝満たせる色の集合）。
// BS37-060・061（Q6046・Q6047・Q6049・Q6050）・BS43-062（alsoColors、Q6991・Q6992）：
// 他のカード・自身の手元召喚の軽減やフィールドシンボル参照に含める
export function tegamotoFieldSymbolUnits(player: BoardPlayer, forSummon: boolean | "change" = false, summonedCard?: CardData, useKeyword?: Keyword): SymbolMark[][] {
    const units: SymbolMark[][] = []
    const summonEff =
        forSummon === true && summonedCard !== undefined
            ? summonedCard.effects.find((e): e is Extract<typeof e, { kind: "summonTegamotoSymbolAsField" }> => e.kind === "summonTegamotoSymbolAsField")
            : undefined
    const summonFamilies = summonEff === undefined ? undefined : Array.isArray(summonEff.family) ? summonEff.family : [summonEff.family]
    if (summonEff !== undefined) noteCoverage(summonEff, "summonTegamotoSymbolAsField")
    for (const cardId of player.tegamoto) {
        if (player.tegamotoSymbolBannedIdsContinuous?.includes(cardId)) continue
        const data = card(cardId)
        const effect = data.effects.find((e) => e.kind === "tegamotoSymbolAsField" && (e.from === undefined || e.from === "tegamoto"))
        if (effect !== undefined && effect.kind === "tegamotoSymbolAsField") {
            if (effect.summonedPick !== undefined && (!forSummon || summonedCard === undefined || !cardMatchesSummonPick(summonedCard, effect.summonedPick))) {
                continue
            }
            if (effect.forKeyword !== undefined && (forSummon !== true || useKeyword !== effect.forKeyword)) {
                continue
            }
            noteCoverage(effect, "tegamotoSymbolAsField")
            const also = effect.alsoColors ?? []
            for (const sym of data.symbol) {
                units.push(also.length > 0 ? [...new Set<SymbolMark>([sym, ...also])] : [sym])
            }
            continue
        }
        if (summonFamilies !== undefined && summonFamilies.some((f) => data.family.includes(f))) {
            for (const sym of data.symbol) {
                units.push([sym])
            }
        }
    }
    if (forSummon === true && useKeyword !== undefined) {
        for (const cardId of player.trashCards) {
            const data = card(cardId)
            const effect = data.effects.find((e) => e.kind === "tegamotoSymbolAsField" && e.from === "trash")
            if (effect === undefined || effect.kind !== "tegamotoSymbolAsField") continue
            if (effect.forKeyword !== undefined && effect.forKeyword !== useKeyword) continue
            if (effect.summonedPick !== undefined && (summonedCard === undefined || !cardMatchesSummonPick(summonedCard, effect.summonedPick))) {
                continue
            }
            noteCoverage(effect, "tegamotoSymbolAsField")
            const also = effect.alsoColors ?? []
            for (const sym of data.symbol) {
                units.push(also.length > 0 ? [...new Set<SymbolMark>([sym, ...also])] : [sym])
            }
        }
    }
    return units
}

export function tegamotoFieldSymbols(player: BoardPlayer): SymbolMark[] {
    return tegamotoFieldSymbolUnits(player).flat()
}

// 極と神は色ではないので、色を見る所（「◯のシンボルがある」・シンボルの色・色を写す）はこれで除く。
// シンボルの数（ライフを減らす数・instanceSymbolCount）は極・神も1つと数えるので通さない
export function onlyColors(marks: readonly SymbolMark[]): Color[] {
    return marks.filter((s): s is Color => s !== "ultimate" && s !== "god")
}

// 置き換え継続効果（colorOverrideContinuous）と色の追加（colorsAsContinuous・timedColors）の優先を1か所で決める。
// 簡略化（Q5678）：現在は置き換えがあれば常に置き換え側を優先する（後から連番比較へ差し替えやすいようここへ集約）
export function effectiveColorOverride(inst: CardInstance): Color[] | undefined {
    const ov = inst.colorOverrideContinuous
    return ov !== undefined && ov.length > 0 ? ov : undefined
}

// 軽減シンボルの色数（6色のみを数え、究極シンボル等は色として数えない：Q22719）
export function reductionColorCount(cardId: string): number {
    return new Set(onlyColors(card(cardId).reduction)).size
}

// 「◯色としても扱う」で与えられた色（期間つき・継続・合体中のブレイヴに与えられた色）。
// 持つ個体はシンボルをその色としても数える（2026-08-20 ユーザー確認。合体スピリットは1体として扱う。#507）
export function grantedColorsOf(inst: CardInstance): Color[] {
    const ov = effectiveColorOverride(inst)
    if (ov !== undefined) return ov.slice(1)
    return [...inst.timedColors, ...(inst.colorsAsContinuous ?? []), ...(inst.braveComposite?.grantedColors ?? [])]
}

// シンボルの色として数える付与色（grantedColorsOf に symbolColorsAsContinuous を合わせたもの）。
// スピリット自身の色を見る instColors / instHasColor は grantedColorsOf だけを読み、こちらは読まない（F3435-27・P19-20・Q18137）
export function grantedSymbolColorsOf(inst: CardInstance): Color[] {
    const ov = effectiveColorOverride(inst)
    if (ov !== undefined) return ov.slice(1)
    return [...inst.timedColors, ...(inst.colorsAsContinuous ?? []), ...(inst.symbolColorsAsContinuous ?? []), ...(inst.braveComposite?.grantedColors ?? [])]
}

// シンボルを固定する効果（「シンボルを◯つにする」＝symbolFix・期間つきの symbolSet・召喚の軽減の間だけの置き換え）を
// 受けた個体は固定値だけを持つ。追加・失う・ブレイヴのシンボルは効かない（公式のルール改定で「シンボル2つに固定する」へ
// 表記変更。固定の後に1つ加えても2つのまま。2026-09-25 ユーザー確認。BRAVE.md §12 の3 もこの一般則の1例）。
// 複数の固定が重なったときは期間つき＞継続の順で1つだけ見る（発揮順は見ていない）
// 指定色シンボル（BSC29-014）で指定する色：召喚中のカードの軽減シンボルに最も多く含まれる色
// （同数はカードの色の順、次に赤/紫/緑/白/黄/青の順）
function designatedSymbolColor(summonedCard: CardData): Color {
    const order: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]
    const reduction = onlyColors(summonedCard.reduction)
    let best: Color = onlyColors(summonedCard.colors)[0] ?? "red"
    let bestCount = -1
    for (const c of [...onlyColors(summonedCard.colors), ...order]) {
        const n = reduction.filter((r) => r === c).length
        if (n > bestCount) {
            best = c
            bestCount = n
        }
    }
    return best
}

function fixedSymbolsOf(inst: CardInstance, forSummon: boolean | "change", summonedCard?: CardData): (SymbolMark | { anyOf: Color[] })[] | undefined {
    // 召喚・【チェンジ】の軽減計算の間だけの刻印（symbolFix summonReductionOnly）。
    // pick がある刻印は対象のカードが pick に合うときだけ固定する（BS30-068-1）。
    // on（"summon" / "change"）に一致する場面だけで読む（FCB06-5・CB06-014）
    const stampMode: "summon" | "change" | null = forSummon === "change" ? "change" : forSummon === true ? "summon" : null
    const stamp = stampMode !== null && inst.symbolsForSummonReduction?.on.includes(stampMode) ? inst.symbolsForSummonReduction : undefined
    if (stamp !== undefined) {
        const applies = stamp.pick !== undefined
            ? summonedCard !== undefined && cardMatchesSummonPick(summonedCard, stamp.pick)
            : stampMode === "change" || summonedCard === undefined || summonedCard.type === "spirit"
        if (applies) {
            if (!("designatedCount" in stamp)) return stamp.symbols
            // 指定色（BSC29-014）：召喚中のカードの軽減に最も効く色を指定したものとして数える。
            // 軽減の間だけの置き換えなので、他の色を選ぶと軽減が減るだけで得は無い
            const designated = designatedSymbolColor(summonedCard!)
            return new Array<Color>(stamp.designatedCount).fill(designated)
        }
    }
    return inst.timedSymbolsOverride ?? inst.symbolsOverrideContinuous
}

// 個体が持つシンボルの列（1シンボル＝満たせる色の集合。{ anyOf } の継続追加シンボルも1単位として扱う）。
// timedSymbolLoss（指定色を1つ失う）は持っている色だけ減る（持たなければ無変化）。
// ダブルハートの timedExtraSymbols は色を持たない数だけの加算なので、呼び出し側で足す
function symbolUnitsOf(inst: CardInstance, forSummon: boolean | "change" = false, summonedCard?: CardData): { units: SymbolMark[][]; fixed: boolean } {
    const fixed = fixedSymbolsOf(inst, forSummon, summonedCard)
    const ov = effectiveColorOverride(inst)
    // 究極シンボルだけの固定（SJ16-13）。他の色は残し、後から究極シンボルを追加しても増えない（Q19942）
    const ultimateFix = forSummon === false ? inst.timedUltimateSymbolCount : undefined
    const applyUltimateFix = (units: SymbolMark[][]): SymbolMark[][] =>
        ultimateFix === undefined
            ? units
            : [...units.filter((u) => !(u.length === 1 && u[0] === "ultimate")), ...Array.from({ length: ultimateFix }, (): SymbolMark[] => ["ultimate"])]
    if (fixed) {
        const units: SymbolMark[][] =
            ov !== undefined
                ? fixed.map(() => [ov[0]!])
                : fixed.map((s): SymbolMark[] => (typeof s === "string" ? [s] : [...s.anyOf]))
        return { units: applyUltimateFix(units), fixed: true }
    }
    const summonAdded: SymbolMark[][] = forSummon === true && inst.symbolsAddedForSummonReduction !== undefined
        ? inst.symbolsAddedForSummonReduction
              .filter((s) =>
                  s.pick !== undefined
                      ? summonedCard !== undefined && cardMatchesSummonPick(summonedCard, s.pick)
                      : summonedCard === undefined || summonedCard.type === "spirit",
              )
              .map((s): SymbolMark[] => (typeof s.color === "string" ? [s.color] : [...s.color.anyOf]))
        : []
    // 合体しているブレイヴのシンボルが加わる（BRAVE.md §3）。混色でも合成するだけ（§12.2）
    const units: SymbolMark[][] = [
        ...card(inst.cardId).symbol.map((s): SymbolMark[] => [s]),
        ...(inst.braveComposite?.symbols ?? []).map((s): SymbolMark[] => [s]),
        ...(inst.symbolsAddedContinuous ?? []).map((s): SymbolMark[] => (typeof s === "string" ? [s] : [...s.anyOf])),
        ...summonAdded,
        ...(inst.timedSymbolsAdded ?? []).map((s): SymbolMark[] => (typeof s === "string" ? [s] : [...s.anyOf])),
    ]
    for (const c of inst.timedSymbolLoss ?? []) {
        const idx = units.findIndex((u) => u.includes(c))
        if (idx >= 0) units.splice(idx, 1)
    }
    if (inst.symbolsZeroContinuous) {
        return { units: applyUltimateFix([]), fixed: true }
    }
    if (ov !== undefined) {
        const base = ultimateFix === undefined ? units : units.filter((u) => !(u.length === 1 && u[0] === "ultimate"))
        return { units: applyUltimateFix(base.map(() => [ov[0]!])), fixed: false }
    }
    return { units: applyUltimateFix(units), fixed: false }
}

// 画面に出すシンボルの色の列（効果の増減・合体を含む今の値）。ダブルハートの追加は持っている色で埋める
export function instanceSymbolColors(inst: CardInstance): Color[] {
    const { units, fixed } = symbolUnitsOf(inst)
    const extra = fixed ? 0 : inst.timedExtraSymbols ?? 0
    const all = extra > 0 && units[0] !== undefined ? [...units, ...Array.from({ length: extra }, () => units[0]!)] : units
    return onlyColors(all.map((u) => u[0]!).filter((s): s is SymbolMark => s !== undefined))
}

// 個体が持つシンボルの内訳（究極込み・合体ブレイヴ分・追加分込み）。破壊した個体のシンボルすべてを
// 別の個体へ追加する効果（SJ15-09-1）が、破壊した時点の内訳を引数で運ぶために読む
export function instanceSymbolMarks(inst: CardInstance): SymbolMark[] {
    const { units, fixed } = symbolUnitsOf(inst)
    const extra = fixed ? 0 : inst.timedExtraSymbols ?? 0
    const all = extra > 0 && units[0] !== undefined ? [...units, ...Array.from({ length: extra }, () => units[0]!)] : units
    return all.map((u) => u[0]!).filter((s): s is SymbolMark => s !== undefined)
}

// 自分のフィールドにあるシンボルが指定色だけか（Q5481・Q5482：他色としても扱うシンボルや究極シンボルがあれば false。
// シンボルを持たないカード・無色化個体は妨げにならない。シンボルが1つも無ければ false）
export function ownFieldOnlySymbolColor(board: Board, pid: PlayerId, color: Color): boolean {
    const p = board.players[pid]
    let hasColor = false
    for (const inst of [...p.field.spirits, ...p.field.ultimates, ...referencedNexuses(p)]) {
        if (inst.colorless || inst.symbolsBorrowedAwayContinuous) continue
        const { units } = symbolUnitsOf(inst)
        if (units.length === 0) continue
        for (const u of units) {
            for (const sym of u) {
                if (sym !== color) return false
                hasColor = true
            }
        }
        for (const g of grantedSymbolColorsOf(inst)) {
            if (g !== color) return false
        }
    }
    for (const u of p.borrowedSymbolsContinuous ?? []) {
        for (const sym of u) {
            if (sym !== color) return false
            hasColor = true
        }
    }
    for (const sym of tegamotoFieldSymbols(p)) {
        if (sym !== color) return false
        hasColor = true
    }
    return hasColor
}

// 自分のフィールドにあるシンボルすべてが allowed（色・極・神）だけか（BS46-058-2：「黄/神シンボルしかなければ」）。
// シンボルを持たないカード・無色化個体は妨げにならない。シンボルが1つも無ければ false
export function ownFieldSymbolsOnly(board: Board, pid: PlayerId, allowed: readonly SymbolMark[]): boolean {
    const p = board.players[pid]
    let hasAny = false
    for (const inst of [...p.field.spirits, ...p.field.ultimates, ...referencedNexuses(p)]) {
        if (inst.colorless || inst.symbolsBorrowedAwayContinuous) continue
        const { units } = symbolUnitsOf(inst)
        if (units.length === 0) continue
        for (const u of units) {
            for (const sym of u) {
                if (!allowed.includes(sym)) return false
                hasAny = true
            }
        }
        for (const g of grantedSymbolColorsOf(inst)) {
            if (!allowed.includes(g)) return false
        }
    }
    for (const u of p.borrowedSymbolsContinuous ?? []) {
        for (const sym of u) {
            if (!allowed.includes(sym)) return false
            hasAny = true
        }
    }
    for (const sym of tegamotoFieldSymbols(p)) {
        if (!allowed.includes(sym)) return false
        hasAny = true
    }
    return hasAny
}

// 自分のトラッシュにあるカードに印刷されたシンボルが指定色だけか（Q6662：他色シンボル・究極シンボルが
// 1つでもあれば false。シンボルの無いカードは妨げにならない。指定色シンボルが1つも無ければ false）
export function ownTrashOnlySymbolColor(board: Board, pid: PlayerId, color: Color): boolean {
    let hasColor = false
    for (const cardId of board.players[pid].trashCards) {
        const symbols = card(cardId).symbol
        if (symbols.length === 0) continue
        for (const sym of symbols) {
            if (sym !== color) return false
            hasColor = true
        }
    }
    return hasColor
}

// 自分のトラッシュにあるカードに印刷された指定色シンボルの総数（Q6662）
export function countTrashColorSymbols(board: Board, pid: PlayerId, color: Color): number {
    let count = 0
    for (const cardId of board.players[pid].trashCards) {
        for (const sym of card(cardId).symbol) {
            if (sym === color) count++
        }
    }
    return count
}

// 【闇奥義・地獄】ほか（BS42-X03-3・Q6804〜Q6810）：指定した自分の領域（field / tegamoto / trash）の
// カードが指定色のみ（無色扱いは阻害せず枚数にも数えない・合体ブレイヴは個別に数え、煌臨元とセット中バーストは数えない）で
// 合計 atLeast 枚以上あるか
export function ownCardsOnlyColor(
    board: Board,
    pid: PlayerId,
    spec: { zones: ("field" | "tegamoto" | "trash")[]; color: Color; atLeast: number },
): boolean {
    const p = board.players[pid]
    let count = 0
    for (const zone of spec.zones) {
        if (zone === "field") {
            const fieldCards = [
                ...p.field.spirits,
                ...p.field.ultimates,
                ...referencedNexuses(p),
                ...p.field.combinedBraves,
                ...p.field.magics,
            ]
            for (const inst of fieldCards) {
                const colors = instColors(inst)
                if (colors.length === 0) continue
                if (colors.some((c) => c !== spec.color)) return false
                count++
            }
        } else if (zone === "tegamoto") {
            for (const cardId of p.tegamoto) {
                const colors = card(cardId).colors
                if (colors.length === 0) continue
                if (colors.some((c) => c !== spec.color)) return false
                count++
            }
        } else {
            for (const cardId of p.trashCards) {
                const colors = card(cardId).colors
                if (colors.length === 0) continue
                if (colors.some((c) => c !== spec.color)) return false
                count++
            }
        }
    }
    return count >= spec.atLeast
}

// 画面用：シンボル1つずつを「数えられる色の集合」で返す。「◯色としても扱う」を持つ個体のシンボルは
// 元の色と付与色のどれとしても数える（flexibleSymbolUnits と同じ規則。2026-08-20 ユーザー確認）
export function instanceSymbolUnits(inst: CardInstance): Color[][] {
    if (inst.colorless) return []
    const granted = grantedSymbolColorsOf(inst)
    const { units, fixed } = symbolUnitsOf(inst)
    const extra = fixed ? 0 : inst.timedExtraSymbols ?? 0
    const all = extra > 0 && units[0] !== undefined ? [...units, ...Array.from({ length: extra }, () => units[0]!)] : units
    // 究極シンボルは「◯色としても扱う」カードの上でも色を持たない。神シンボルは付与色を持つ（どちらも expandSymbolUnit と同じ）
    return all
        .filter((u) => !(u.length === 1 && u[0] === "ultimate"))
        .map((u) => [...new Set([...onlyColors(u), ...granted])])
        .filter((u) => u.length > 0)
}

// 合体スピリット全体のシンボルの色（BS21_PLAN §3 の N7）。instanceSymbolColors は braveComposite の
// 組み直しを待たない呼び出しでは合体中のブレイヴのぶんが漏れるので、braveRefs から辿って
// ブレイヴのシンボルが載っていなければホストとブレイヴの両方の色を返す。合体していなければ
// instanceSymbolUnits を展開した色列と同じ
export function combinedSpiritSymbolColors(board: Board, ownerPid: PlayerId, inst: CardInstance): Color[] {
    const colors = instanceSymbolUnits(inst).flat()
    if (inst.braveCombined === true) {
        const host = allBraveHosts(board.players[ownerPid]).find((s) => (s.braveRefs ?? []).some((r) => r.instanceId === inst.instanceId))
        if (host !== undefined) return combinedSpiritSymbolColors(board, ownerPid, host)
        return colors
    }
    const braves = (inst.braveRefs ?? []).flatMap((r) =>
        board.players[ownerPid].field.combinedBraves.filter((b) => b.instanceId === r.instanceId),
    )
    if (braves.length === 0 || effectiveColorOverride(inst) !== undefined) return colors
    const braveSymbols = onlyColors(braves.filter((b) => !b.symbolsZeroContinuous).flatMap((b) => card(b.cardId).symbol))
    return braveSymbols.every((c) => colors.includes(c)) ? colors : [...colors, ...braveSymbols]
}

// インスタンスのシンボル数。ライフダメージ計算・シンボル数の条件・比較が共用する
export function instanceSymbolCount(inst: CardInstance): number {
    const { units, fixed } = symbolUnitsOf(inst)
    return units.length + (fixed ? 0 : inst.timedExtraSymbols ?? 0)
}

// 1つのシンボル単位に granted / ultimateAs / alsoUltimate / alsoGod を合成した「満たせる色の集合」（重複除去済み）
function expandSymbolUnit(u: SymbolMark[], granted: Color[], ultimateAs: Color[], alsoUltimate = false, alsoGod = false): SymbolMark[] {
    if (u.length === 1 && u[0] === "ultimate") return ultimateAs.length > 0 ? [...new Set<SymbolMark>(["ultimate", ...ultimateAs])] : ["ultimate"]
    const extra: SymbolMark[] = [...granted, ...(alsoUltimate ? ["ultimate" as const] : []), ...(alsoGod ? ["god" as const] : [])]
    return extra.length > 0 ? [...new Set<SymbolMark>([...u, ...extra])] : [...new Set<SymbolMark>(u)]
}

// 軽減計算用：プレイヤーのフィールドにある指定色シンボルの数を数える。
// timedExtraSymbols（ダブルハート）は「持っているシンボルと同じ色を1つ追加」の簡略化として、
// そのインスタンスが元々colors該当のシンボルを持つ場合にのみ加算する
// forSummon: 召喚の軽減計算から呼ばれたか。true のときだけ
// symbolsForSummonReduction（BS11-039 天使ティアエル＝召喚の軽減の間だけ黄3つ）を使う。
// summonedCard は召喚中のカード（pick つきの刻印の照合用。BS30-068-1）
// excludeInstanceIds は symbolWhenSummoning の mode:"replace"／"alsoColors" で別途数える個体（BS42-038・081）
export function countSymbols(player: BoardPlayer, colors: SymbolMark[], forSummon: boolean | "change" = false, skipGranted = false, summonedCard?: CardData, excludeInstanceIds?: ReadonlySet<string>, useKeyword?: Keyword): number {
    let count = 0
    const all = [...player.field.spirits, ...player.field.ultimates, ...referencedNexuses(player)]
    for (const inst of all) {
        if (excludeInstanceIds?.has(inst.instanceId)) continue
        // 待機状態（破壊・消滅・戻す）のシンボルも軽減に使える（待機状態の統一。PENDING_STATE.md §1）
        // colorless（器S）：色とシンボルを無いものとして扱う個体は軽減の数からまるごと飛ばす
        // （BS13-011/015/052。docs/design/BS13_PLAN.md §1 #10）
        if (inst.colorless || inst.symbolsBorrowedAwayContinuous) continue
        const { units, fixed } = symbolUnitsOf(inst, forSummon, summonedCard)
        // 「このスピリットは◯色のスピリットとしても扱う」（colorAs / timedColors）を持つ個体は、
        // **そのシンボルを付与色のシンボルとしても数える**（2026-08-20 ユーザー確認）。
        // 元の色を失うわけではないので、緑1シンボルの個体が白としても扱われるなら
        // 「緑シンボル1つ」としても「白シンボル1つ」としても数える（置き換えではない）
        const grantedColors = grantedSymbolColorsOf(inst)
        const ultimateAs = effectiveColorOverride(inst) !== undefined ? [] : (inst.ultimateSymbolAsContinuous ?? [])
        const alsoUltimate = effectiveColorOverride(inst) === undefined && inst.alsoUltimateSymbolContinuous === true
        const alsoGod = effectiveColorOverride(inst) === undefined && inst.alsoGodSymbolContinuous === true
        let matched = false
        for (const u of units) {
            const eff = expandSymbolUnit(u, grantedColors, ultimateAs, alsoUltimate, alsoGod)
            if (skipGranted && eff.length > 1) continue
            if (eff.some((sym) => colors.includes(sym))) {
                count++
                matched = true
            }
        }
        if (matched && !fixed && inst.timedExtraSymbols) {
            const firstEff = units[0] !== undefined ? expandSymbolUnit(units[0], grantedColors, ultimateAs, alsoUltimate, alsoGod) : []
            if (!(skipGranted && firstEff.length > 1)) count += inst.timedExtraSymbols
        }
    }
    for (const unit of player.borrowedSymbolsContinuous ?? []) {
        if (skipGranted && unit.length > 1) continue
        if (unit.some((sym) => colors.includes(sym))) count++
    }
    for (const unit of tegamotoFieldSymbolUnits(player, forSummon, summonedCard, useKeyword)) {
        if (skipGranted && unit.length > 1) continue
        if (unit.some((sym) => colors.includes(sym))) count++
    }
    return count
}

// 1個体が持つシンボルを1つずつ「満たせる色の集合」にして返す（symbolWhenSummoning の alsoColors 用。BS42-081）
export function symbolUnitsForInstance(inst: CardInstance, forSummon: boolean | "change" = false, summonedCard?: CardData): SymbolMark[][] {
    if (inst.colorless) return []
    const granted = grantedSymbolColorsOf(inst)
    const ultimateAs = effectiveColorOverride(inst) !== undefined ? [] : (inst.ultimateSymbolAsContinuous ?? [])
    const alsoUltimate = effectiveColorOverride(inst) === undefined && inst.alsoUltimateSymbolContinuous === true
    const alsoGod = effectiveColorOverride(inst) === undefined && inst.alsoGodSymbolContinuous === true
    const { units: rawUnits, fixed } = symbolUnitsOf(inst, forSummon, summonedCard)
    const extra = fixed ? 0 : inst.timedExtraSymbols ?? 0
    const units: SymbolMark[][] = rawUnits.map((u) => expandSymbolUnit(u, granted, ultimateAs, alsoUltimate, alsoGod))
    if (units.length > 0) for (let i = 0; i < extra; i++) units.push(units[0]!)
    return units
}

// シンボル1単位（満たせる色の集合）を記録用の単一値または { anyOf } に畳む（究極・神は印を維持する。付与色は写さない）
export function symbolUnitToEntry(unit: readonly SymbolMark[]): SymbolMark | { anyOf: Color[] } {
    if (unit.includes("ultimate")) return "ultimate"
    if (unit.includes("god")) return "god"
    const colors = onlyColors(unit)
    return colors.length === 1 ? colors[0]! : { anyOf: colors }
}

// 軽減計算用：2色以上として扱うシンボル（colorAs・ultimateSymbolAs・{ anyOf }）を、1つずつ「満たせる色の集合」にして返す。
// 1つのシンボルで軽減シンボル複数は満たせないので、countSymbols(skipGranted) と対にして、どの色に当てるかは呼び出し側が最適に割り当てる
export function flexibleSymbolUnits(player: BoardPlayer, forSummon: boolean | "change" = false, summonedCard?: CardData, excludeInstanceIds?: ReadonlySet<string>, useKeyword?: Keyword): SymbolMark[][] {
    const units: SymbolMark[][] = []
    for (const inst of [...player.field.spirits, ...player.field.ultimates, ...referencedNexuses(player)]) {
        if (excludeInstanceIds?.has(inst.instanceId)) continue
        if (inst.colorless || inst.symbolsBorrowedAwayContinuous) continue
        for (const unit of symbolUnitsForInstance(inst, forSummon, summonedCard)) {
            if (unit.length > 1) units.push(unit)
        }
    }
    for (const unit of player.borrowedSymbolsContinuous ?? []) {
        if (unit.length > 1) units.push(unit)
    }
    for (const unit of tegamotoFieldSymbolUnits(player, forSummon, summonedCard, useKeyword)) {
        if (unit.length > 1) units.push(unit)
    }
    return units
}

// 自分のフィールドにあるシンボルから作れる異なる色の最大数（Q26613・Q16780・Q16781・Q16787・Q16788・Q16789・Q5752・Q5644）。
// 2色以上として扱うシンボル1つはどれか1色だけ数える（1シンボル1色の二部グラフ最大マッチング）。
// 純粋な究極シンボルは数えないが、色としても扱う究極シンボル（ultimateSymbolAsContinuous）はその色として数える
// 自分のフィールドのカードと、フィールドのものとして扱う手元のシンボル（tegamotoSymbolAsField）
export function ownSymbolColorUnits(player: BoardPlayer): Color[][] {
    const units = symbolColorUnitsOf([...player.field.spirits, ...player.field.ultimates, ...referencedNexuses(player)])
    for (const unit of player.borrowedSymbolsContinuous ?? []) {
        const c = onlyColors(unit)
        if (c.length > 0) units.push(c)
    }
    for (const unit of tegamotoFieldSymbolUnits(player)) {
        const c = onlyColors(unit)
        if (c.length > 0) units.push(c)
    }
    return units
}

// 渡したカードのシンボルだけ（手元は含めない）
function symbolColorUnitsOf(insts: readonly CardInstance[]): Color[][] {
    const units: Color[][] = []
    for (const inst of insts) {
        if (inst.colorless || inst.symbolsBorrowedAwayContinuous) continue
        const { units: rawUnits, fixed } = symbolUnitsOf(inst)
        if (rawUnits.length === 0) continue
        const granted = grantedSymbolColorsOf(inst)
        const ultimateAs = inst.ultimateSymbolAsContinuous ?? []
        const colorsOf = (u: SymbolMark[]): Color[] =>
            u.length === 1 && u[0] === "ultimate" ? [...new Set(ultimateAs)] : [...new Set([...onlyColors(u), ...granted])]
        for (const u of rawUnits) {
            const c = colorsOf(u)
            if (c.length > 0) units.push(c)
        }
        const extra = fixed ? 0 : inst.timedExtraSymbols ?? 0
        if (extra > 0) {
            const first = colorsOf(rawUnits[0]!)
            if (first.length > 0) for (let i = 0; i < extra; i++) units.push(first)
        }
    }
    return units
}

function maxColorCountFromUnits(units: Color[][]): number {
    const matchedBy = new Map<Color, number>()
    const tryAssign = (unitIdx: number, visited: Set<Color>): boolean => {
        for (const color of units[unitIdx]!) {
            if (visited.has(color)) continue
            visited.add(color)
            const prev = matchedBy.get(color)
            if (prev === undefined || tryAssign(prev, visited)) {
                matchedBy.set(color, unitIdx)
                return true
            }
        }
        return false
    }
    let matched = 0
    for (let i = 0; i < units.length; i++) {
        if (tryAssign(i, new Set())) {
            matched++
            if (matched === 6) return 6
        }
    }
    return matched
}

export function ownSymbolColorCount(player: BoardPlayer): number {
    return maxColorCountFromUnits(ownSymbolColorUnits(player))
}

// 系統で絞った自分のスピリットのシンボルの色数（BS34-009-2）。合体ブレイヴのシンボルはホストの一部として数え、アルティメット・ネクサスは含めない
export function ownSpiritSymbolColorCount(board: Board, ownerPid: PlayerId, family: FamilyFilter): number {
    const families = Array.isArray(family) ? family : [family]
    const spirits = board.players[ownerPid].field.spirits.filter((s) =>
        families.some((f) => spiritHasFamily(board, ownerPid, s, f)),
    )
    return maxColorCountFromUnits(symbolColorUnitsOf(spirits))
}

// 軽減計算用：トラッシュにあるカードのシンボル数（BS10-092／BS10-X05／BS45-063）。
// フィールドと違い個体（CardInstance）ではなくカードIDの列なので、カード静的な symbol だけで数える。
// cardTypes 指定時はその種別のカードだけ数える
export function countTrashSymbols(player: BoardPlayer, colors: SymbolMark[], cardTypes?: readonly CardData["type"][]): number {
    let count = 0
    for (const cardId of player.trashCards) {
        const c = card(cardId)
        if (cardTypes !== undefined && !cardTypes.includes(c.type)) continue
        for (const sym of c.symbol) {
            if (colors.includes(sym)) count++
        }
    }
    return count
}

// 手札の枚数（内容は隠匿されても枚数は公開情報）。BoardPlayer.handCountがあればそれを使い、
// 無ければhand.length（サーバー内部のPlayerStateは常に実配列）にフォールバックする
export function handSizeOf(player: BoardPlayer): number {
    return player.handCount ?? player.hand?.length ?? 0
}

// 手元の枚数。裏向きのカードも数える（Q650）
export function tegamotoSizeOf(player: BoardPlayer): number {
    return player.tegamoto.length + tegamotoFaceDownCountOf(player)
}

// 手札と手元のカードの合計枚数（EffectCounter・AuraCounter 共用。F49-17）
export function handPlusTegamotoSizeOf(player: BoardPlayer): number {
    return handSizeOf(player) + tegamotoSizeOf(player)
}

// 自分のフィールドにある条件一致マジックカードの枚数（W49-11：symbolWhenSummoning の軽減計算用）
export function countOwnFieldMagicsByPick(board: Board, pid: PlayerId, pick: CardPick): number {
    return board.players[pid].field.magics.filter((m) => matchesPick(m.cardId, pick, undefined, undefined, board, pid)).length
}
