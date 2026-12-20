// 「機能はあるのにUI経由で実行できない」漏れを機械で塞ぐ検査。
//
// 背景（2026-12-20、#1714・#1715〜#1719）: エンジンの部品を作ってテストが通ると
// 「対応済み」になり、クライアントの入口・回答UI・AIの列挙が無いまま残る漏れが
// 多数見つかった。表示の分かりにくさは機械で判定できないが、「入口が無い」は
// 型定義と送信箇所の突き合わせで検出できる。
//
// 見るもの:
//   1. GameAction の全種に、クライアントが送れる入口（public/src の送信箇所）があるか
//   2. GameAction の任意欄（oppReserveCores 等）に、クライアントが値を入れる経路があるか
//      （欄だけ足してUIが送らないと、選択が落ちて自動処理に置き換わる）
//   3. GameAction の全種に、AIが列挙できる経路（server/src/ai の生成箇所）があるか
//   4. PendingChoice の全欄が分類表にあるか。新しい欄は、回答UIの形
//      （汎用UIで答える／クライアントが欄を読んで答える／再開用の内部情報）を
//      理由と一緒に分類しないと落ちる。クライアントが読む分類の欄は、
//      public/src に参照が無いと落ちる
//
// 既知の漏れは理由付きの明示リストに載せて通す。リストに無い新規漏れで落ち、
// 漏れが直ってリストが古くなっても落ちる（基準を上げて吸収する形にしない）。
//
//   npm run audit:ui
// CI では validate:candidates に相乗りしている（workflow ファイルを触らずに回すため。
// CI に専用ステップを足したら相乗りは外す）。
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(__dirname, "..")

function readTree(dir: string): string {
    let out = ""
    for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) out += readTree(path)
        else if (name.endsWith(".ts") || name.endsWith(".svelte")) out += readFileSync(path, "utf8") + "\n"
    }
    return out
}

const clientSource = readTree(join(ROOT, "public/src"))
const aiSource = readTree(join(ROOT, "server/src/ai"))
const gameActionSource = readFileSync(join(ROOT, "server/src/types/gameAction.ts"), "utf8")
    .split("\n").map((line) => line.replace(/\/\/.*$/, "")).join("\n")
const choiceSource = readFileSync(join(ROOT, "server/src/types/choice.ts"), "utf8")

const problems: string[] = []

function wordIn(source: string, word: string): boolean {
    return new RegExp(`\\b${word}\\b`).test(source)
}

// 既知の漏れ（理由と issue を必ず書く。直ったらここから消す。消し忘れると検査が落ちる）
const KNOWN_CLIENT_ACTION_GAPS: Record<string, string> = {
    handSwapWithField: "入れ替え（BS35-XX02）のクライアント入口が無い（#1718）",
}
const KNOWN_CLIENT_FIELD_GAPS: Record<string, string> = {
    oppReserveCores: "相手リザーブ払い召喚の指定をクライアントが送らない（#1715）",
    extraDiscardHandIndices: "召喚追加コストの手札破棄を選べない既知の簡略化（#1719）",
    braveFreeChoice: "無償合体召喚の使用確認の答えをクライアントが送らない（#1719）",
    sokuFreeChoice: "即時無償召喚の使用確認の答えをクライアントが送らない（#1719）",
}
const KNOWN_AI_ACTION_GAPS: Record<string, string> = {
    resshinsokuSummon: "AIが烈神速を列挙できない（#1718）",
    useHandBurstEffect: "AIが手札バースト効果を列挙できない（#1718）",
    useHandAbility: "AIが手札起動を列挙できない（#1718）",
    handSwapWithField: "AIが入れ替えを列挙できない（#1718）",
    swapSoulCore: "AIがソウルコア手動交換を列挙できない（#1718）",
    detachBrave: "AIに分離の手が無い（#1716）",
    exchangeBrave: "AIに交換の手が無い（#1716）",
    swapImajinSlot: "AIに左右入れ替えの手が無い（#1716）",
    setPayToNegate: "廃止予定の操作。AIが使う必要は無い",
}

function checkGaps(label: string, names: string[], present: (name: string) => boolean, known: Record<string, string>): void {
    for (const name of names) {
        if (!present(name) && !(name in known)) {
            problems.push(`${label}: ${name} の経路が無い。UI/AIを足すか、理由と issue を書いて既知リストに載せること`)
        }
        if (present(name) && name in known) {
            problems.push(`${label}: ${name} はもう経路がある。既知リストから消すこと（古いリストで漏れを吸収しない）`)
        }
    }
    for (const name of Object.keys(known)) {
        if (!names.includes(name)) problems.push(`${label}: 既知リストの ${name} が型定義に無い。リストから消すこと`)
    }
}

