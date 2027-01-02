// 効果耐性（装甲・効果を受けない・対象にならない）の一本化（shared/rules.ts から分割。判定の規約は shared/rules.ts 冒頭）
import { nexusInstances } from "./grandwalker"
import { entryActive } from "./effectStop"
import { battlers, hostsOf, instKind } from "./level"
import { isAttacking } from "./battleSides"
import { isColorlessOnCoreRemove } from "./colorlessOnCoreRemove"
import { noteCoverage } from "../coverage"

import type {
    CardInstance,
    CardType,
    Color,
    FamilyFilter,
    ImmuneSource,
    PlayerId,
} from "../../server/src/type"
import { battleBlockerIds } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { activeConstraints, activeConstraintsWithSource, hasArmorAgainst, hasBraveImmuneAgainst, hasCostArmorAgainst, hasGlobalConstraint, hasHeavyArmorAgainst, hasMagicImmunity, hasSuperArmorAgainst, hasSuperHeavyArmorAgainst, hasTpArmorAgainst, sourceCardTypeOf, timedPlayerRules, timedRecordsOn } from "./constraints"
import { resolveSourceCosts, resolveSourceOriginalCosts, resolveSourceSpiritLevel } from "./immunity"
import { noteHeldKeyword, spiritHasFamily, spiritHasKeyword } from "./keywordState"
import { KEYWORDS, cardHasColor, cardHasKourin, cardMatchesSummonPick, currentLevel, effectActiveAtLevel, instHasColor, instTeams } from "./level"
import { effectLevelMet } from "./ignoreEffectLevel"
import type { ArmorName, Pierce } from "./pierce"
import { hasSourceTypePierce, pierces } from "./pierce"
import { canonicalCardName, cardNameContains, instPrimaryName, matchesTarget } from "./targetFilter"
import { combatants, tenshinExtraSourceTypes } from "./tenshin"

// ---- 効果耐性の一本化（2026-08-10） ----
//
// 【この節が唯一の判定表】耐性は6つの述語（hasArmorAgainst / hasMagicImmunity /
// hasFullEffectImmunity / isUntargetableByOpponent / hasBounceImmunity / isExhaustImmune）に
// 分かれていて、**呼び出し側が「どれを見るべきか」を毎回自分で判断していた**。
// 約70か所あり、書き忘れても型は通り smoke も落ちない
// （2026-08-10 に直した「範囲コア奪取が装甲を素通り」がまさにこれ。10ハンドラで漏れていた）。
//
// **新しく「相手のスピリットに何かをする」処理を書くときは、個別の述語を並べずにここを1回呼ぶこと。**
// サーバー側はさらに一時的な解決状態（対象の絞り込み・召喚時効果免疫）も見る必要があるので、
// EffectModules.resistanceAgainst を呼ぶ（内部でこれを呼んでいる）。
// クライアントの対象ハイライトは、状態を持たないこちらを直接呼んでよい。

// 耐性の分類。**分岐用ではなくログ・UI表示用**（呼び出し側は「防がれたかどうか」だけ見ればよい）
export type ResistanceCategory =
    | "armor" // 【装甲：色】＝発生源の色で決まる（keyword:"armor"）
    | "braveImmune" // 相手のブレイヴの効果を受けない（kind:"braveImmuneGrant"。装甲/重装甲とは別枠の第3の耐性軸。BS12初出）
    | "fullImmune" // 相手の効果を受けない（constraint:"immuneToEffects"／このターンの間の immuneToOpponentThisTurn）
    | "magicImmune" // 相手のマジックの効果を受けない（immunityGrant against:"magic"）
    | "untargetable" // 相手の効果の**対象にならない**（constraint:"untargetableByOpponent"）。範囲効果は防がない
    | "battlingImmune" // バトル中は効果を受けない（globalConstraint:"battlingEffectImmune"）
    | "paidNegate" // コストを払って効果を受けなかった（kind:"targetNegateByHandDiscard"。サーバー側で判定）
    | "summonEffectImmune" // 相手のスピリットの『召喚時』効果を受けない（サーバー側で判定）
    | "meisai" // 【迷彩：N】＝スピリットの効果で指定する時のコスト要求（サーバー側で判定。払えなければ指定できない）

export interface Resistance {
    category: ResistanceCategory
    label: string // 日本語のログ用ラベル（「【装甲：赤】」など）
}

