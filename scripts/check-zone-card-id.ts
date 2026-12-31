// 場の外の置き場（手札・デッキ・トラッシュ・手元・除外・煌臨元・下のカード・バースト）へ
// 場の個体（CardInstance）の .cardId をそのまま積む・番号で探す所を落とす（docs/design/TENSEI.md §2）。
// 場の外の置き場には必ず表の番号（shared/rules/cardFace.ts の zoneCardId(inst)）を使う。
// 例外は ALLOW に理由つきで残し、当てはまらなくなった例外が残っていたら落とす。
import ts from "typescript"
import { relative } from "node:path"

const t0 = Date.now()
const ALLOW: Record<string, string> = {}

const ZONE_ARRAYS = new Set([
    "hand",
    "deck",
    "trashCards",
    "excludedCards",
    "tegamoto",
    "tegamotoFaceDown",
    "kimeraCards",
    "kourinOrigins",
    "underCards",
])
const WRITE_METHODS = new Set(["push", "unshift", "splice"])
const SEARCH_METHODS = new Set(["indexOf", "lastIndexOf", "includes"])
const CALLBACK_SEARCH_METHODS = new Set(["findIndex", "some", "find", "filter"])
const ZONE_HELPERS = new Set([
    "returnCardsToDeckWithOrder",
    "placeCardsExcludedByDestroyedVanished",
    "pushDeckBottomWithTegamotoOffer",
])

const root = process.cwd()
const cfg = ts.getParsedCommandLineOfConfigFile("tsconfig.json", {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!
const program = ts.createProgram(cfg.fileNames, { ...cfg.options, noEmit: true })
const checker = program.getTypeChecker()

const isInstance = (n: ts.Expression): boolean => {
    const t = checker.getNonNullableType(checker.getTypeAtLocation(n))
    return t.getProperty("instanceId") !== undefined && t.getProperty("cardId") !== undefined && t.getProperty("cores") !== undefined
}

const isPlayerOrInstance = (n: ts.Expression): boolean => {
    const t = checker.getNonNullableType(checker.getTypeAtLocation(n))
    const isPlayer = t.getProperty("hand") !== undefined && t.getProperty("deck") !== undefined && t.getProperty("trashCards") !== undefined
    return isPlayer || isInstance(n)
}

const unwrap = (n: ts.Expression): ts.Expression => {
    while (ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isAsExpression(n)) n = n.expression
    return n
}

const isRawInstanceCardId = (expr: ts.Expression, depth = 0): boolean => {
    const n = unwrap(expr)
    if (ts.isPropertyAccessExpression(n) && n.name.text === "cardId" && isInstance(n.expression)) return true
    if (ts.isArrayLiteralExpression(n)) {
        return n.elements.some((el) => (ts.isSpreadElement(el) ? isRawInstanceCardId(el.expression, depth + 1) : isRawInstanceCardId(el, depth + 1)))
    }
    if (ts.isBinaryExpression(n) && (n.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || n.operatorToken.kind === ts.SyntaxKind.BarBarToken)) {
        return isRawInstanceCardId(n.left, depth + 1) || isRawInstanceCardId(n.right, depth + 1)
    }
    if (ts.isConditionalExpression(n)) {
        return isRawInstanceCardId(n.whenTrue, depth + 1) || isRawInstanceCardId(n.whenFalse, depth + 1)
    }
    if (depth < 3 && ts.isIdentifier(n)) {
        const d = checker.getSymbolAtLocation(n)?.valueDeclaration
        if (d !== undefined && ts.isVariableDeclaration(d) && d.initializer !== undefined) {
            return isRawInstanceCardId(d.initializer, depth + 1)
        }
    }
    return false
}

const callbackComparesRawCardId = (fn: ts.Expression): boolean => {
    if (!ts.isArrowFunction(fn) && !ts.isFunctionExpression(fn)) return false
    let hit = false
    const walk = (n: ts.Node): void => {
        if (hit) return
        if (
            ts.isBinaryExpression(n) &&
            (n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken || n.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken)
        ) {
            if (isRawInstanceCardId(n.left) || isRawInstanceCardId(n.right)) {
                hit = true
                return
            }
        }
        ts.forEachChild(n, walk)
    }
    walk(fn.body)
    return hit
}

const functionName = (n: ts.Node): string => {
    for (let p: ts.Node | undefined = n; p; p = p.parent) {
        if (ts.isFunctionDeclaration(p) && p.name) return p.name.text
        if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) && p.initializer && (ts.isArrowFunction(p.initializer) || ts.isFunctionExpression(p.initializer))) return p.name.text
        if (ts.isMethodDeclaration(p) && p.name) return p.name.getText()
    }
    return "?"
}

