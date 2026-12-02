// smoke パート1161（効果文コンパイラ ④ 単位G2：期間の見出し・常時のBP+・Lvだけの『〜したとき』・
// デッキに戻す return の count:1。docs/design/EFFECT_COMPILER.md §6 単位G2・§7）
//
// 期待値は効果文と開発用の弾（types.ts の DEV_SETS）の手書きデータの欄だけから書いている。
// 確認用の弾は読まない。比べるときは normalize.ts の normalizeEffect を通す（§5.1 と同じ方法）
import { assert } from "./helpers"
import { loadCardsBySet } from "../../data/loadCards"
import type { Block } from "../effect-compiler/types"
import { CONTINUOUS_RULES, continuousForBlock } from "../effect-compiler/continuous"
import { PERIOD_HEADING_RULES, periodHeadingFor } from "../effect-compiler/kinds"
import { FIELD_EVENT_RULES, fieldEventRuleHits } from "../effect-compiler/phrases/event"
import { NORMALIZE_RULES } from "../effect-compiler/normalize"
import { compileCard, checkPacking } from "../effect-compiler/lower"
import { splitBlocks } from "../effect-compiler/blocks"
import { normalizeEffect } from "../effect-compiler/normalize"

function devCard(cardId: string) {
    for (const [set, cs] of loadCardsBySet()) {
        if (/^(BS0[1-9]|BS1[0-5]|SD0[1-6]|STARTER)$/.test(set)) {
            const c = cs.find((x) => x.cardId === cardId)
            if (c) return c
        }
    }
    throw new Error(`${cardId} が開発用の弾に無い`)
}

// 欄の並び順に依存せず比べる（手書きデータの欄の形と同じ値であることだけを見る）
function stable(v: unknown): string {
    if (v === null || typeof v !== "object") return JSON.stringify(v)
    if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`
    const o = v as Record<string, unknown>
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`
}

function norm(effect: Record<string, unknown>): string {
    return stable(normalizeEffect(effect as never))
}

// カードをコンパイルし、エントリが手書きの指定した欄と一致することを確かめる
function compiledMatches(cardId: string, pickHandwritten: (e: Record<string, unknown>) => boolean): ReturnType<typeof compileCard> {
    const c = devCard(cardId)
    const r = compileCard({ cardId, type: c.type, effect: c.effect })
    const hw = (c.effects ?? []).filter((e) => pickHandwritten(e as Record<string, unknown>))
    assert(hw.length > 0, `${cardId} に指定した手書きのエントリがある`)
    for (const h of hw) {
        assert(
            r.entries.some((e) => norm(e.effect as Record<string, unknown>) === norm(h as Record<string, unknown>)),
            `${cardId} の ${JSON.stringify((h as Record<string, unknown>).kind)} エントリは手書きと一致`,
        )
    }
    assert(checkPacking(c.effect, r) === null, `${cardId} の敷き詰めが通る`)
    return r
}

// カードの効果文から指定したブロックを取り出し、本文（頭末の改行を除く）も返す
function blockOf(cardId: string, pick: (b: Block) => boolean): { block: Block; body: string } {
    const card = devCard(cardId)
    const b = splitBlocks(card.effect).blocks.find(pick)
    assert(b !== undefined, `${cardId} に指定した見出しのブロックがある`)
    const body = card.effect.slice(b!.body.start, b!.body.end).replace(/^\n+/, "").replace(/\n+$/, "")
    return { block: b!, body }
}

