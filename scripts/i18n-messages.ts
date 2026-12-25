// サーバーと共有ルールが作る日本語の文を、型（「{0}は{1}を召喚した。」）にして集める（docs/design/LOCALIZATION.md §4）。
// 集めるのは、ログ・選択の案内・断る理由・ボタンの文字になる所だけ。比べるためだけの文字は集めない
import * as fs from "node:fs"
import * as path from "node:path"
import ts from "typescript"
import { loadAllCards } from "../data/loadCards"
import { effectSections, isEffectHeadingLine } from "../shared/rules/effectSections"

const ROOT = path.resolve(__dirname, "..")
const JAPANESE = /[ぁ-んァ-ヶ一-龠]/
// 画面に出ない所へ渡る文字：比べる・探す・開発中の例外や警告
const NOT_SHOWN_CALLS = new Set(["includes", "startsWith", "endsWith", "indexOf", "split", "test", "match", "has", "get", "delete", "Error", "warn", "error", "unknownCondition", "assert", "unreachable"])

const sources = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(path.join(dir, e.name)) : e.name.endsWith(".ts") ? [path.join(dir, e.name)] : []))

function templateOf(node: ts.Node): string | null {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
    if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join("")
    return null
}

function reachesScreen(node: ts.Node, source: ts.SourceFile): boolean {
    for (let child = node, parent = node.parent; parent; child = parent, parent = parent.parent) {
        if ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && child !== parent.expression) {
            if (NOT_SHOWN_CALLS.has(parent.expression.getText(source).split(".").pop()!)) return false
        }
        if (ts.isBinaryExpression(parent) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(parent.operatorToken.kind)) return false
        if (ts.isCaseClause(parent) && child === parent.expression) return false
        if (ts.isLiteralTypeNode(parent) || ts.isImportDeclaration(parent)) return false
        if (ts.isStatement(parent)) return true
    }
    return true
}

// カードのデータに書いた選択肢・案内の文
function cardMessages(node: unknown, found: Set<string>): void {
    if (typeof node !== "object" || node === null) return
    for (const [key, value] of Object.entries(node)) {
        if (typeof value === "string") {
            if (["label", "skipLabel", "prompt"].includes(key) && JAPANESE.test(value)) found.add(value)
        } else cardMessages(value, found)
    }
}

// コードの中で継ぎ足して作るため、1つの文字列としては拾えない部品（scripts/i18n-coverage.ts が見つけた残りから足す）
const PIECES = [
    "疲労付与", "破壊効果", "手札戻し", "対象を選んでください", "破壊するスピリットを選んでください", "あと{0}体", "あと{0}体まで", "選んだものをもう一度押すと外れます", "{0}はバーストとして{1}を召喚した。",
    "効果すべてを失い", "新たに得ることもない", "ブロックができない",
    "{0}の【{1}】", "このバトルの間{0}", "このターンの間{0}", "このターン1回だけ{0}", "条件に合う相手のスピリット", "相手のスピリット", "アタックとブロック", "―――― ターン{0}：{1}のターン ――――", "疲労させるスピリット", "召喚時",
]

const SHARED_ROOT_FILES = ["block.ts", "cost.ts", "handBurstEffect.ts", "magicCondition.ts", "magicTiming.ts", "rules.ts", "summon.ts", "summonPayOff.ts"]

export function collectMessages(): string[] {
    const found = new Set<string>(PIECES)
    const files = [
        ...sources(path.join(ROOT, "server/src/logic")),
        ...sources(path.join(ROOT, "shared/rules")),
        ...SHARED_ROOT_FILES.map((f) => path.join(ROOT, "shared", f)).filter((f) => fs.existsSync(f)),
    ].sort()
    for (const file of files) {
        const source = ts.createSourceFile(file, fs.readFileSync(file, "utf-8"), ts.ScriptTarget.Latest, true)
        const visit = (node: ts.Node): void => {
            const template = templateOf(node)
            if (template !== null && JAPANESE.test(template) && reachesScreen(node, source)) found.add(template)
            ts.forEachChild(node, visit)
        }
        visit(source)
    }
    for (const card of loadAllCards()) {
        cardMessages(card.effects, found)
        for (const sec of effectSections(card.effect)) {
            for (const line of sec) {
                if (!isEffectHeadingLine(line)) continue
                for (const m of line.matchAll(/『[^』]+』/g)) found.add(m[0])
            }
        }
    }
    return [...found]
}
