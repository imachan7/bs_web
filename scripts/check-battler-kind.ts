// 場の個体の種別（スピリット／アルティメット）を印刷種別で直接判定している所を落とす。
// 種別は instKind(inst)（shared/rules/level.ts）で聞く。C-8 profileAsGrant が
// その入口だけで置換を読むため。印刷種別そのものが正しい所は ALLOW に理由つきで残す。
import ts from "typescript"
import { relative } from "node:path"

const ALLOW: Record<string, string> = {
    "server/src/logic/state/ultimateZoneCheck.ts:checkUltimateZone": "テスト用の検査。置き場は印刷種別で決まり、スピリットとして扱われている間も動かない（part2059）",
    "server/src/logic/summonPlacement.ts:placeSummonedOnField": "召喚したカードの置き場（spirits／ultimates）は印刷種別で決める。扱いが変わっても置き場所は動かさない（#2125 C-8 注意2）",
}

const root = process.cwd()
const cfg = ts.getParsedCommandLineOfConfigFile("tsconfig.json", {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!
const program = ts.createProgram(cfg.fileNames, { ...cfg.options, noEmit: true })
const checker = program.getTypeChecker()

const isInstance = (n: ts.Expression): boolean => {
    const t = checker.getNonNullableType(checker.getTypeAtLocation(n))
    return t.getProperty("instanceId") !== undefined && t.getProperty("cardId") !== undefined && t.getProperty("cores") !== undefined
}
const instCardId = (n: ts.Node | undefined): boolean =>
    n !== undefined && ts.isPropertyAccessExpression(n) && n.name.text === "cardId" && isInstance(n.expression)
// getCard(個体.cardId) / card(個体.cardId)、またはそれを入れた変数
const instCard = (n: ts.Expression): boolean => {
    if (ts.isCallExpression(n)) return ts.isIdentifier(n.expression) && /^(getCard|card)$/.test(n.expression.text) && instCardId(n.arguments[0])
    if (!ts.isIdentifier(n)) return false
    const d = checker.getSymbolAtLocation(n)?.valueDeclaration
    return d !== undefined && ts.isVariableDeclaration(d) && d.initializer !== undefined && ts.isCallExpression(d.initializer) && instCard(d.initializer)
}
const functionName = (n: ts.Node): string => {
    for (let p: ts.Node | undefined = n; p; p = p.parent) {
        if (ts.isFunctionDeclaration(p) && p.name) return p.name.text
        if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) && p.initializer && ts.isArrowFunction(p.initializer)) return p.name.text
        if (ts.isMethodDeclaration(p) && p.name) return p.name.getText()
    }
    return "?"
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
        // 個体のカードの .type をスピリット／アルティメットと直接比べる所だけ落とす
        // （ネクサス／ブレイヴ／マジックとの比較は印刷種別そのものが正しいので対象外）
        if (ts.isBinaryExpression(n) && (n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken || n.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken)) {
            const sides = [n.left, n.right]
            const typeSide = sides.find((x) => ts.isPropertyAccessExpression(x) && x.name.text === "type" && instCard(x.expression))
            const litSide = sides.find((x) => ts.isStringLiteral(x) && (x.text === "spirit" || x.text === "ultimate"))
            if (typeSide !== undefined && litSide !== undefined && !(file === "shared/rules/targetFilter.ts" && functionName(n) === "battlerKind")) {
                report(n, "場の個体の種別を印刷種別で直接比べている")
            }
        }
        ts.forEachChild(n, visit)
    }
    visit(sf)
}
for (const k of Object.keys(ALLOW)) if (!used.has(k)) found.push(`${k}：もう当てはまらない例外が残っている（ALLOW から消す）`)
if (found.length > 0) {
    console.log(found.map((f) => `❌ ${f}`).join("\n"))
    console.log(`場の個体の種別は instKind(inst) で聞く（${found.length}件）`)
    process.exit(1)
}
console.log("✅ 場の個体の種別は instKind(inst) で聞いている")
