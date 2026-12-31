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
//   5. エンジン側で召喚の方式を分ける判定（神速・神速封印・アクセル・烈神速・
//      代替召喚・入れ替え召喚など）が、画面の使い方一覧（handUsage.ts）から
//      参照されているか。方式だけ増えて画面で選べない漏れを落とす（#1756）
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
// import 行だけの参照は入口とは言えないので除く（項目を外しても import が残ると検出できない）
const handUsageSource = readFileSync(join(ROOT, "shared/rules/handUsage.ts"), "utf8")
    .split("\n").filter((line) => !line.startsWith("import ")).map((line) => line.replace(/\/\/.*$/, "")).join("\n")
const engineSource = readTree(join(ROOT, "shared")) + readTree(join(ROOT, "server/src"))

const problems: string[] = []

function wordIn(source: string, word: string): boolean {
    return new RegExp(`\\b${word}\\b`).test(source)
}

// 既知の漏れ（理由と issue を必ず書く。直ったらここから消す。消し忘れると検査が落ちる）
const KNOWN_CLIENT_ACTION_GAPS: Record<string, string> = {
    handSwapWithField: "入れ替え（BS35-XX02）のクライアント入口が無い（#1718）",
    rebirthFlash: "フラッシュタイミングの《転醒》（BS52-034）のクライアント入口は転醒編の画面の段で追加する",
}
const KNOWN_CLIENT_FIELD_GAPS: Record<string, string> = {
    handCostIndices: "追加コストで払う手札は汎用選択UIで答え、サーバーがこの欄に載せて召喚をやり直す。クライアントが最初から送る経路は不要",
    braveFreeChoice: "無償合体召喚の使用確認の答えをクライアントが送らない（#1719）",
    sokuFreeChoice: "即時無償召喚の使用確認の答えをクライアントが送らない（#1719）",
    conditionExhaustSourceId: "発生源の選択は汎用選択UIで答え、サーバーがこの欄に載せて召喚をやり直す。クライアントが最初から送る経路は不要（#1687）",
    lifeTollPaid: "ライフ代価の確認は汎用選択UIで答え、サーバーがこの欄に載せて召喚をやり直す。クライアントが最初から送る経路は不要",
}
const KNOWN_AI_ACTION_GAPS: Record<string, string> = {
    useHandBurstEffect: "AIが手札バースト効果を列挙できない（#1718）",
    useHandAbility: "AIが手札起動を列挙できない（#1718）",
    handSwapWithField: "AIが入れ替えを列挙できない（#1718）",
    swapSoulCore: "AIがソウルコア手動交換を列挙できない（#1718）",
    setPayToNegate: "廃止予定の操作。AIが使う必要は無い",
    setOracleMode: "AIは常に自動で置くので、設定を変える必要は無い（GRANDWALKER.md §11）",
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
// cardPick = サーバーが「カードから選ぶ欄」に直して送る（server/src/logic/cardPickView.ts に参照が必須）
// internal = 再開用の内部情報で、回答UIには関係しない
type ChoiceFieldKind = "generic" | "client" | "cardPick" | "internal"
const CHOICE_FIELD_KINDS: Record<string, ChoiceFieldKind> = {
    pid: "client", recordScope: "internal", waitingEvent: "internal", effectId: "client", effectDefId: "client",
    burst: "client", flashEffect: "internal", confirmTargetInstanceId: "internal",
    sourceCardId: "client", effectSource: "client", kind: "client", prompt: "client",
    candidates: "client", options: "client", leadOptions: "client", optionCards: "cardPick", cardZone: "client", cardOwner: "generic",
    cardIndices: "client", cardIds: "client", orderPick: "client", keepZonePick: "generic", optional: "client",
    selectedCardIndices: "client", selectedIds: "client", counter: "client",
    skipLabel: "client", stepper: "client", resolveOnSkip: "internal",
    declineAction: "internal", lifeDamageReplace: "internal", confirm: "client",
    magicNegate: "generic", actionTaxNegate: "generic", handFreeSummon: "generic",
    trashFreeSummon: "generic", reviveNexusConfirm: "generic", revivePickMany: "generic",
    activateCostPick: "generic", reviveLifeDistribute: "generic", reviveCostPick: "generic", reviveDestination: "generic",
    bounceStayChoice: "generic", coreCapSoulPick: "generic", bounceRedirectChoice: "generic", bounceRedirectOrder: "generic", returnMoveOrder: "generic",
    reviveConfirm: "generic", meisaiPay: "client", effectCostPay: "client", flashTax: "generic",
    braveKeep: "client", braveKeepOrder: "generic", braveOverLimitDetach: "generic", braveBattleContinue: "generic",
    coreDestination: "generic", blockBattlePick: "generic", renjinSecondBlocker: "client",
    blockerDesignate: "client", blockExhaustPick: "generic", blockLifeSoulPick: "generic", blockDiscardPick: "generic", attackDiscardPick: "generic", summonConditionExhaustPick: "generic", summonLifeTollConfirm: "generic", summonTakeover: "generic",
    attackEffectsToll: "generic", fushiSummon: "generic", spiritMillFreeSummon: "generic", milledMagicFreeCast: "generic",
    triggerOrder: "client", extraStepChoice: "generic", distributeCores: "client",
    coreSpread: "client", provocationUse: "generic", deckMillNegate: "generic",
    magicSideChoice: "generic", magicRepeat: "generic", magicFreeChoice: "generic",
    magicEntryChoice: "generic", sokuFreeChoice: "generic", burstActivate: "generic", burstSetSummon: "generic",
    burstNegate: "generic", burstNegateChecked: "internal", burstThenPay: "client",
    revertTriggered: "internal", revertActivated: "internal", alreadyActivated: "internal", action: "internal",
    kagemusha: "internal", coreRemoveRedirect: "internal", targetProtect: "internal", zeroCounter: "internal", actorPid: "client", selfInstanceId: "client",
}

const cardPickSource = readFileSync(join(ROOT, "server/src/logic/cardPickView.ts"), "utf8")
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
    } else if (kind === "cardPick" && !wordIn(cardPickSource, field)) {
        problems.push(`PendingChoice: ${field} は「カードから選ぶ欄」に直す分類なのに cardPickView.ts に参照が無い`)
    }
}
for (const field of Object.keys(CHOICE_FIELD_KINDS)) {
    if (!choiceFields.includes(field)) problems.push(`PendingChoice: 分類表の ${field} が型定義に無い。表から消すこと`)
}