// 「何をしようとしているか」。耐性ごとに効く操作が違うので、**この2軸は必ず渡す**
export interface EffectAttempt {
    // 操作の種類。bounce（手札・デッキへ戻す）と exhaust（疲労）だけが専用の耐性を持つ。
    // それ以外は "destroy" / "coreRemove" / "other" のどれでも判定は同じだが、ログのために区別しておく
    op: "destroy" | "bounce" | "exhaust" | "coreRemove" | "other"
    // 対象指定（1体を選ぶ）か範囲（条件に合うものすべて）か。
    // **「相手の効果の対象にならない」は範囲効果を防がない**ので、ここを間違えると挙動が変わる
    scope: "targeted" | "area"
    actorPid: PlayerId // この効果を行っている側。targetOwnerPid と同じなら「自分の効果」＝相手限定の耐性は効かない
    sourceType?: CardType
    // N3（BS32-040/042 等）：スピリットカードをマジックとして使用したときは sourceType:"magic", extraSourceTypes:["spirit"]。
    // いずれか一方でも防ぐ耐性があれば防ぐ（Q5438・Q5475）
    extraSourceTypes?: CardType[]
    sourceInstanceId?: string // 発生源インスタンス。immuneToEffects の exceptSelf／発生源カード名例外が読む。サーバーの resistanceAgainst が currentEffectSource から補う
    sourceCardId?: string // 発生源カードID。発生源が場にいないときもカード名例外を判定するため、サーバーの resistanceAgainst が currentEffectSource から補う
    sourceCost?: number // 発生源の実効コスト上書き（起動前の先読み判定など。省略時は resolveSourceCosts が盤面/カードから算出）
    sourceColors?: Color[] // 装甲の判定に必要。**渡さないと装甲を判定できない**（不明時は防がない側に倒す）
    burst?: true // バースト効果の解決中（against:"burst"の一時耐性が読む。発生源の種別とは別の軸）。サーバーの resistanceAgainst が currentEffectSource から入れる
    // 「候補を数えているだけで、まだ適用しない」問い合わせ。**候補列挙（pickEnemy* / pickAnySide*）だけが立てる。**
    //
    // コストを払って防ぐ耐性（kind:"targetNegateByHandDiscard"。BS08竜騎集う円卓Lv2）のためにある。
    // ああいう耐性は「対象にはなる → そのあと受けない」が正しい順序なので、候補列挙の段階では
    // **防がない**と答えて候補に残し、実際に適用する1点でだけコストを払って防ぐ。
    // 候補列挙で払ってしまうと、候補を数えただけで手札が溶ける。
    //
    // **既定（未指定）が「適用する」側**なのは意図的:
    // 立て忘れると「払いすぎる」＝テストで見える失敗になる。
    // 逆向き（既定が probing）だと、立て忘れが「耐性が無言で効かない」になり検出できない
    probing?: true
    // 耐性の貫通（S1）。判定は pierces(attempt.pierce, 耐性名 | null) に一本化。対象の変更と「対象にならない」は貫通しない
    pierce?: Pierce
}

// 複数の貫通条件（アクション自身と継続効果など）を合成する
export function combinePierce(a: Pierce | undefined, b: Pierce | undefined): Pierce | undefined {
    if (a === undefined) return b
    if (b === undefined) return a
    if ("ignoreSourceTypes" in a && "ignoreSourceTypes" in b) {
        return { ignoreSourceTypes: [...new Set<CardType>([...a.ignoreSourceTypes, ...b.ignoreSourceTypes])] }
    }
    if ("ignoreSourceTypes" in a || "ignoreSourceTypes" in b || "all" in a || "all" in b) {
        const list = [...("all" in a ? a.all : [a]), ...("all" in b ? b.all : [b])]
        return { all: list }
    }
    if ("stoppedOnlyBy" in a && a.stoppedOnlyBy !== undefined && "stoppedOnlyBy" in b && b.stoppedOnlyBy !== undefined) {
        const bList = b.stoppedOnlyBy
        return { stoppedOnlyBy: a.stoppedOnlyBy.filter((x) => bList.includes(x)) }
    }
    if ("notStoppedBy" in a && a.notStoppedBy !== undefined && "notStoppedBy" in b && b.notStoppedBy !== undefined) {
        return { notStoppedBy: [...new Set<ArmorName>([...a.notStoppedBy, ...b.notStoppedBy])] }
    }
    const stopped = "stoppedOnlyBy" in a && a.stoppedOnlyBy !== undefined ? a.stoppedOnlyBy : (b as { stoppedOnlyBy: ArmorName[] }).stoppedOnlyBy
    const pierced = "notStoppedBy" in a && a.notStoppedBy !== undefined ? a.notStoppedBy : (b as { notStoppedBy: ArmorName[] }).notStoppedBy
    return { stoppedOnlyBy: stopped.filter((x) => !pierced.includes(x)) }
}

// 期間つき免疫（timedEffect content:"immune"）がこの貫通（ignoreSourceTypes）に防がれずに残っているか（F53A-8）
function timedImmuneActiveWithPierce(
    board: Board,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
    kind: "all" | "opponent" | "against",
): boolean {
    if (!hasSourceTypePierce(attempt.pierce)) {
        if (kind === "all") return target.immuneToAllThisTurn === true
        if (kind === "opponent") return target.immuneToOpponentThisTurn === true
        return attempt.sourceType !== undefined && (target.immuneAgainstThisTurn?.includes(attempt.sourceType) ?? false)
    }
    return timedRecordsOn(board, target, false, (r) => r.content.some((c) => c.type === "immune")).some((r) => {
        if (pierces(attempt.pierce, null, r.sourceType)) return false
        return r.content.some((c) => {
            if (c.type !== "immune") return false
            if (c.whileAttacking === true && !isAttacking(board, target.instanceId)) return false
            if (kind === "all") return c.against === undefined && c.from === "any"
            if (kind === "opponent") return c.against === undefined && attempt.actorPid !== targetOwnerPid
            return c.against !== undefined && attempt.sourceType !== undefined && c.against.includes(attempt.sourceType)
        })
    })
}