console.log("=== 前提: 単位G2 の規則が §4.5 の形（id・source・example）を持つ ===")
{
    const NEW_PERIOD = ["period.ownAttackStep", "period.opponentAttackStep", "period.bothAttackStep", "period.opponentTurn", "period.ownTurn"]
    const NEW_CONTINUOUS = ["continuous.auraAllBp", "continuous.auraPerSelfBp", "continuous.auraSelfCondBp", "continuous.constraintCantBlock", "continuous.constraintCantBlockLowerBp", "continuous.constraintCantAttack"]
    const NEW_EVENT = ["fe.ownFamilyAttackedOwnAttackStep", "fe.jugekiAttackedOwnAttackStep", "fe.keywordDealtLifeOwnAttackStep", "fe.opponentAttackedFilteredOppAttackStep", "fe.opponentExhausted", "fe.opponentExhaustedOppAttackStep", "fe.opponentExhaustedBothAttackStep", "fe.opponentExhaustedOppTurn", "fe.ownExhaustedByOpponent", "fe.selfExhaustedByOpponent", "fe.selfExhausted", "fe.opponentDrewByDeck", "fe.opponentDrew", "fe.opponentCombined", "fe.opponentAttackedFiltered", "fe.opponentMagicUsed", "fe.ownExhaustedFamilyExcludeSelf"]
    for (const id of NEW_PERIOD) {
        const r = PERIOD_HEADING_RULES.find((x) => x.id === id)
        assert(r !== undefined, `${id} が期間の見出しの表にある`)
        assert(r!.source.includes("機械集計"), `${id} に出典（手書きデータの機械集計）がある`)
        assert(devCard(r!.example.cardId).effect.includes(r!.example.text), `${id} の例の見出し行は ${r!.example.cardId} の効果文に載っている`)
    }
    for (const id of NEW_CONTINUOUS) {
        const r = CONTINUOUS_RULES.find((x) => x.id === id)
        assert(r !== undefined, `${id} が常在の効果の表にある`)
        assert(r!.source.includes("機械集計"), `${id} に出典（手書きデータの機械集計）がある`)
        assert(devCard(r!.example.cardId).effect.includes(r!.example.text), `${id} の例の本文は ${r!.example.cardId} の効果文に載っている`)
    }
    for (const id of NEW_EVENT) {
        const r = FIELD_EVENT_RULES.find((x) => x.id === id)
        assert(r !== undefined, `${id} が出来事の表にある`)
        assert(r!.source.includes("機械集計"), `${id} に出典（手書きデータの機械集計）がある`)
        assert(devCard(r!.example.cardId).effect.includes(r!.example.text), `${id} の例の本文は ${r!.example.cardId} の効果文に載っている`)
    }
    const n = NORMALIZE_RULES.find((x) => x.id === "return-deck-count-1")
    assert(n !== undefined && n.evidence.includes("bounce.ts:732"), "return-deck-count-1 にハンドラの既定値の出典がある")
}

console.log("=== 1. 期間の見出し×常時のBP+: aura に kinds.ts の表の期間が入る ===");
{
    // 『自分のアタックステップ』→ aura.phaseTurn {phase:"attack", turn:"own"}
    const r54 = compiledMatches("BS02-054", (e) => e.kind === "aura")
    assert(norm(r54.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "aura", levels: [1, 2], aura: { type: "bp", target: "ownAll", filter: { family: "道化" }, amount: 1000, phaseTurn: { phase: "attack", turn: "own" } } } as Record<string, unknown>), "BS02-054 は {kind:\"aura\"}＋phaseTurn {attack, own}")

    // 『相手のアタックステップ』→ {attack, opponent}（BS02-043）
    const r43 = compiledMatches("BS02-043", (e) => e.kind === "aura")
    assert(norm(r43.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "aura", levels: [2], aura: { type: "bp", target: "ownAll", filter: { color: "white" }, amount: 1000, phaseTurn: { phase: "attack", turn: "opponent" } } } as Record<string, unknown>), "BS02-043 は phaseTurn {attack, opponent}")

    // 『お互いのアタックステップ』→ {attack, both}（BS07-065）
    const r65 = compiledMatches("BS07-065", (e) => e.kind === "aura")
    assert(norm(r65.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "aura", levels: [2], aura: { type: "bp", target: "ownAll", filter: { family: "造兵", cost: { min: 3 } }, amount: 2000, phaseTurn: { phase: "attack", turn: "both" } } } as Record<string, unknown>), "BS07-065 は phaseTurn {attack, both}")

    // 『自分のターン』『相手のターン』→ ステップを絞らない aura.turn（BS10-079・BS10-090）
    const r79 = compiledMatches("BS10-079", (e) => e.kind === "aura")
    assert(norm(r79.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "aura", levels: [1, 2], aura: { type: "bp", target: "ownAll", amount: 1000, turn: "own" } } as Record<string, unknown>), "BS10-079 は aura.turn \"own\"（phaseTurn でない）")
    const r90 = compiledMatches("BS10-090", (e) => e.kind === "aura")
    assert(norm(r90.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "aura", levels: [1, 2], aura: { type: "bp", target: "ownAll", amount: 1000, turn: "opponent" } } as Record<string, unknown>), "BS10-090 は aura.turn \"opponent\"")

    // 見出しの文言 → 期間の対応は表に載っているものだけ
    assert(periodHeadingFor("自分のアタックステップ")?.id === "period.ownAttackStep", "『自分のアタックステップ』は期間の表にある")
    assert(periodHeadingFor("自分のメインステップ") === null, "『自分のメインステップ』は aura の実例が開発用に無いため規則なし")

    // 「アタックしている」を対象に取る形は手書きが期間を写さないため、当たらない（BS01-098）
    {
        const { block, body } = blockOf("BS01-098", (b) => b.heading === "自分のアタックステップ")
        assert(continuousForBlock(block, body) === null, "BS01-098 の「アタックしている」を対象に取る本文は常在の効果の規則に当たらない")
    }
}