// 5. 召喚の方式（#1756）: 方式は shared/rules/summonModes.ts の一覧1か所で決まり、
// 画面はその一覧を回して項目を出す。支払いから方式を推し量る判定は禁止し、
// 一覧を通らない方式分岐（flashHandSummonKind の直接参照）は許可ファイル以外で落とす
const summonModesSource = readFileSync(join(ROOT, "shared/rules/summonModes.ts"), "utf8")
for (const banned of ["isSokuSummonPayment", "flashSummonThenEffectId"]) {
    if (wordIn(engineSource + clientSource, banned)) {
        problems.push(`召喚方式: 支払いから推し量る判定 ${banned} が残っている。mode で明示すること`)
    }
}
if (!wordIn(handUsageSource, "summonModesFor")) {
    problems.push("召喚方式: handUsage.ts が方式一覧（summonModesFor）を回していない。画面の項目が方式に追随しない")
}
const SUMMON_MODE_KINDS = ["normal", "soku", "soulSoku", "flashSummon", "resshinsoku", "soulCoreToTrash"]
for (const kind of SUMMON_MODE_KINDS) {
    if (!summonModesSource.includes(`kind: "${kind}"`)) {
        problems.push(`召喚方式: 方式 ${kind} が summonModes.ts の一覧に無い`)
    }
}
if (!summonModesSource.includes("alsoInMainReserveOnly")) {
    problems.push("召喚方式: メインで使える神速封印（alsoInMainReserveOnly）が方式一覧に無い")
}
// flashHandSummonKind を直接読んでよい場所（支払い制限・表示の計算用。方式の決定は summonModes.ts）
// 新しい場所で読み始めたらここに理由を書くか、方式一覧を通すこと
const FLASH_KIND_ALLOWED: Record<string, string> = {
    "shared/rules/flashSummon.ts": "判定そのものの定義",
    "shared/rules/summonModes.ts": "方式一覧の材料",
    "shared/rules/handUsage.ts": "支払えるフィールドコア数の表示計算",
    "server/src/logic/GameEngine.ts": "召喚解決の支払い計算",
    "server/src/logic/RuleValidator.ts": "支払い制限の検証",
    "public/src/ui/play.ts": "支払い画面の表示計算",
    "public/src/ui/paying.ts": "支払い画面の表示計算",
    "public/src/ui/payStages.ts": "支払い画面の表示計算",
    "public/src/ui/payInput.ts": "支払い画面の表示計算",
}
function checkFlashKindUse(dir: string, prefix: string): void {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        const rel = `${prefix}/${name}`
        if (statSync(path).isDirectory()) checkFlashKindUse(path, rel)
        else if (name.endsWith(".ts") && wordIn(readFileSync(path, "utf8"), "flashHandSummonKind") && !(rel in FLASH_KIND_ALLOWED)) {
            problems.push(`召喚方式: ${rel} が方式一覧を通らず flashHandSummonKind を直接読んでいる`)
        }
    }
}
checkFlashKindUse(join(ROOT, "shared"), "shared")
checkFlashKindUse(join(ROOT, "server/src"), "server/src")
checkFlashKindUse(join(ROOT, "public/src"), "public/src")

if (problems.length > 0) {
    console.error("UI経由で実行できない漏れの検査で落ちました:")
    for (const problem of problems) console.error(`  ❌ ${problem}`)
    process.exit(1)
}
console.log(`UI到達検査: GameAction ${actionTypes.length}種・任意欄 ${actionFields.length}件・PendingChoice ${choiceFields.length}欄・召喚方式 ${SUMMON_MODE_KINDS.length}種、既知リスト外の漏れなし`)