const isZoneArrayAccess = (n: ts.Expression): string | null => {
    const u = unwrap(n)
    if (ts.isPropertyAccessExpression(u) && ZONE_ARRAYS.has(u.name.text) && isPlayerOrInstance(u.expression)) return u.name.text
    return null
}

const found: string[] = []
const used = new Set<string>()
for (const sf of program.getSourceFiles()) {
    const file = relative(root, sf.fileName)
    if (!/^(shared|server\/src|public\/src)\//.test(file)) continue
    const report = (n: ts.Node, what: string): void => {
        const key = `${file}:${functionName(n)}`
        if (ALLOW[key] !== undefined) return void used.add(key)
        found.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}（${functionName(n)}）${what}: ${n.getText().slice(0, 120)}`)
    }
    const visit = (n: ts.Node): void => {
        if (ts.isCallExpression(n)) {
            const callee = n.expression
            if (ts.isPropertyAccessExpression(callee)) {
                const zone = isZoneArrayAccess(callee.expression)
                const method = callee.name.text
                if (zone !== null) {
                    if (WRITE_METHODS.has(method)) {
                        const args = method === "splice" ? n.arguments.slice(2) : [...n.arguments]
                        if (args.some((a) => isRawInstanceCardId(a))) {
                            report(n, `場の外（${zone}.${method}）に CardInstance.cardId をそのまま積んでいる`)
                        }
                    } else if (SEARCH_METHODS.has(method)) {
                        if (n.arguments[0] !== undefined && isRawInstanceCardId(n.arguments[0])) {
                            report(n, `場の外（${zone}.${method}）を CardInstance.cardId でそのまま探している`)
                        }
                    } else if (CALLBACK_SEARCH_METHODS.has(method)) {
                        if (n.arguments[0] !== undefined && callbackComparesRawCardId(n.arguments[0])) {
                            report(n, `場の外（${zone}.${method}）を CardInstance.cardId と直接比べている`)
                        }
                    }
                }
            } else if (ts.isIdentifier(callee) && ZONE_HELPERS.has(callee.text)) {
                if (n.arguments.some((a) => isRawInstanceCardId(a))) {
                    report(n, `場の外へ移す共通処理（${callee.text}）に CardInstance.cardId をそのまま渡している`)
                }
            }
        } else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
            const lhs = unwrap(n.left)
            if (ts.isPropertyAccessExpression(lhs) && isPlayerOrInstance(lhs.expression)) {
                if (lhs.name.text === "burst" && isRawInstanceCardId(n.right)) {
                    report(n, "場の外（burst）に CardInstance.cardId をそのまま入れている")
                } else if (ZONE_ARRAYS.has(lhs.name.text) && isRawInstanceCardId(n.right)) {
                    report(n, `場の外（${lhs.name.text}）に CardInstance.cardId をそのまま入れている`)
                }
            }
        }
        ts.forEachChild(n, visit)
    }
    visit(sf)
}
for (const k of Object.keys(ALLOW)) if (!used.has(k)) found.push(`${k}：もう当てはまらない例外が残っている（ALLOW から消す）`)
const sec = ((Date.now() - t0) / 1000).toFixed(1)
if (found.length > 0) {
    console.log(found.map((f) => `❌ ${f}`).join("\n"))
    console.log(`場の外の置き場には zoneCardId(inst) を使う（${found.length}件、${sec}秒）`)
    process.exit(1)
}
console.log(`✅ 場の外の置き場に CardInstance.cardId を直書きしている所はない（${sec}秒）`)