// 「スピリットの効果で」「マジックの効果で」等の発生源種別の条件判定の集約（BS32-X05 C）。
// スピリットカードをマジックとして使用した効果はスピリットの効果でもマジックの効果でもある（Q5438）ため、
// sourceType（"magic"）と extraSourceTypes（["spirit"]）のどちらかが条件に合えば成立する。
// want 省略＝種別を問わない（1つの効果を2回数えることはない：判定は真偽1つ）。
// want 指定時に発生源種別が不明（sourceType も extra も無い）なら不成立。
export function effectSourceTypeMatches(
    want: readonly CardType[] | undefined,
    sourceType: CardType | undefined,
    extraSourceTypes?: readonly CardType[],
): boolean {
    if (want === undefined) return true
    if (sourceType !== undefined && want.includes(sourceType)) return true
    return extraSourceTypes !== undefined && extraSourceTypes.some((t) => want.includes(t))
}

// 盤面だけで決まる耐性を判定する。防がれるなら理由を、通るなら null を返す。
// 一時的な解決状態（対象の絞り込み・召喚時効果免疫）はここでは見ない＝サーバー側の
// EffectModules.resistanceAgainst が上乗せする
export function boardResistanceAgainst(
    board: Board,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
): Resistance | null {
    const extraTypes = tenshinExtraSourceTypes(board, attempt.actorPid, attempt.sourceInstanceId, attempt.sourceType, attempt.extraSourceTypes)
    const baseEff = extraTypes !== attempt.extraSourceTypes ? { ...attempt, ...(extraTypes !== undefined ? { extraSourceTypes: extraTypes } : {}) } : attempt
    const eff =
        baseEff.op === "coreRemove" &&
        baseEff.actorPid !== targetOwnerPid &&
        instKind(target) === "spirit" &&
        baseEff.sourceInstanceId !== undefined &&
        (baseEff.sourceType === "spirit" || baseEff.extraSourceTypes?.includes("spirit") === true) &&
        isColorlessOnCoreRemove(board, baseEff.actorPid, baseEff.sourceInstanceId)
            ? { ...baseEff, sourceColors: [] }
            : baseEff
    const first = boardResistanceAgainstOne(board, targetOwnerPid, target, eff)
    if (first !== null || !eff.extraSourceTypes || eff.extraSourceTypes.length === 0) return first
    const { extraSourceTypes: _drop, ...rest } = eff
    for (const extra of eff.extraSourceTypes) {
        const hit = boardResistanceAgainstOne(board, targetOwnerPid, target, { ...rest, sourceType: extra })
        if (hit !== null) return hit
    }
    return null
}

