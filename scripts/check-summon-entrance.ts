// 場に出す個体を作る・置く箇所が、置くコアを聞く共通入口（askSummonCores）を通っているかを落とす。
// 経路ごとに聞く／聞かないが割れていた（#2358。直接合体・バーストネクサス等）ため、
// 新しい生成・配置箇所は、同じ関数で askSummonCores を呼ぶか、ALLOW に理由を書かないと通らない。
// 塞げない範囲：ALLOW 内の経路が全条件で本当に聞くか（条件分岐の聞き漏れ）とクライアント側の自動送信は場面テストで見る。
import ts from "typescript"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"

const ALLOW: Record<string, string> = {
    // プレイヤー操作。置くコアはクライアントの支払いシートが先に選び、cores/level/paySources で送る
    "server/src/logic/GameEngine.ts:doSummon": "通常召喚。クライアントの支払いシートが置くコアを選ぶ（直接合体時の Lv 選択スキップは #2359）",
    "server/src/logic/GameEngine.ts:placeSummonedSpirit": "通常召喚の配置部。置くコアは doSummon の支払いシートで選択済み",
    "server/src/logic/trashSummon.ts:doTrashSummon": "トラッシュからの通常召喚。クライアントの支払いシートが置くコアを選ぶ",
    "server/src/logic/setNexus.ts:doSetNexus": "通常配置。クライアントの支払いシートが置くコアを選ぶ",
    // 召喚でない（新規に置くコアがない。合体・分離・領域移動・同一個体の扱い変更）
    "server/src/logic/braveOperations.ts:doCombineBrave": "場のブレイヴの合体。ブレイヴ上のコアはホストへ移る",
    "server/src/logic/braveOperations.ts:doExchangeBrave": "ブレイヴの付け替え。新規に置くコアはない",
    "server/src/logic/PhaseManager.ts:applyAttackStepNexusAsSpirit": "ネクサスのスピリット化。同一個体の領域移動でコアは既存のまま",
    "server/src/logic/PhaseManager.ts:revertAttackStepNexusAsSpirit": "スピリット化の解除。同一個体の領域移動",
    "server/src/logic/PhaseManager.ts:resetPerTurnPlayerState": "ターン開始時の戻し。同一個体の領域移動",
    "server/src/logic/actions/braveActions.ts:attachImajinSlotInternalHandler": "異魔神ブレイヴの左右選択からの合体。召喚側で聞き済み",
    "server/src/logic/actions/braveActions.ts:attachOne": "場のブレイヴの合体。新規に置くコアはない",
    "server/src/logic/actions/braveActions.ts:combineOwnBraveHandler": "場のブレイヴの合体。新規に置くコアはない",
    "server/src/logic/actions/braveActions.ts:detachBraveHandler": "ブレイヴの分離。コア不要（BRAVE.md §12.5）",
    "server/src/logic/actions/braveActions.ts:executeFollowBraveOnChoshinka": "【超進化】に追随する合体済みブレイヴの付け替え。新規に置くコアはない",
    "server/src/logic/actions/braveActions.ts:refreshSelfBraveThenCombineHandler": "場のブレイヴの回復＋合体。新規に置くコアはない",
    "server/src/logic/actions/braveActions.ts:swapCombinedHostHandler": "合体先の付け替え。新規に置くコアはない",
    "server/src/logic/actions/braveActions.ts:transferGrandwalkerBraveToSelfHandler": "創界神ネクサス／スピリットからブレイヴを直接合体先へ付け替え。新規に置くコアはない（WS-13）",
    "server/src/logic/actions/grant.ts:nexusAsSpiritThisStepHandler": "ネクサスのスピリット化。置く数は独自に聞く（取り元は自動と明記）",
    "server/src/logic/actions/grant.ts:treatOwnNexusesAsSpiritsThisTurnHandler": "ネクサスのスピリット化。同一個体の領域移動",
    "server/src/logic/brave.ts:attachBrave": "合体の入口そのもの。ブレイヴ上のコアはホストへ移る",
    "server/src/logic/brave.ts:detachBraveByEffect": "効果による分離。コア不要（BRAVE.md §12.5）",
    "server/src/logic/brave.ts:detachBravesOnLeaveFree": "ホスト離脱時の分離。コア不要",
    "server/src/logic/brave.ts:keepBrave": "ホスト離脱時の残置。残すか＋支払い元は braveKeep 選択待ちで聞く（維持コア固定）",
    "server/src/logic/flipBrave.ts:applyFlipToBrave": "裏がブレイヴの《転醒》による合体・スピリット状態化。召喚でなくコア移動もない（Q1319・Q1327）",
    "server/src/logic/handSwap.ts:swapCardWithFieldSpirit": "入れ替え。同一個体でコア引き継ぎ",
    "server/src/logic/keywords/change.ts:changeSwapInternalHandler": "【チェンジ】合体。召喚でない（Q1114）",
    "server/src/logic/keywords/change.ts:performChangeSwap": "【チェンジ】合体。召喚でない（Q1114）",
    "server/src/logic/keywords/souten.ts:applySoutenCombine": "【装填】合体。召喚でない",
    "server/src/logic/targetNegate.ts:executeBraveSwapNegate": "手元のブレイヴとの入れ替え（F1012-30・CB12-023）。召喚でなく追加コアも置かない（Q14082・Q14083）",
    "server/src/logic/summonPlacement.ts:placeSummonedOnField": "配置の共通部品。呼ぶ側が askSummonCores で聞く",
    // 独自の選択待ちで数・出どころを聞く
    "server/src/logic/actions/summonRepeat.ts:summonAll": "同時有償召喚。独自 askLevels＋askCostPay で聞く（共通化は #2359）",
    "server/src/logic/keywords/bunshin.ts:bunshinHandler": "【分身】。枚数・1体ごとのコア数を独自に聞く（出どころはリザーブ固定が規則どおり）",
    "server/src/logic/actions/faceDownSpirit.ts:placeDeckFaceDownAsSpiritHandler": "F5253-41（BS53-CP01）。召喚でなく（Q8469）、枚数を独自に聞き1枚ごとにトラッシュの通常コア固定個数を置く",
    "server/src/logic/keywords/bunshin.ts:separateStackedBunshin": "分身の分離。コア1個固定（Q4775）、出どころは選択待ちで聞く",
    // 場に出ない・デバッグ・コア概念なし
    "server/src/logic/actions/drawDiscard.ts:discardBurstOf": "仮個体。場に出ない",
    "server/src/logic/actions/gainTegamotoImajinSide.ts:gainTegamotoImajinSideHandler": "手元に置く個体。場に出ない",
    "server/src/logic/kongenKaiki.ts:canAffordKongenDeploy": "【根幻回帰】が払えるかの試算。残すブレイヴを仮に置いて軽減を数え、同じ関数の中で必ず戻す（Q1372）",
    "server/src/logic/flipBrave.ts:applyMagicFlipToBrave": "使用中のマジックの《転醒》（BS54-TX04）。召喚でも配置でもなく、スピリット状態で置くコアは「自分のスピリット/リザーブのコア1個」と決まっていて、専用の選択（spiritCore）で聞く",
    "server/src/logic/flipMagicToSpirit.ts:applyMagicFlipToSpirit": "使用中のマジックの《転醒》（【覇導】BS55-TCP04〜09）。召喚ではなく、置くコアは「フィールド/リザーブから好きなだけ」なので、専用の選択（flipMagicSpiritCoreInternal）で聞く",
    "server/src/logic/flipBrave.ts:previewFlipToBrave": "裏がブレイヴの《転醒》の事前試算。複製した仮盤面上で Lv・消滅判定を行うだけで場に出ない",
    "server/src/logic/actions/gainPlacedSpiritEffects.ts:lendSpiritCard": "仮想発生源。場に出ない",
    "server/src/logic/actions/grant.ts:pushVirtualSource": "仮想発生源。場に出ない",
    "server/src/logic/actions/moveCards.ts:finish": "場に残るマジック。コア概念なし",
    "server/src/logic/zones/fieldMagic.ts:placeMagicCardOnField": "場に残るマジック。コア概念なし",
    "server/src/logic/zones/fieldMagic.ts:placeDetachedMagicOnField": "場に残るマジック。コア概念なし",
    "server/src/logic/debugBoard.ts:attachDebugBrave": "デバッグ盤面",
    "server/src/logic/debugBoard.ts:toInstances": "デバッグ盤面",
    // 未対応（#2359）。理由なく増やさないための可視化
    "server/src/logic/GameEngine.ts:doBattleSwapSummon": "未対応：入れ替え召喚は Lv1 固定の簡略化（COST_MODEL 明記、Q&A根拠未確認。#2359）",
    "server/src/logic/actions/destroy.ts:reviveLastDestroyedNexusHandler": "未対応：破壊ネクサス復活の保険分岐がコア0固定（#2359）",
    "server/src/logic/actions/token.ts:spawnTokenHandler": "未対応：トークンの体数・置くコア・出どころが自動（簡略化明記、使用カードなし。#2359）",
    "server/src/logic/zones/mill.ts:resolveMilledFromDeck": "未対応：デッキ破棄時ネクサス配置がコア0固定（#2359）",
}