console.log("=== 2. 見出しが Lv だけの常時のBP+: 手書きの aura の形になる ===");
{
    // 「[対象]すべてをBP+Nする。」→ target:"ownAll"＋filter（BS01-091）
    const r91 = compiledMatches("BS01-091", (e) => e.kind === "aura")
    assert(norm(r91.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "aura", levels: [2], aura: { type: "bp", target: "ownAll", filter: { color: "white" }, amount: 1000 } } as Record<string, unknown>), "BS01-091 は {kind:\"aura\", aura:{type:\"bp\", target:\"ownAll\", filter:{color:\"white\"}, amount:1000}}")

    // 「〜1体につき、このスピリットをBP+Nする。」→ target:"self"＋amountPer＋counter（BS01-072）
    const r72 = compiledMatches("BS01-072", (e) => e.kind === "aura")
    assert(norm(r72.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "aura", levels: [2, 3], aura: { type: "bp", target: "self", amountPer: 1000, counter: "ownReserve" } } as Record<string, unknown>), "BS01-072 は {type:\"bp\", target:\"self\", amountPer:1000, counter:\"ownReserve\"}")

    // 「〜の間、このスピリットをBP+Nする。」→ target:"self"＋condition（BS01-079）
    const r79 = compiledMatches("BS01-079", (e) => e.kind === "aura")
    assert(norm(r79.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "aura", levels: [1, 2], aura: { type: "bp", target: "self", amount: 1000, condition: { hasOwnColorSpirit: "green" } } } as Record<string, unknown>), "BS01-079 は {type:\"bp\", target:\"self\", amount:1000, condition:{hasOwnColorSpirit:\"green\"}}")

    // 読めない数え方・条件は読めなかった所に残る（値を推測して埋めない）
    const unreadable: [string, RegExp, string][] = [
        ["BS02-070", /kinds の規則なし/, "「カード名に「アルカナ」と入っているスピリット1体につき」の数え方（ownNameIncludes）は phrases/amount.ts に無い"],
        ["SD06-004", /kinds の規則なし/, "「自分のバーストをセットしている間」の条件（hasOwnBurstSet）は phrases/condition.ts に無い"],
    ]
    for (const [cardId, re, why] of unreadable) {
        const c = devCard(cardId)
        const r = compileCard({ cardId, type: c.type, effect: c.effect })
        assert(r.unparsed.some((u) => re.test(u.reason)), `${cardId} の${why}ため unparsed に残る`)
        assert(checkPacking(c.effect, r) === null, `${cardId} の敷き詰めが通る`)
    }
}

console.log("=== 3. 期間の見出し×「〜できない」: constraint（見出しの期間は写さない） ===");
{
    // 『相手のアタックステップ』×「このスピリットは、相手のスピリットをブロックできない。」
    const r3 = compiledMatches("BS01-003", (e) => e.kind === "constraint")
    assert(r3.entries.length === 1 && r3.unparsed.length === 0, "BS01-003 は1エントリ・読めなかった所なし")
    assert(norm(r3.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "constraint", levels: [1], constraint: { type: "cantBlock" } } as Record<string, unknown>), "BS01-003 は {kind:\"constraint\", constraint:{type:\"cantBlock\"}}（phase・turn を写さない）")

    // 「このスピリットよりBPが低いスピリットをブロックできない。」→ cantBlockLowerBp（BS01-012）
    const r12 = compiledMatches("BS01-012", (e) => e.kind === "constraint")
    assert(norm(r12.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "constraint", levels: [2], constraint: { type: "cantBlockLowerBp" } } as Record<string, unknown>), "BS01-012 は cantBlockLowerBp")

    // 「このスピリットはアタックできない。」→ cantAttack（『自分のアタックステップ』BS02-038・Lvだけ BS11-026）
    const r38 = compiledMatches("BS02-038", (e) => e.kind === "constraint")
    assert(norm(r38.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "constraint", levels: [1, 2], constraint: { type: "cantAttack" } } as Record<string, unknown>), "BS02-038 は cantAttack")
    compiledMatches("BS11-026", (e) => e.kind === "constraint")
}