function boardResistanceAgainstOne(
    board: Board,
    targetOwnerPid: PlayerId,
    target: CardInstance,
    attempt: EffectAttempt,
): Resistance | null {
    const pierceUnnamed = pierces(attempt.pierce, null)
    // お互いのネクサスすべてへの相手スピリット／アルティメット効果免疫（BSC22-X04-2・Q11778・Q11779）：
    // 発生源の持ち主から見た相手のスピリット／アルティメットの効果は、その相手自身のネクサス（【強襲】等）にも届かないため、
    // actorPid === targetOwnerPid の分岐より先に見る
    if (
        !pierceUnnamed &&
        board.players[targetOwnerPid].field.nexuses.includes(target) &&
        hasNexusEffectImmunity(board, attempt.actorPid, attempt.sourceType, attempt.extraSourceTypes, attempt.burst)
    ) {
        return { category: "fullImmune", label: "効果を受けない状態" }
    }
    // このターンの間、自分・相手すべての効果を受けない（FW1-17・BS48-X10）。範囲効果も持ち主の効果も防ぐ
    if (!pierceUnnamed && timedImmuneActiveWithPierce(board, targetOwnerPid, target, attempt, "all")) {
        return { category: "fullImmune", label: "効果を受けない状態" }
    }
    // このターンの間、相手のカード効果を受けない（フェザーバリア）。**範囲効果も防ぐ**ので scope を問わない
    if (!pierceUnnamed && attempt.actorPid !== targetOwnerPid && timedImmuneActiveWithPierce(board, targetOwnerPid, target, attempt, "opponent")) {
        return { category: "fullImmune", label: "相手の効果を受けない状態" }
    }
    // against指定の一時免疫（BS17-058：スピリットの効果だけ受けない。BS49-020：LM18-08・BSC32-018：スピリット/ネクサスの効果を受けない）
    if (
        !pierceUnnamed &&
        attempt.actorPid !== targetOwnerPid &&
        attempt.sourceType !== undefined &&
        timedImmuneActiveWithPierce(board, targetOwnerPid, target, attempt, "against")
    ) {
        return { category: "fullImmune", label: "相手の効果を受けない状態" }
    }
    // バトル中の効果免疫だけは**自分の効果も止める**（既存の isEffectBlocked と同じ範囲を保つ）
    if (
        !pierceUnnamed &&
        (attempt.sourceType === "spirit" || attempt.sourceType === "magic") &&
        isInBattle(board, target) &&
        hasGlobalConstraint(board, "battlingEffectImmune")
    ) {
        return { category: "battlingImmune", label: "バトル中の効果免疫" }
    }
    // 自分側の効果も止める耐性（immuneToEffects from:"own"/"any"）。これ以外の耐性は相手の効果限定
    if (attempt.actorPid === targetOwnerPid) {
        return !pierceUnnamed && hasFullEffectImmunity(board, targetOwnerPid, target, attempt.sourceType, "own", attempt.sourceInstanceId, attempt.sourceCardId, attempt.burst, attempt.sourceColors, attempt.pierce)
            ? { category: "fullImmune", label: "自分の効果も受けない状態" }
            : null
    }
    // ここから下はすべて「相手の効果」限定

    // F53B-12（BS53-RV004）：【合体中】このスピリットのブレイヴは相手の効果を受けない（ホスト自身には付けない）
    if (!pierceUnnamed && board.players[targetOwnerPid].field.combinedBraves.includes(target)) {
        for (const host of hostsOf(board.players[targetOwnerPid], target)) {
            for (const entry of activeConstraintsWithSource(board, targetOwnerPid, host)) {
                if (entry.constraint.type !== "combinedBraveImmune") continue
                if (pierces(attempt.pierce, null, sourceCardTypeOf(board, targetOwnerPid, entry.sourceInstanceId))) continue
                return { category: "fullImmune", label: "相手の効果を受けない状態" }
            }
        }
    }

    // Q6457（BS40-X05）：「このスピリットと《煌臨》を持つ相手のスピリット以外の効果を受けない」が働いている間は、
    // 自身を対象とした自身の耐性（「相手の効果を受けない」等）も受けないため、相手の《煌臨》を持つスピリットの効果は受ける
    if (
        attempt.burst !== true &&
        attempt.sourceType === "spirit" &&
        sourceHasKourin(board, attempt.sourceInstanceId, attempt.sourceCardId) &&
        activeConstraintsWithSource(board, targetOwnerPid, target, false).some(
            ({ constraint: c }) => c.type === "immuneToEffects" && c.from === "any" && c.exceptGrantSource === true && c.exceptOpponentKourinSpirit === true,
        )
    ) {
        return null
    }

    // 【装甲】。ただしこのターン「装甲を無いものとして扱う」効果を受けていれば働かない
    //（すでに持っている分も、このターンに付与された分もまとめて落とす。SD01-040 アーマーパージ）
    const armorDisabled = timedPlayerRules(board, targetOwnerPid).some((c) => c.type === "armorDisabledForPid")
    // ⚠️ **ブレイヴの効果は【装甲】では防げない**（2026-08-25 ユーザー確認。docs/design/BRAVE.md §12）。
    // 【装甲：色】の効果文は「指定された色の相手の**スピリット/ネクサス/マジック**の効果を受けない」で、
    // ブレイヴを列挙していない。これを防ぐのは【重装甲】（ブレイヴ登場後のキーワード。プールに入ったら実装する）。
    // なお**合体中**にブレイヴがホストへ付与している効果は、発生源が合体スピリット＝"spirit" で来るのでここで防がれる
    // 【重装甲】は装甲より先に見る。効果文は「相手の（指定色）の**スピリット/ブレイヴ/ネクサス/マジック**の
    // 効果を受けない」で、ブレイヴの効果も防ぐのが装甲との差。ただし**アルティメットは列挙されておらず防げない**
    // （アルティメットの効果も防ぐのは【超装甲】。Q841「【超装甲】は、【装甲】に加えてアルティメットの効果も
    // 受けません」。#1266）。
    // ⚠️ armorDisabled（アーマーパージ＝「【装甲】を無いものとして扱う」）では**消えない**。
    // 重装甲は装甲と別枠と確定したため（BS12_PLAN.md §1 の1）、「装甲」を名指しする効果は届かない
    // 第3の耐性軸：相手のブレイヴの効果を受けない（kind:"braveImmuneGrant"。BS12初出）。
    // 実際に防ぐのは attempt.sourceType==="brave" のときだけ
    if (!pierceUnnamed && !pierces(attempt.pierce, null, card(target.cardId).type) && attempt.sourceType === "brave" && hasBraveImmuneAgainst(target, attempt.sourceColors, board)) {
        return { category: "braveImmune", label: "相手のブレイヴの効果を受けない状態" }
    }
    // 【超重装甲】（BS36。Q5950）。相手の指定色の全カード種別（スピリット/アルティメット/ブレイヴ/ネクサス/マジック）の
    // 効果を受けない。【装甲】【重装甲】【超装甲】とは別枠のため armorDisabled の影響を受けない
    if (!pierces(attempt.pierce, "superHeavyArmor") && hasSuperHeavyArmorAgainst(board, target, attempt.sourceColors, attempt.pierce)) {
        return { category: "armor", label: `【${KEYWORDS.superHeavyArmor.label}】` }
    }
    // 【PS装甲】【弾幕】（SD52・SD54。Q1213〜Q1218・Q1232〜Q1234）。指定コスト以下の相手の効果すべて（全種別・バースト含む）を受けない。
    // 【装甲】を無いものとして扱う効果（armorDisabled）では消えない
    const sourceCosts = resolveSourceCosts(board, attempt.sourceCost, attempt.sourceInstanceId, attempt.sourceCardId)
    if (!pierces(attempt.pierce, "psArmor") && hasCostArmorAgainst(board, targetOwnerPid, target, "psArmor", sourceCosts, attempt.pierce)) {
        return { category: "armor", label: `【${KEYWORDS.psArmor.label}】` }
    }
    if (!pierces(attempt.pierce, "danmaku") && hasCostArmorAgainst(board, targetOwnerPid, target, "danmaku", sourceCosts, attempt.pierce)) {
        return { category: "armor", label: `【${KEYWORDS.danmaku.label}】` }
    }
    // 【VPS装甲：コスト＊】（CB13・CB16。Q1404〜Q1408）。本来のコストが指定以下の相手の効果すべて（全種別・バースト含む）を受けない。
    // 【PS装甲】【装甲】とは別枠のため armorDisabled の影響を受けない
    const sourceOriginalCosts = resolveSourceOriginalCosts(board, attempt.sourceInstanceId, attempt.sourceCardId, attempt.sourceType)
    if (!pierces(attempt.pierce, "vpsArmor") && hasCostArmorAgainst(board, targetOwnerPid, target, "vpsArmor", sourceOriginalCosts, attempt.pierce)) {
        return { category: "armor", label: `【${KEYWORDS.vpsArmor.label}】` }
    }
    // 【TP装甲：Lv＊】（CB13。Q1362〜Q1364）。指定Lvの相手のスピリットの効果だけを受けない（ブレイヴの召喚時効果等は対象外）。
    // 【装甲】とは別枠のため armorDisabled の影響を受けない
    const sourceSpiritLevel = resolveSourceSpiritLevel(board, attempt.sourceInstanceId, attempt.sourceType)
    if (!pierces(attempt.pierce, "tpArmor") && hasTpArmorAgainst(board, targetOwnerPid, target, sourceSpiritLevel, attempt.pierce)) {
        return { category: "armor", label: `【${KEYWORDS.tpArmor.label}】` }
    }
    if (!pierces(attempt.pierce, "heavyArmor") && attempt.sourceType !== "ultimate" && hasHeavyArmorAgainst(target, attempt.sourceColors, board, attempt.pierce)) {
        return { category: "armor", label: `【${KEYWORDS.heavyArmor.label}】` }
    }
    // 【超装甲】（BS25）。装甲との差は**アルティメットの効果も防ぐ**ことだけ。ブレイヴの効果は
    // 装甲と同じく防がない（確定規則：ブレイヴの効果は【装甲】で防げない。合体中のブレイヴがホストへ
    // 付与している効果は合体スピリット扱いで防げる）。「装甲」を名指しする効果（アーマーパージ）は届かない
    // （重装甲と同じ扱い）
    if (!pierces(attempt.pierce, "superArmor") && attempt.sourceType !== "brave" && hasSuperArmorAgainst(board, target, attempt.sourceColors, attempt.pierce)) {
        return { category: "armor", label: `【${KEYWORDS.superArmor.label}】` }
    }
    // アルティメットの効果も【装甲】では防げない（ULTIMATE_PLAN B10・Q490・Q492。【重装甲】も防げない＝上）
    if (!pierces(attempt.pierce, "armor") && !armorDisabled && attempt.sourceType !== "brave" && attempt.sourceType !== "ultimate" && hasArmorAgainst(board, target, attempt.sourceColors, attempt.pierce)) {
        return { category: "armor", label: `【${KEYWORDS.armor.label}】` }
    }
    if (
        !pierceUnnamed &&
        attempt.burst === true &&
        activeConstraintsWithSource(board, targetOwnerPid, target, false).some(
            ({ constraint: c, sourceInstanceId: grantSourceId }) =>
                !pierces(attempt.pierce, null, sourceCardTypeOf(board, targetOwnerPid, grantSourceId)) &&
                c.type === "immuneToEffects" &&
                (againstIncludes(c.against, "burst") ||
                    c.againstColored?.some((ac) => ac.source === "burst" && sourceHasColor(board, ac.color, attempt.sourceInstanceId, attempt.sourceCardId, attempt.sourceColors)) === true) &&
                (c.sourceTeam === undefined || sourceHasTeam(board, c.sourceTeam, attempt.sourceInstanceId, attempt.sourceCardId)) &&
                (c.sourceFamily === undefined || sourceHasFamily(board, c.sourceFamily, attempt.sourceInstanceId, attempt.sourceCardId)),
        )
    ) {
        return { category: "fullImmune", label: "相手のバースト効果を受けない" }
    }
    // 【大追撃】（BS54-X01・Q8546）：疲労状態（重疲労含む）の間、相手の効果を受けない
    if (
        !pierceUnnamed &&
        !pierces(attempt.pierce, null, card(target.cardId).type) &&
        (target.isRested || target.heavyRested) &&
        spiritHasKeyword(board, targetOwnerPid, target, "daitsuigeki")
    ) {
        noteHeldKeyword(board, targetOwnerPid, target, "daitsuigeki")
        return { category: "fullImmune", label: `【${KEYWORDS.daitsuigeki.label}】` }
    }
    if (!pierceUnnamed && hasFullEffectImmunity(board, targetOwnerPid, target, attempt.sourceType, "opponent", attempt.sourceInstanceId, attempt.sourceCardId, attempt.burst, attempt.sourceColors, attempt.pierce)) {
        return { category: "fullImmune", label: "相手の効果を受けない" }
    }
    // C15A-11（CB15-018・Q14407）：相手のトラッシュにある pick 一致カードと同じカード名（正規化名・転醒前A面名含む）の相手の効果を受けない
    if (!pierceUnnamed) {
        const oppTrash = board.players[attempt.actorPid].trashCards
        if (oppTrash.length > 0) {
            const srcNames: string[] = []
            if (attempt.sourceInstanceId !== undefined) {
                const actorPlayer = board.players[attempt.actorPid]
                const allSrc = [...combatants(actorPlayer), ...nexusInstances(actorPlayer), ...actorPlayer.field.combinedBraves]
                const srcInst = allSrc.find((s) => s.instanceId === attempt.sourceInstanceId)
                if (srcInst !== undefined) {
                    srcNames.push(canonicalCardName(instPrimaryName(srcInst)))
                    for (const n of srcInst.namesAsContinuous ?? []) srcNames.push(canonicalCardName(n))
                }
            }
            if (srcNames.length === 0 && attempt.sourceCardId !== undefined) {
                const c = card(attempt.sourceCardId)
                srcNames.push(canonicalCardName(c.name))
            }
            if (
                srcNames.length > 0 &&
                activeConstraintsWithSource(board, targetOwnerPid, target, false).some(({ constraint: c, sourceInstanceId: grantSourceId }) => {
                    if (c.type !== "immuneToOpponentTrashSameName") return false
                    if (pierces(attempt.pierce, null, sourceCardTypeOf(board, targetOwnerPid, grantSourceId))) return false
                    return oppTrash.some(
                        (id) =>
                            cardMatchesSummonPick(card(id), c.pick, board, attempt.actorPid) &&
                            srcNames.includes(canonicalCardName(card(id).name)),
                    )
                })
            ) {
                return { category: "fullImmune", label: "相手のトラッシュと同名の効果を受けない" }
            }
        }
    }
    if (!pierceUnnamed && attempt.sourceType === "magic" && hasMagicImmunity(board, targetOwnerPid, target, attempt.pierce)) {
        return { category: "magicImmune", label: "相手のマジックの効果を受けない" }
    }
    return untargetableAgainst(board, targetOwnerPid, target, attempt)
}

