// 場の個体が【キーワード】を持つかを、Lv を見ずに判定している所を落とす（validate:candidates の一部）。
// カードは Lv に関係なく持ち、場のスピリットは今の Lv で書かれているときだけ持つ（2026-12-25 ユーザー確認・Q20242・Q22494）。
// 場の個体は spiritHasKeyword / spiritHasKeywordOrLabel（付与も含む）か instHasStaticKeyword（印刷だけ）で聞く。
import ts from "typescript"
import { relative } from "node:path"

// 直接読んでよい所（`ファイル:関数` → 理由）
const ALLOW: Record<string, string> = {
    "server/src/logic/summon.ts:fireSummonSequence": "手札で使った【神速】の「この効果で召喚したとき」。場に出た後の Lv は関係ない",
    "server/src/logic/actions/fireEffect.ts:soryoIds": "【操霊】のエントリ id を集めるだけ。Lv は発揮する fireTrigger が見る",
    "server/src/logic/actions/fireEffect.ts:fireSoryoSelfHandler": "発揮は呼び出し側の Lv で決まっている（破壊時から呼ぶとコアが外れている）",
    "server/src/logic/actions/tegamoto.ts:doUse": "いま解決中の効果が【魔述】かを調べている。発揮できる Lv は起動のときに見た",
}

const LEVEL_WORDS = /effectActiveAtLevel|entryActive|effectActiveOnBoard|effectActiveOn|combinedBraveEntryOk|\.levels\b|\.\w+Levels\b/
const root = process.cwd()
const cfg = ts.getParsedCommandLineOfConfigFile("tsconfig.json", {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!
const program = ts.createProgram(cfg.fileNames, { ...cfg.options, noEmit: true })
const checker = program.getTypeChecker()

const isInstance = (n: ts.Expression): boolean => {
    const t = checker.getNonNullableType(checker.getTypeAtLocation(n))
    return t.getProperty("instanceId") !== undefined && t.getProperty("cardId") !== undefined && t.getProperty("cores") !== undefined
}
// `個体.cardId`
const instCardId = (n: ts.Node | undefined): boolean =>
    n !== undefined && ts.isPropertyAccessExpression(n) && n.name.text === "cardId" && isInstance(n.expression)
// `getCard(個体.cardId)`、またはそれを入れた変数
const instCard = (n: ts.Expression): boolean => {
    if (ts.isCallExpression(n)) return ts.isIdentifier(n.expression) && /^(getCard|card)$/.test(n.expression.text) && instCardId(n.arguments[0])
    if (!ts.isIdentifier(n)) return false
    const d = checker.getSymbolAtLocation(n)?.valueDeclaration
    return d !== undefined && ts.isVariableDeclaration(d) && d.initializer !== undefined && ts.isCallExpression(d.initializer) && instCard(d.initializer)
}
const instEffects = (n: ts.Expression): boolean => ts.isPropertyAccessExpression(n) && n.name.text === "effects" && instCard(n.expression)
const readsKeyword = (n: ts.Node): boolean => /\.kind === "keyword"|\.kind !== "keyword"|\.keyword (===|!==) /.test(n.getText())
const functionName = (n: ts.Node): string => {
    for (let p: ts.Node | undefined = n; p; p = p.parent) {
        if (ts.isFunctionDeclaration(p) && p.name) return p.name.text
        if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) && p.initializer && ts.isArrowFunction(p.initializer)) return p.name.text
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
        found.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}（${functionName(n)}）${what}`)
    }
    const visit = (n: ts.Node): void => {
        if (ts.isCallExpression(n)) {
            if (ts.isIdentifier(n.expression) && n.expression.text === "hasKeyword" && instCardId(n.arguments[0])) report(n, "hasKeyword に場の個体を渡している")
            const f = n.expression
            if (ts.isPropertyAccessExpression(f) && instEffects(f.expression) && n.arguments[0] && readsKeyword(n.arguments[0]) && !LEVEL_WORDS.test(n.arguments[0].getText()))
                report(n, "場の個体の効果からキーワードを直接読み、Lv を見ていない")
        }
        if (ts.isForOfStatement(n) && instEffects(n.expression) && readsKeyword(n.statement) && !LEVEL_WORDS.test(n.statement.getText()))
            report(n, "場の個体の効果からキーワードを直接読み、Lv を見ていない")
        ts.forEachChild(n, visit)
    }
    visit(sf)
}
for (const k of Object.keys(ALLOW)) if (!used.has(k)) found.push(`${k}：もう当てはまらない例外が残っている（ALLOW から消す）`)
if (found.length > 0) {
    console.log(found.map((f) => `❌ ${f}`).join("\n"))
    console.log("場のスピリットの「持つ」は spiritHasKeyword / spiritHasKeywordOrLabel / instHasStaticKeyword で聞く（Lv を必ず見る）")
    process.exit(1)
}
console.log("✅ 場の個体の「【X】を持つ」は、すべて Lv を見て判定している")