const CREATE = new Set(["createSummoned", "createInstance", "placeSummonedOnField", "placeNexusOnField", "attachBrave"])
const ZONES = new Set(["spirits", "ultimates", "nexuses", "combinedBraves", "magics"])

const root = process.cwd()
const files: string[] = []
const walkDir = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name)
        if (e.isDirectory()) walkDir(p)
        else if (e.name.endsWith(".ts")) files.push(p)
    }
}
walkDir(join(root, "server/src"))

const functionNames = (n: ts.Node): string[] => {
    const out: string[] = []
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
        if (ts.isFunctionDeclaration(p) && p.name) out.push(p.name.text)
        else if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) && p.initializer && (ts.isArrowFunction(p.initializer) || ts.isFunctionExpression(p.initializer))) out.push(p.name.text)
        else if (ts.isMethodDeclaration(p) && p.name) out.push(p.name.getText())
    }
    return out.length > 0 ? out : ["?"]
}
const functionName = (n: ts.Node): string => functionNames(n)[0]!

// 同じ関数（入れ子含む）の中で askSummonCores を呼んでいる関数名の集合をファイルごとに作る
const askingFunctions = (sf: ts.SourceFile): Set<string> => {
    const out = new Set<string>()
    const visit = (n: ts.Node): void => {
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "askSummonCores") for (const fn of functionNames(n)) out.add(fn)
        ts.forEachChild(n, visit)
    }
    visit(sf)
    return out
}