// 「対象にならない」は**対象指定の効果だけ**を防ぐ（範囲効果はすり抜ける）。防ぐ効果ではないので貫通されない
export function untargetableAgainst(board: Board, targetOwnerPid: PlayerId, target: CardInstance, attempt: EffectAttempt): Resistance | null {
    if (attempt.actorPid === targetOwnerPid) return null
    if (
        attempt.scope === "targeted" &&
        attempt.sourceType === "magic" &&
        (target.untargetableByOpponentMagicTimed === true || activeConstraints(board, targetOwnerPid, target, false).some((c) => c.type === "untargetableByOpponentMagic"))
    ) {
        return { category: "untargetable", label: "相手のマジックの効果では指定されない" }
    }
    // 「対象にならない」は「すべて」の効果も防ぐ（Q1679。10-30 ユーザー確認）。「指定されない」（上）は1体を選ぶ効果だけ。
    // 効果文の「相手のスピリット/マジックの効果」に合わせ、ブレイヴ自身・ネクサスの効果は通す（種類が分からないときは防ぐ側）。
    // 【転神】中の創界神ネクサスはスピリットの効果でもある（Q1182・Q1183）
    const extraTypes = tenshinExtraSourceTypes(board, attempt.actorPid, attempt.sourceInstanceId, attempt.sourceType, attempt.extraSourceTypes)
    if (
        hasUntargetableConstraint(target) &&
        (attempt.sourceType === undefined ||
            attempt.sourceType === "spirit" ||
            attempt.sourceType === "magic" ||
            extraTypes?.includes("spirit") === true)
    ) {
        return { category: "untargetable", label: "相手のスピリット/マジックの効果の対象にならない" }
    }
    return null
}