// 1・3. GameAction の全種
const actionTypes = [...gameActionSource.matchAll(/type: "([a-zA-Z]+)"/g)].map((m) => m[1]!)
checkGaps("クライアント入口", actionTypes, (name) => clientSource.includes(`type: "${name}"`), KNOWN_CLIENT_ACTION_GAPS)
checkGaps("AI列挙", actionTypes, (name) => aiSource.includes(`type: "${name}"`), KNOWN_AI_ACTION_GAPS)

// 2. GameAction の任意欄（クライアントが値を入れる経路）
const actionFields = [...new Set([...gameActionSource.matchAll(/([a-zA-Z]+)\?:/g)].map((m) => m[1]!))]
checkGaps("クライアント欄", actionFields, (name) => wordIn(clientSource, name), KNOWN_CLIENT_FIELD_GAPS)

// 4. PendingChoice の全欄の分類
// generic = kind/prompt/candidates/options の汎用回答UIで答える（欄自体はクライアントが読まなくてよい）
// client  = クライアントが欄を読んで回答UIを変える（public/src に参照が必須）
// internal = 再開用の内部情報で、回答UIには関係しない
type ChoiceFieldKind = "generic" | "client" | "internal"
const CHOICE_FIELD_KINDS: Record<string, ChoiceFieldKind> = {
    pid: "client", recordScope: "internal", waitingEvent: "internal", effectId: "client",
    burst: "client", flashEffect: "internal", confirmTargetInstanceId: "internal",
    sourceCardId: "client", effectSource: "client", kind: "client", prompt: "client",
    candidates: "client", options: "client", cardZone: "client", cardOwner: "generic",
    cardIndices: "client", cardIds: "client", optional: "client",
    selectedCardIndices: "client", selectedIds: "client", counter: "client",
    skipLabel: "client", stepper: "client", resolveOnSkip: "internal",
    declineAction: "internal", lifeDamageReplace: "internal", confirm: "client",
    magicNegate: "client", actionTaxNegate: "generic", handFreeSummon: "client",
    trashFreeSummon: "client", reviveNexusConfirm: "client", revivePickMany: "client",
    activateCostPick: "generic", reviveCostPick: "generic", reviveDestination: "generic",
    bounceRedirectChoice: "generic", bounceRedirectOrder: "generic", returnMoveOrder: "generic",
    reviveConfirm: "generic", meisaiPay: "client", effectCostPay: "client",
    braveKeep: "client", braveKeepOrder: "generic", braveBattleContinue: "generic",
    coreDestination: "generic", blockBattlePick: "generic", renjinSecondBlocker: "client",
    blockerDesignate: "client", blockExhaustPick: "generic", blockLifeSoulPick: "generic",
    attackEffectsToll: "generic", fushiSummon: "generic", spiritMillFreeSummon: "generic",
    triggerOrder: "client", extraStepChoice: "generic", distributeCores: "client",
    coreSpread: "client", provocationUse: "generic", deckMillNegate: "generic",
    magicSideChoice: "generic", magicRepeat: "generic", magicFreeChoice: "generic",
    magicEntryChoice: "generic", sokuFreeChoice: "generic", burstActivate: "generic",
    burstNegate: "generic", burstNegateChecked: "internal", burstThenPay: "client",
    revertTriggered: "internal", revertActivated: "internal", action: "internal",
    kagemusha: "internal", actorPid: "client", selfInstanceId: "client",
}

const choiceBody = /export interface PendingChoice \{([\s\S]*?)\n\}/.exec(choiceSource)?.[1] ?? ""
const choiceFields: string[] = []
let depth = 0
for (const line of choiceBody.split("\n")) {
    if (depth === 0) {
        const m = /^    ([a-zA-Z]+)\??:/.exec(line)
        if (m) choiceFields.push(m[1]!)
    }
    depth += (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0)
}
if (choiceFields.length === 0) problems.push("PendingChoice の欄を読み取れなかった（型定義の形が変わった）")
for (const field of choiceFields) {
    const kind = CHOICE_FIELD_KINDS[field]
    if (!kind) {
        problems.push(`PendingChoice: 新しい欄 ${field} が未分類。回答UIの形を決めて分類表に足すこと（UIが無いまま欄だけ足さない）`)
    } else if (kind === "client" && !wordIn(clientSource, field)) {
        problems.push(`PendingChoice: ${field} はクライアントが読む分類なのに public/src に参照が無い`)
    }
}
for (const field of Object.keys(CHOICE_FIELD_KINDS)) {
    if (!choiceFields.includes(field)) problems.push(`PendingChoice: 分類表の ${field} が型定義に無い。表から消すこと`)
}

if (problems.length > 0) {
    console.error("UI経由で実行できない漏れの検査で落ちました:")
    for (const problem of problems) console.error(`  ❌ ${problem}`)
    process.exit(1)
}
console.log(`UI到達検査: GameAction ${actionTypes.length}種・任意欄 ${actionFields.length}件・PendingChoice ${choiceFields.length}欄、既知リスト外の漏れなし`)
