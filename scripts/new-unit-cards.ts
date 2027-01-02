// 単位で実装するカードを、取り込み用データ（data/staging。fetch_wiki_cards.py が Wiki から読んだもの）から作る。
// 実装役（LLM）は effects だけを書き、効果以外の値には触らない（2026-12-16 ユーザー決定。
// 手で写すとシンボル等を取り違える。#1346 の SD03-011）。照らすのは check-staging-fields.ts（validate:cards）。
//
// 使い方: npx tsx scripts/new-unit-cards.ts <出力ファイル（data/cards/X.json）> <cardId>...
// 出力ファイルが既にあれば、その末尾に足す。どこかの data/cards に既にあるカードと、
// ほかのブランチ（手元・リモート）で作業中のカードは作らない（12-30：検査待ちの PR に入っていた BS51-084 を二重に割り当てた）。
//
// 召喚条件・合体条件・【タイプ】・【チーム】は、よくある形だけ構造化して入れる。
// それ以外の形は文章（summonConditionText／braveConditionText）だけ残して名前を出すので、実装役が書く
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"
import { loadAllCards } from "../data/loadCards"
import { stagingEntries } from "./check-staging-fields"
import { COLOR_OF, nexusBraveConditionOf } from "./nexusBraveCondition"

const [out, ...ids] = process.argv.slice(2)
if (!out || ids.length === 0) {
    console.log("使い方: npx tsx scripts/new-unit-cards.ts data/cards/X.json <cardId>...")
    process.exit(1)
}

// 直近に動いた80本だけを見る（古いブランチまで見ると遅い）
function cardsInOtherBranches(targets: string[]): Map<string, string> {
    const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf-8" }).split("\n").filter(Boolean)
    try {
        git("fetch", "-q", "origin")
    } catch {
        // オフライン環境（検証コマンド経由など）では手元の refs だけで調べる
    }
    const found = new Map<string, string>()
    const patterns = targets.flatMap((id) => ["-e", `"cardId": "${id}"`])
    for (const ref of git("for-each-ref", "--sort=-committerdate", "--count=80", "--format=%(refname:short)", "refs/heads", "refs/remotes/origin")) {
        let hits: string[]
        try {
            hits = git("grep", "-hoF", ...patterns, ref, "--", "data/cards")
        } catch (e) {
            if ((e as { status?: number }).status === 1) continue // git grep は1件も無いと1で終わる
            throw e
        }
        for (const id of targets) if (!found.has(id) && hits.some((h) => h.includes(`"${id}"`))) found.set(id, ref)
    }
    return found
}

const existing = new Set(loadAllCards().map((c) => c.cardId))
const checkTargets = ids.flatMap((id) => [id, `${id}_B`])
const inOtherBranch = cardsInOtherBranches(checkTargets)
const staging = stagingEntries()
const errors: string[] = []
const leftForImplementer: string[] = []
const made: Record<string, unknown>[] = []