// constraint:"untargetableByOpponent" だけを見る（immuneToOpponentThisTurn は上で別扱いにしたので含めない）。
// 既存の isUntargetableByOpponent は両方を見る合成なので、そちらはクライアントの既存呼び出しのために残してある
export function hasUntargetableConstraint(inst: CardInstance): boolean {
    const level = currentLevel(inst).level
    return card(inst.cardId).effects.some((e) => {
        if (
            e.kind !== "constraint" ||
            e.constraint.type !== "untargetableByOpponent" ||
            !effectLevelMet(inst, e.levels, level)
        ) {
            return false
        }
        noteCoverage(e, "constraint")
        return true
    })
}

// 現在のバトルに参加しているか（サーバーの isInCurrentBattle と同じ判定。Board だけで決まる）
export function isInBattle(board: Board, inst: CardInstance): boolean {
    const battle = board.battle
    if (!battle) return false
    return isAttacking(board, inst.instanceId) || battleBlockerIds(battle).includes(inst.instanceId)
}

// 【疲労しない】（kind:"exhaustImmunityGrant"。トランプの王国）。
// サーバーの isExhaustImmune と同じ判定を Board で行う（あちらはこの関数へ委譲している）
export function isExhaustImmuneOnBoard(board: Board, targetOwnerPid: PlayerId, inst: CardInstance, sourceType?: CardType, pierce?: Pierce | null): boolean {
    const player = board.players[targetOwnerPid]
    for (const source of [...battlers(player), ...nexusInstances(player)]) {
        if (pierces(pierce, null, card(source.cardId).type)) continue
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "exhaustImmunityGrant") continue
            if (!entryActive(board, targetOwnerPid, source, effect, sourceLevel)) continue
            if (effect.sourceTypes !== undefined && sourceType !== undefined && !effect.sourceTypes.includes(sourceType)) continue
            // scope:"self"指定時は発生源自身だけが対象（BS12-012戦車皇ディルガン）。familyFilterは無視する
            if (effect.scope === "self") {
                if (source.instanceId !== inst.instanceId) continue
            } else if (effect.familyFilter !== undefined) {
                if (!spiritHasFamily(board, targetOwnerPid, inst, effect.familyFilter)) continue
            } else if (effect.filter !== undefined) {
                if (!matchesTarget(board, targetOwnerPid, inst, effect.filter, source.instanceId)) continue
            } else {
                continue // familyFilter・filter・scopeのいずれも無いデータは対象なしに倒す（書き漏れの検出用）
            }
            if (effect.phaseTurn) {
                if (board.phase !== effect.phaseTurn.phase) continue
                if (effect.phaseTurn.turn === "own" && targetOwnerPid !== board.turnPlayer) continue
                if (effect.phaseTurn.turn === "opponent" && targetOwnerPid === board.turnPlayer) continue
            }
            noteCoverage(effect, "exhaustImmunityGrant")
            return true
        }
    }
    return false
}

