// smoke パート1433（「書けないものが書けてしまう」軸の検査。burst event の part1432 の横展開）
// fieldEvent の event・内側判別子 type（constraint／globalConstraint／timedContent／playerRule）・
// CardPick の軸名と値を validate-cards が落とすことと、実誤記2件
// （BS33-049 pick.maxCost、BS21-042 pick.cost.in）の修正が効いていること
import { assert, getCard } from "./helpers"
import { validateCards } from "../validate-cards"
import { matchesPick } from "../../server/src/logic/actions/revealAction"

type Obj = Record<string, unknown>

// 効果データの中から条件に合うオブジェクトを1つ探す
function findObj(node: unknown, pred: (o: Obj) => boolean): Obj | undefined {
    if (Array.isArray(node)) {
        for (const x of node) {
            const hit = findObj(x, pred)
            if (hit) return hit
        }
        return undefined
    }
    if (node === null || typeof node !== "object") return undefined
    const obj = node as Obj
    if (pred(obj)) return obj
    for (const v of Object.values(obj)) {
        const hit = findObj(v, pred)
        if (hit) return hit
    }
    return undefined
}

function issuesOf(cardId: string, mutate: (effects: unknown) => void): string[] {
    const card = structuredClone(getCard(cardId))
    mutate(card.effects)
    return validateCards([card]).map((i) => i.message)
}

console.log("=== 1. BS33-049 戦国六武将バケルカッツェ: コスト6以下の黄だけが対象 ===")
{
    const card = getCard("BS33-049")
    assert(card.name === "戦国六武将バケルカッツェ", "049はバケルカッツェ")
    const action = findObj(card.effects, (o) => o.type === "moveCards")
    const pick = action?.pick as Parameters<typeof matchesPick>[1]
    assert(pick !== undefined && !("maxCost" in (pick as Obj)), "pick に未知の軸 maxCost が無い")
    const yellow6 = getCard("BS02-071") // 宝石の獣カーバルク（黄・コスト6・スピリット）
    const yellow7 = getCard("BS08-045") // 勇者フェニックスペンタン（黄・コスト7・スピリット）
    assert(yellow6.cost === 6 && yellow6.colors.includes("yellow"), "対照カード確認（黄コスト6）")
    assert(yellow7.cost === 7 && yellow7.colors.includes("yellow"), "対照カード確認（黄コスト7）")
    assert(matchesPick(yellow6.cardId, pick), "コスト6の黄スピリットは対象")
    assert(!matchesPick(yellow7.cardId, pick), "コスト7の黄スピリットは対象外")
    assert(validateCards([card]).length === 0, "実データは検査を通る")
}

console.log("=== 2. BS21-042 十剣聖ナラシンハ: コスト2のスピリットだけが対象 ===")
{
    const card = getCard("BS21-042")
    assert(card.name === "十剣聖ナラシンハ", "042はナラシンハ")
    const action = findObj(card.effects, (o) => o.type === "moveCards")
    const pick = action?.pick as Parameters<typeof matchesPick>[1]
    const cost2 = getCard("BS01-003") // テラノセイバー（コスト2・スピリット）
    const cost1 = getCard("BS01-002") // ロクケラトプス（コスト1・スピリット）
    assert(cost2.cost === 2 && cost2.type === "spirit", "対照カード確認（コスト2）")
    assert(cost1.cost === 1 && cost1.type === "spirit", "対照カード確認（コスト1）")
    assert(matchesPick(cost2.cardId, pick), "コスト2のスピリットは対象")
    assert(!matchesPick(cost1.cardId, pick), "コスト1のスピリットは対象外")
    assert(validateCards([card]).length === 0, "実データは検査を通る")
}

