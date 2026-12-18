// 足した引数のうち、どの呼び出しも渡していないものを出す（scripts/self-review.sh の検査 12）。
// 標準入力に unified diff を受け、足した行にかかる関数の省略できる引数（x?・既定値つき）と、
// 引数の型に書いた省略できる欄（opts?: { a?: … }）を、プロジェクト中の呼び出しで1回でも渡しているかで見る。
// 呼び出しは本番のコード（scripts/ 以外）だけを数える。呼び出しを数えられないもの（関数を値として渡す・スプレッドで渡す）は、渡していると見なす（誤検出を避ける側に倒す）
import ts from "typescript"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

const diff = readFileSync(0, "utf8")
const added = new Map<string, Set<number>>()
let file: string | null = null
let line = 0
for (const l of diff.split("\n")) {
    const f = /^\+\+\+ b\/(.+)$/.exec(l)?.[1]
    if (f !== undefined) {
        file = /\.ts$/.test(f) && !f.startsWith("scripts/smoke/") ? resolve(f) : null
        continue
    }
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l)
    if (h) {
        line = Number(h[1])
        continue
    }
    if (!file) continue
    if (l.startsWith("+")) {
        if (!added.has(file)) added.set(file, new Set())
        added.get(file)!.add(line)
        line++
    } else if (!l.startsWith("-")) line++
}
if (added.size === 0) process.exit(0)

const cfg = ts.getParsedCommandLineOfConfigFile(resolve("tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!
const host: ts.LanguageServiceHost = {
    getScriptFileNames: () => cfg.fileNames,
    getScriptVersion: () => "1",
    getScriptSnapshot: (f) => (ts.sys.fileExists(f) ? ts.ScriptSnapshot.fromString(ts.sys.readFile(f)!) : undefined),
    getCurrentDirectory: () => process.cwd(),
    getCompilationSettings: () => cfg.options,
    getDefaultLibFileName: ts.getDefaultLibFilePath,
    fileExists: ts.sys.fileExists,
    readFile: ts.sys.readFile,
}
const ls = ts.createLanguageService(host)
const program = ls.getProgram()!

type Fn = ts.FunctionDeclaration | ts.MethodDeclaration | ts.ArrowFunction | ts.FunctionExpression
function nameNodeOf(fn: Fn): ts.Node | undefined {
    if ((ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) && fn.name) return fn.name
    if (ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)) return fn.parent.name
    return undefined
}

// 呼び出しの引数を集める。数えられない参照が1つでもあれば null
function callArgs(fn: Fn): ts.NodeArray<ts.Expression>[] | null {
    const name = nameNodeOf(fn)
    if (!name) return null
    const sf = name.getSourceFile()
    const refs = ls.findReferences(sf.fileName, name.getStart()) ?? []
    const out: ts.NodeArray<ts.Expression>[] = []
    for (const r of refs)
        for (const e of r.references) {
            if (e.isDefinition) continue
            // テストからだけ渡す引数は本番では入らないので、テスト（scripts/）の呼び出しは数えない
            if (e.fileName.includes("/scripts/")) continue
            const rsf = program.getSourceFile(e.fileName)
            if (!rsf) continue
            let n: ts.Node | undefined = (ts as unknown as { getTouchingPropertyName(s: ts.SourceFile, p: number): ts.Node }).getTouchingPropertyName(rsf, e.textSpan.start)
            if (n && ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) n = n.parent
            if (!n || ts.isImportSpecifier(n.parent) || ts.isExportSpecifier(n.parent) || ts.isImportClause(n.parent) || ts.isTypeQueryNode(n.parent)) continue
            const p = n.parent
            if (p && ts.isCallExpression(p) && p.expression === n) {
                if (p.arguments.some((a) => ts.isSpreadElement(a))) return null
                out.push(p.arguments)
            } else return null
        }
    return out
}

// 欄 key を渡しうるか。オブジェクトのリテラル・条件式・undefined は中を見て、それ以外（変数など）は渡しうると見なす
function keyPassed(a: ts.Expression, key: string): boolean {
    if (ts.isParenthesizedExpression(a)) return keyPassed(a.expression, key)
    if (ts.isConditionalExpression(a)) return keyPassed(a.whenTrue, key) || keyPassed(a.whenFalse, key)
    if (ts.isIdentifier(a) && a.text === "undefined") return false
    if (ts.isObjectLiteralExpression(a)) return a.properties.some((q) => ts.isSpreadAssignment(q) || q.name?.getText() === key)
    return true
}

const findings: string[] = []
for (const [f, lines] of added) {
    const sf = program.getSourceFile(f)
    if (!sf) continue
    const visit = (n: ts.Node): void => {
        if (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) {
            const fn = n as Fn
            const touched = fn.parameters.some((p) => {
                const a = sf.getLineAndCharacterOfPosition(p.getStart()).line + 1
                const b = sf.getLineAndCharacterOfPosition(p.getEnd()).line + 1
                for (let i = a; i <= b; i++) if (lines.has(i)) return true
                return false
            })
            if (touched && fn.parameters.some((p) => p.questionToken || p.initializer || (p.type && ts.isTypeLiteralNode(p.type)))) {
                const calls = callArgs(fn)
                const label = `${f.replace(process.cwd() + "/", "")}:${sf.getLineAndCharacterOfPosition(fn.getStart()).line + 1} ${nameNodeOf(fn)?.getText() ?? "(無名)"}`
                if (calls !== null && calls.length > 0)
                    fn.parameters.forEach((p, i) => {
                        const pname = p.name.getText()
                        if ((p.questionToken || p.initializer) && !calls.some((args) => args.length > i))
                            findings.push(`${label}：引数 ${pname} をどの呼び出しも渡していない`)
                        if (p.type && ts.isTypeLiteralNode(p.type))
                            for (const m of p.type.members) {
                                if (!ts.isPropertySignature(m) || !m.questionToken) continue
                                const key = m.name.getText()
                                const passed = calls.some((args) => args[i] !== undefined && keyPassed(args[i], key))
                                if (!passed) findings.push(`${label}：${pname} の欄 ${key} をどの呼び出しも渡していない`)
                            }
                    })
            }
        }
        ts.forEachChild(n, visit)
    }
    visit(sf)
}
for (const x of findings) console.log(x)
