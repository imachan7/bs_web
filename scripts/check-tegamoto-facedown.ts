// 裏向き手元の見落とし（#2559）の再発防止。
// 1. 「fromTegamoto なら手元、そうでなければ手札」と番号で読む形は、裏向き手元の分岐が無いと
//    裏向き手元の番号を手札の番号として読み替えてしまう。裏向きが来ない経路は ALLOW に理由を書く。
// 2. 手元の枚数を matchesPick で数える式は shared/rules/cardPick.ts の countTegamotoCards に寄せる
//    （絞り込み無しのとき裏向きも数える Q650 の判定を1か所に置くため）。
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"

const ALLOW: Record<string, string> = {
    // 手札／手元にある間の起動効果。裏向き手元では使えない（Q653）ので裏向きの分岐は要らない
    "server/src/logic/handAbility.ts": "手元にある間の起動効果は裏向きでは使えない（Q653）",
    "server/src/logic/handAbilityGate.ts": "手元にある間の起動効果は裏向きでは使えない（Q653）",
}

const root = process.cwd()
const files: string[] = []
const walkDir = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name)
        if (e.isDirectory()) walkDir(p)
        else if (e.name.endsWith(".ts")) files.push(p)
    }
}
for (const dir of ["server/src", "shared", "public/src"]) walkDir(join(root, dir))

const problems: string[] = []
for (const file of files) {
    const rel = relative(root, file)
    const lines = readFileSync(file, "utf8").split("\n")
    lines.forEach((line, i) => {
        if (/fromTegamoto \?[^:]*\.tegamoto\[/.test(line) && !line.includes("fromTegamotoFaceDown") && ALLOW[rel] === undefined) {
            problems.push(`${rel}:${i + 1} 裏向き手元の分岐が無い手元／手札の読み分け: ${line.trim()}`)
        }
        if (rel !== "shared/rules/cardPick.ts" && /\.tegamoto\.filter\(\(id\) => matchesPick/.test(line) && line.includes(".length")) {
            problems.push(`${rel}:${i + 1} 手元の枚数は countTegamotoCards で数える: ${line.trim()}`)
        }
    })
}

if (problems.length > 0) {
    console.error("裏向き手元の見落としチェックに失敗しました:")
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
}
console.log("裏向き手元の見落としチェック OK")