console.log("=== 3. validate-cards が誤記を落とす ===")
{
    // fieldEvent の event 誤記
    const fe = issuesOf("BS01-002", () => {})
    assert(fe.length === 0, "対照カードは検査を通る")
    const withFieldEvent = structuredClone(getCard("BS32-079"))
    const burst = findObj(withFieldEvent.effects, (o) => o.kind === "burst")
    assert(burst !== undefined, "burst エントリがある")
    // burst を fieldEvent に書き換えた誤記カードで event 検査を見る
    if (burst) {
        burst.kind = "fieldEvent"
        burst.event = "ownLifeDamagedd"
    }
    const feIssues = validateCards([withFieldEvent]).map((i) => i.message)
    assert(feIssues.some((m) => m.includes("ownLifeDamagedd")), `fieldEvent event の誤記を落とす（実際: ${feIssues.join(" / ")}）`)

    // CardPick の未知の軸・cost の未知の軸・列挙値の誤記
    const pickIssues = issuesOf("BS33-049", (effects) => {
        const action = findObj(effects, (o) => o.type === "moveCards")
        const pick = action?.pick as Obj
        pick.maxCost = 6
        pick.cost = { in: [6] }
        pick.color = "yello"
    })
    assert(pickIssues.some((m) => m.includes('"maxCost"')), `pick の未知の軸を落とす（実際: ${pickIssues.join(" / ")}）`)
    assert(pickIssues.some((m) => m.includes('cost に未知の軸 "in"')), "pick.cost の未知の軸を落とす")
    assert(pickIssues.some((m) => m.includes('"yello"')), "pick.color の誤記を落とす")
}

console.log("=== 4. 内側判別子 type の誤記を落とす ===")
{
    // 実データから各構造を持つカードを1枚ずつ借りて type だけ壊す
    const cases: { cardId: string; where: string; mutate: (effects: unknown) => boolean }[] = [
        {
            cardId: "BS10-X01", // kind:"constraint" constraint:{type:"coresProtected"}
            where: "constraint",
            mutate: (effects) => {
                const e = findObj(effects, (o) => o.kind === "constraint" && typeof o.constraint === "object")
                if (!e) return false
                ;(e.constraint as Obj).type = "coresProtecte"
                return true
            },
        },
        {
            cardId: "BS12-022", // kind:"globalConstraint"
            where: "globalConstraint",
            mutate: (effects) => {
                const e = findObj(effects, (o) => o.kind === "globalConstraint" && typeof o.constraint === "object")
                if (!e) return false
                ;(e.constraint as Obj).type = "coresProtecte"
                return true
            },
        },
        {
            cardId: "BS09-027", // timedEffect content に coresProtected
            where: "timedEffect.content",
            mutate: (effects) => {
                const a = findObj(effects, (o) => o.type === "timedEffect" && Array.isArray(o.content))
                if (!a) return false
                ;((a.content as Obj[])[0] as Obj).type = "coresProtecte"
                return true
            },
        },
    ]
    for (const c of cases) {
        assert(validateCards([getCard(c.cardId)]).length === 0, `${c.cardId} の実データは検査を通る`)
        let applied = false
        const issues = issuesOf(c.cardId, (effects) => {
            applied = c.mutate(effects)
        })
        assert(applied, `${c.cardId} に ${c.where} の構造がある`)
        assert(issues.some((m) => m.includes("coresProtecte")), `${c.where} の type 誤記を落とす（実際: ${issues.join(" / ")}）`)
    }

    // playerRule.rule の誤記（timedEffect content の playerRule を持つカードを探す）
    const ruleCard = ["BS05-076", "SD01-039"].find((id) => {
        try {
            return findObj(getCard(id).effects, (o) => o.type === "playerRule") !== undefined
        } catch {
            return false
        }
    })
    assert(ruleCard !== undefined, "playerRule を持つ対照カードがある")
    if (ruleCard) {
        assert(validateCards([getCard(ruleCard)]).length === 0, `${ruleCard} の実データは検査を通る`)
        const issues = issuesOf(ruleCard, (effects) => {
            const content = findObj(effects, (o) => o.type === "playerRule" && typeof o.rule === "object")
            if (content) (content.rule as Obj).type = "millCapp"
        })
        assert(issues.some((m) => m.includes("millCapp")), `playerRule.rule の type 誤記を落とす（実際: ${issues.join(" / ")}）`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1433）")