function buildCard(cardId: string, raw: Record<string, unknown>): Record<string, unknown> {
    const card: Record<string, unknown> = { ...raw, cardId }
    const effect = String(card.effect ?? "")

    const summonText = card.summonConditionText
    if (typeof summonText === "string") {
        const life = summonText.match(/^自分のライフ(\d+)以下$/)
        if (life) card.summonCondition = { count: "ownLife", atMost: Number(life[1]) }
        else leftForImplementer.push(`${cardId}: 召喚条件「${summonText}」`)
    }
    if (card.type === "brave") {
        const condOf = (label: string): unknown => {
            const text = effect.match(new RegExp(`^${label}合体条件[：:](.*)$`, "m"))?.[1]?.trim()
            const norm = text?.normalize("NFKC")
            const minCost = norm?.match(/^コスト(\d+)以上$/)
            if (minCost) return { minCost: Number(minCost[1]) }
            const only = norm?.match(/^(赤|紫|緑|白|黄|青)1色(?:&コスト(\d+)以上)?$/)
            if (only) {
                return { onlyColor: COLOR_OF[only[1]!], ...(only[2] !== undefined ? { minCost: Number(only[2]) } : {}) }
            }
            leftForImplementer.push(`${cardId}: ${label}合体条件「${text ?? "（文が見つからない）"}」`)
            return undefined
        }
        // 創界神ネクサスとの合体条件があるのは神話ブレイヴ（Q29236：系統「神話」では決めない）
        const nexusText = card.nexusBraveConditionText
        const both = /^左右合体条件/m.test(effect)
        if (both || /^右合体条件/m.test(effect)) {
            card.braveKind = "imajin"
            card.braveSlots = both ? { left: condOf("左右"), right: condOf("左右") } : { left: condOf("左"), right: condOf("右") }
        } else {
            card.braveKind = typeof nexusText === "string" ? "saga" : "normal"
            card.braveCondition = condOf("")
            if (typeof nexusText === "string") card.nexusBraveCondition = nexusBraveConditionOf(nexusText)
        }
    }
    if (card.type === "nexus") {
        // 種類はここで1回だけ決めてデータに書く（実行時に系統から推し量らない）
        const grandwalker = (card.family as string[]).includes("創界神")
        const creationStone = (card.family as string[]).includes("創界石")
        card.nexusKind = grandwalker ? "grandwalker" : creationStone ? "creationStone" : "normal"
        if (grandwalker) {
            const limit = effect.normalize("NFKC").match(/コアは最大(\d+)個/)
            card.coreLimit = limit ? Number(limit[1]) : null
            leftForImplementer.push(`${cardId}: oracle「${effect.match(/^《神託》.*$/m)?.[0] ?? "（文が見つからない）"}」`)
        } else if (creationStone) {
            leftForImplementer.push(`${cardId}: unseal「${effect.match(/^《解封》.*$/m)?.[0] ?? "（文が見つからない）"}」`)
        }
    }
    const listOf = (label: string) => [...effect.matchAll(new RegExp(`【${label}：([^】]+)】`, "g"))].flatMap((m) => m[1]!.split("/"))
    const types = listOf("タイプ")
    if (types.length > 0) card.typeTags = [...new Set(types)]
    const teams = listOf("チーム")
    if (teams.length > 0) card.team = [...new Set(teams)]

    card.effects = []
    return card
}

const findComplete = (key: string) => (staging.get(key) ?? []).find((e) => typeof e.card.type === "string")

for (const id of ids) {
    if (existing.has(id) || existing.has(`${id}_B`)) {
        errors.push(`${id}: data/cards に既にある`)
        continue
    }
    const branch = inOtherBranch.get(id) ?? inOtherBranch.get(`${id}_B`)
    if (branch !== undefined) {
        errors.push(`${id}: ブランチ ${branch} で作業中`)
        continue
    }
    // type を持たない（効果文だけの）エントリは使わない
    const entry = findComplete(id)
    if (entry) {
        made.push(buildCard(id, entry.card))
        continue
    }
    // 両面カード：staging の「(A)」「(B)」の2行から、表（番号そのまま）と裏（番号に _B）の2枚を作る（TENSEI.md §2）
    const entryA = findComplete(`${id}(A)`)
    const entryB = findComplete(`${id}(B)`)
    if (entryA && entryB) {
        const backId = `${id}_B`
        const front = buildCard(id, entryA.card)
        front.face = "front"
        front.backFace = backId
        const frontEffect = String(front.effect ?? "")
        const rebirthLines = frontEffect.match(/^.*《[^》]*転醒[^》]*》.*$/gm)
        leftForImplementer.push(`${id}: rebirth「${rebirthLines?.join(" / ") ?? "（文が見つからない）"}」`)

        const back = buildCard(backId, entryB.card)
        back.face = "back"
        back.frontFace = id
        const countMatch = String(back.effect ?? "").normalize("NFKC").match(/カウント\+(\d+)/)
        back.countOnFlip = countMatch ? Number(countMatch[1]) : 1
        back.reduction = []

        made.push(front, back)
        continue
    }
    errors.push(`${id}: 取り込み用データに値の揃ったエントリが無い（fetch_wiki_cards.py で取り込む）`)
}

if (errors.length > 0) {
    console.log(`❌ 作れなかったカード（出力していない）:\n  ${errors.join("\n  ")}`)
    process.exit(1)
}
const outPath = path.resolve(out)
const before = fs.existsSync(outPath) ? (JSON.parse(fs.readFileSync(outPath, "utf-8")) as unknown[]) : []
fs.writeFileSync(outPath, `${JSON.stringify([...before, ...made], null, 2)}\n`, "utf-8")
console.log(`✅ ${made.length}枚を ${out} に書いた（effects は空。効果は実装役が書く）`)
if (leftForImplementer.length > 0) console.log(`構造化していない条件（実装役が書く）:\n  ${leftForImplementer.join("\n  ")}`)