const found: string[] = []
const used = new Set<string>()
for (const abs of files) {
    const file = relative(root, abs)
    const sf = ts.createSourceFile(abs, readFileSync(abs, "utf8"), ts.ScriptTarget.Latest, true)
    const asking = askingFunctions(sf)
    const report = (n: ts.Node, what: string): void => {
        const fn = functionName(n)
        if (functionNames(n).some((f) => asking.has(f))) return
        const key = `${file}:${fn}`
        if (ALLOW[key] !== undefined) return void used.add(key)
        found.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}（${fn}）${what}`)
    }
    const visit = (n: ts.Node): void => {
        if (ts.isCallExpression(n)) {
            const callee = n.expression
            if (ts.isIdentifier(callee) && CREATE.has(callee.text)) {
                // 定義そのもの（summonInstance の createSummoned、GameState の createInstance）は数えない
                const isDef = file === "server/src/logic/summonInstance.ts" || file === "server/src/logic/GameState.ts"
                if (!isDef) report(n, `${callee.text} で個体を作る／置いているが、同じ関数で askSummonCores を呼んでいない`)
            }
            if (ts.isPropertyAccessExpression(callee) && callee.name.text === "push" && ts.isPropertyAccessExpression(callee.expression) && ZONES.has(callee.expression.name.text)) {
                report(n, `field.${callee.expression.name.text} へ直接 push しているが、同じ関数で askSummonCores を呼んでいない`)
            }
        }
        ts.forEachChild(n, visit)
    }
    visit(sf)
}
for (const k of Object.keys(ALLOW)) if (!used.has(k)) found.push(`${k}：もう当てはまらない例外が残っている（ALLOW から消す）`)
if (found.length > 0) {
    console.log(found.map((f) => `❌ ${f}`).join("\n"))
    console.log(`置くコアは askSummonCores で聞く。聞かない経路は scripts/check-summon-entrance.ts の ALLOW に理由を書く（${found.length}件）`)
    process.exit(1)
}
console.log("✅ 場に出す個体の生成・配置は askSummonCores を通るか、理由つきで例外になっている")