// 相手の継続効果（相手に与える制約・常時のBP増減・期間つきの範囲効果・指定アタック）が、この個体に届くか。
// こちらのスピリットに向けた効果は、継続していても【装甲】などで防げる（Q682・Q683・Q686・【装甲】の項「途中で装甲が付けば受けていた効果は消える」。2026-11-12 ユーザー確認）。
// 自分のアタッカーに付く「ブロックされない」のような、相手のスピリットを受け手にしない効果はここを通さない（Q689）
export function continuousEffectReaches(board: Board, targetPid: PlayerId, target: CardInstance, source: { pid: PlayerId; type?: CardType | undefined; colors?: Color[] | undefined; instanceId?: string | undefined; cardId?: string | undefined; pierce?: Pierce | undefined }): boolean {
    // 自分側の継続効果は通る。ただし immuneToEffects from:"own"/"any" は自分のほかの発生源のものを止める（発生源が自分自身なら自身の定義なので通す）
    if (source.pid === targetPid) {
        if (pierces(source.pierce, null)) return true
        if (target.immuneToAllThisTurn) return false
        // Q6457（BS40-X05）：exceptGrantSource は付与元の効果だけを通し、付与先自身の継続効果も止める
        const blockedByGrantOnly = activeConstraintsWithSource(board, targetPid, target, false).some(
            ({ constraint: c, sourceInstanceId: grantSourceId }) =>
                c.type === "immuneToEffects" && c.from === "any" && c.exceptGrantSource === true && grantSourceId !== source.instanceId,
        )
        if (blockedByGrantOnly) return false
        return source.instanceId === target.instanceId || !hasFullEffectImmunity(board, targetPid, target, source.type, "own", source.instanceId, source.cardId)
    }
    return (
        boardResistanceAgainst(board, targetPid, target, {
            op: "other",
            scope: "area",
            actorPid: source.pid,
            ...(source.instanceId !== undefined ? { sourceInstanceId: source.instanceId } : {}),
            ...(source.cardId !== undefined ? { sourceCardId: source.cardId } : {}),
            ...(source.type !== undefined ? { sourceType: source.type } : {}),
            ...(source.colors !== undefined ? { sourceColors: source.colors } : {}),
            ...(source.pierce !== undefined ? { pierce: source.pierce } : {}),
        }) === null
    )
}

export function hasFullEffectImmunity(
    board: Board,
    pid: PlayerId,
    inst: CardInstance,
    srcType: CardType | undefined,
    actor: "opponent" | "own" = "opponent",
    sourceInstanceId?: string,
    sourceCardId?: string,
    isBurst?: boolean,
    sourceColors?: Color[],
    pierce?: Pierce,
): boolean {
    return activeConstraintsWithSource(board, pid, inst, false).some(({ constraint: c, sourceInstanceId: grantSourceId }) => {
        if (c.type !== "immuneToEffects") return false
        if (pierces(pierce, null, sourceCardTypeOf(board, pid, grantSourceId))) return false
        if (c.from !== "any" && c.from !== actor) return false
        if (c.exceptSelf === true && sourceInstanceId === inst.instanceId) return false
        if (c.exceptGrantSource === true && sourceInstanceId === grantSourceId) return false
        if (
            c.exceptOpponentKourinSpirit === true &&
            actor === "opponent" &&
            isBurst !== true &&
            srcType === "spirit" &&
            sourceHasKourin(board, sourceInstanceId, sourceCardId)
        ) {
            return false
        }
        if (c.sourceTeam !== undefined && !sourceHasTeam(board, c.sourceTeam, sourceInstanceId, sourceCardId)) return false
        if (c.sourceFamily !== undefined && !sourceHasFamily(board, c.sourceFamily, sourceInstanceId, sourceCardId)) return false
        if (
            c.exceptSourceNameContains !== undefined &&
            sourceMatchesNameException(board, c.exceptSourceNameContains, c.exceptSourceTypes, srcType, sourceInstanceId, sourceCardId, isBurst)
        ) {
            return false
        }
        if (c.exceptSourceFilter !== undefined && isBurst !== true && sourceInstanceId !== undefined) {
            const actorPid: PlayerId = actor === "own" ? pid : pid === "p1" ? "p2" : "p1"
            const sourceInst = combatants(board.players[actorPid]).find((s) => s.instanceId === sourceInstanceId)
            if (sourceInst !== undefined && matchesTarget(board, actorPid, sourceInst, c.exceptSourceFilter)) {
                return false
            }
        }
        if (c.from !== "opponent" && c.against === undefined && c.againstColored === undefined) return true
        if (
            c.againstColored !== undefined &&
            srcType !== undefined &&
            c.againstColored.some((ac) => ac.source === srcType && sourceHasColor(board, ac.color, sourceInstanceId, sourceCardId, sourceColors))
        ) {
            return true
        }
        if (c.against === undefined && c.againstColored !== undefined) return false
        if (srcType === "brave" || srcType === "nexus" || srcType === "ultimate") return againstIncludes(c.against, srcType)
        if (srcType !== "spirit" && srcType !== "magic") return false
        return c.against === undefined || againstIncludes(c.against, srcType)
    })
}