console.log("=== 4. 「〜したとき、〜する」: fieldEvent（見出し×言い回しの組で外枠が決まる） ===");
{
    // 『自分のアタックステップ』×「【呪撃】を持つ自分のスピリットがアタックしたとき、」
    const r24 = compiledMatches("BS06-024", (e) => e.kind === "fieldEvent")
    assert(norm(r24.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "fieldEvent", event: "anySpiritAttacked", phase: "attack", turn: "own", ownOnly: true, subjectFilter: { keyword: "jugeki" }, levels: [2, 3], optional: false, action: { type: "removeCores", count: 1, target: "spread" } } as Record<string, unknown>), "BS06-024 は {event:\"anySpiritAttacked\", phase:\"attack\", turn:\"own\", ownOnly, subjectFilter:{keyword:\"jugeki\"}}")

    // 『相手のアタックステップ』×「相手のスピリットが疲労したとき、」→ phase・turn・subjectSide・selfMode
    const r28 = compiledMatches("SD01-028", (e) => e.kind === "fieldEvent")
    const fe28 = r28.entries.find((e) => (e.effect as Record<string, unknown>).kind === "fieldEvent")!
    assert(norm(fe28.effect as Record<string, unknown>) === norm({ kind: "fieldEvent", event: "anySpiritExhausted", phase: "attack", turn: "opponent", subjectSide: "opponent", selfMode: "source", levels: [2], optional: false, action: { type: "draw", count: 1 } } as Record<string, unknown>), "SD01-028 は {event:\"anySpiritExhausted\", phase:\"attack\", turn:\"opponent\", subjectSide:\"opponent\", selfMode:\"source\"}")

    // 見出しが Lv だけ×「相手がデッキからカードをドローしたとき、」→ opponentDrew（BS11-023）
    const r23 = compiledMatches("BS11-023", (e) => e.kind === "fieldEvent")
    assert(norm(r23.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "fieldEvent", event: "opponentDrew", levels: [1, 2, 3], optional: false, action: { type: "refresh", target: "self" } } as Record<string, unknown>), "BS11-023 は {event:\"opponentDrew\"}＋回復")

    // 【合体中】で見出しに Lv が無いブロック → levels:null＋whileCombined（BS12-053）
    const r53 = compiledMatches("BS12-053", (e) => e.kind === "fieldEvent")
    assert(norm(r53.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "fieldEvent", event: "opponentDrew", levels: null, whileCombined: true, optional: false, action: { type: "refresh", target: "self" } } as Record<string, unknown>), "BS12-053 は levels:null＋whileCombined")

    // 見出しが Lv だけ×「相手のスピリット/ブレイヴ/マジックの効果で自分のスピリットが疲労したとき、」
    {
        const c = devCard("BS12-062")
        const r = compileCard({ cardId: "BS12-062", type: c.type, effect: c.effect })
        assert(r.entries.length === 0 && r.unparsed.some((u) => u.reason.includes("出来事の本文の動詞が読めない")), "BS12-062 は外枠が読めても「疲労したスピリットのBP以下の…」の動詞が読めず unparsed")
        assert(checkPacking(c.effect, r) === null, "BS12-062 の敷き詰めが通る")
    }

    // 『相手のアタックステップ』×「相手のスピリットがアタックしたとき、」は手書きの phase・turn が割れるため規則なし
    {
        const { block, body } = blockOf("BS10-088", (b) => b.heading === "相手のアタックステップ")
        assert(fieldEventRuleHits(block, body).length === 0, "BS10-088 の「相手のスピリットがアタックしたとき、」は規則に当たらない（phase・turn の有無が手書きで割れる）")
    }
}

console.log("=== 5. デッキに戻す return の count:1 は省略に等しい（BS14-105） ===");
{
    // 手書きの {type:"return", to:"deckTop", count:1} は、コンパイラの count を書かない形と一致する
    const r = compiledMatches("BS14-105", (e) => e.kind === "burst")
    assert(norm(r.entries[0]!.effect as Record<string, unknown>) === norm({ kind: "burst", event: "ownLifeDamaged", action: { type: "return", to: "deckTop" }, thenPay: "flash" } as Record<string, unknown>), "BS14-105 は {type:\"return\", to:\"deckTop\"}（count:1 は normalize で省略に等しい）")
}

console.log("すべてのチェックに合格しました 🎉（part1161）")
