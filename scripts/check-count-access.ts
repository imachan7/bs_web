// PlayerState.count の直接読み書きを落とす（転醒編。docs/design/TENSEI.md §5）。
// 読むのは countOf(state, pid)、増やすのは addCount(state, pid, n, max?)（server/src/logic/count.ts）だけ。
// 将来「カウントをNとして扱う」（Q1336）を countOf に集約するため、ほかでの直接参照を許さない。
import ts from "typescript"
import { relative } from "node:path"

const ALLOW = new Set<string>([
    "server/src/logic/count.ts:countOf",
    "server/src/logic/count.ts:addCount",
    "server/src/logic/count.ts:spendCount",
])

const root = process.cwd()
const cfg = ts.getParsedCommandLineOfConfigFile("tsconfig.json", {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!
const program = ts.createProgram(cfg.fileNames, { ...cfg.options, noEmit: true })
const checker = program.getTypeChecker()

// PlayerState（deck・life・field・count を持つ。PlayerView は deckCount なので当たらない）。
// 点検用の盤面の指定（debugBoard.ts の DebugPlayer）も同じ名前の欄を持つので、対戦の状態だけにある turnVirtualInstances で見分ける
const isPlayerState = (t: ts.Type): boolean => {
    const nn = checker.getNonNullableType(t)
    return (
        nn.getProperty("life") !== undefined &&
        nn.getProperty("deck") !== undefined &&
        nn.getProperty("field") !== undefined &&
        nn.getProperty("count") !== undefined &&
        nn.getProperty("turnVirtualInstances") !== undefined
    )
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
        if (ALLOW.has(key)) return void used.add(key)
        found.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}（${functionName(n)}）${what}: ${n.getText().slice(0, 120)}`)
    }
    const visit = (n: ts.Node): void => {
        if (ts.isPropertyAccessExpression(n) && n.name.text === "count" && isPlayerState(checker.getTypeAtLocation(n.expression))) {
            report(n, "PlayerState.count を直接読み書きしている")
        }
        if (ts.isBindingElement(n) && ts.isObjectBindingPattern(n.parent)) {
            const propName = n.propertyName ? n.propertyName.getText() : n.name.getText()
            if (propName === "count" && isPlayerState(checker.getTypeAtLocation(n.parent))) {
                report(n, "PlayerState.count を分割代入で直接読んでいる")
            }
        }
        ts.forEachChild(n, visit)
    }
    visit(sf)
}
for (const k of ALLOW) if (!used.has(k)) found.push(`${k}：もう当てはまらない例外が残っている（ALLOW から消す）`)
if (found.length > 0) {
    console.log(found.map((f) => `❌ ${f}`).join("\n"))
    console.log(`PlayerState.count の読み書きは server/src/logic/count.ts の countOf / addCount に限る（${found.length}件）`)
    process.exit(1)
}
console.log("✅ PlayerState.count の読み書きは countOf / addCount だけ")