function sourceHasColor(
    board: Board,
    color: Color,
    sourceInstanceId: string | undefined,
    sourceCardId: string | undefined,
    sourceColors: Color[] | undefined,
): boolean {
    if (sourceColors !== undefined && sourceColors.length === 0) return false
    if (sourceInstanceId !== undefined) {
        for (const pid of ["p1", "p2"] as const) {
            const p = board.players[pid]
            const found = [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves].find(
                (s) => s.instanceId === sourceInstanceId,
            )
            if (found) return instHasColor(found, color)
        }
    }
    if (sourceCardId !== undefined && cardHasColor(card(sourceCardId), color)) return true
    return sourceColors !== undefined && sourceColors.includes(color)
}

function sourceHasKourin(
    board: Board,
    sourceInstanceId: string | undefined,
    sourceCardId: string | undefined,
): boolean {
    if (sourceInstanceId !== undefined) {
        for (const p of [board.players.p1, board.players.p2]) {
            const found = [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves].find(
                (s) => s.instanceId === sourceInstanceId,
            )
            if (found) return cardHasKourin(found.cardId)
        }
    }
    return sourceCardId !== undefined && cardHasKourin(sourceCardId)
}

function sourceHasTeam(
    board: Board,
    team: string,
    sourceInstanceId: string | undefined,
    sourceCardId: string | undefined,
): boolean {
    if (sourceInstanceId !== undefined) {
        for (const pid of ["p1", "p2"] as const) {
            const p = board.players[pid]
            const found = [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves].find(
                (s) => s.instanceId === sourceInstanceId,
            )
            if (found) return instTeams(board, pid, found).includes(team)
        }
    }
    return sourceCardId !== undefined && (card(sourceCardId).team?.includes(team) ?? false)
}

function sourceHasFamily(
    board: Board,
    family: FamilyFilter,
    sourceInstanceId: string | undefined,
    sourceCardId: string | undefined,
): boolean {
    const families = Array.isArray(family) ? family : [family]
    if (sourceInstanceId !== undefined) {
        for (const pid of ["p1", "p2"] as const) {
            const p = board.players[pid]
            const found = [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves].find(
                (s) => s.instanceId === sourceInstanceId,
            )
            if (found) return families.some((f) => spiritHasFamily(board, pid, found, f))
        }
    }
    return sourceCardId !== undefined && families.some((f) => card(sourceCardId).family.includes(f))
}

function sourceMatchesNameException(
    board: Board,
    nameContains: string,
    sourceTypes: CardType[] | undefined,
    srcType: CardType | undefined,
    sourceInstanceId: string | undefined,
    sourceCardId: string | undefined,
    isBurst: boolean | undefined,
): boolean {
    if (isBurst === true) return false
    if (sourceTypes !== undefined && (srcType === undefined || !sourceTypes.includes(srcType))) return false
    if (sourceInstanceId !== undefined) {
        for (const p of [board.players.p1, board.players.p2]) {
            const found = [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves].find(
                (s) => s.instanceId === sourceInstanceId,
            )
            if (found) return cardNameContains(found, nameContains)
        }
    }
    return sourceCardId !== undefined && card(sourceCardId).name.includes(nameContains)
}

function againstIncludes(against: ImmuneSource | ImmuneSource[] | undefined, srcType: ImmuneSource): boolean {
    if (against === undefined) return false
    return Array.isArray(against) ? against.includes(srcType) : against === srcType
}

// お互いのネクサスすべてが、発生源の持ち主から見た相手の against 種別効果（バースト除く）を受けないか（BSC22-X04-2・Q11778・Q11779）
export function hasNexusEffectImmunity(
    board: Board,
    actorPid: PlayerId | undefined,
    sourceType: CardType | undefined,
    extraSourceTypes?: readonly CardType[],
    burst?: boolean,
): boolean {
    if (actorPid === undefined || burst === true) return false
    const guardPid: PlayerId = actorPid === "p1" ? "p2" : "p1"
    const player = board.players[guardPid]
    for (const source of [...battlers(player), ...nexusInstances(player)]) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "allNexusesImmuneToEffects") continue
            if (!entryActive(board, guardPid, source, effect, level)) continue
            const cardTypes = effect.constraint.against.filter((x): x is CardType => x !== "burst")
            if (!effectSourceTypeMatches(cardTypes, sourceType, extraSourceTypes)) continue
            noteCoverage(effect, "globalConstraint")
            return true
        }
    }
    return false
}
