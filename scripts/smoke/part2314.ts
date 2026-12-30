// smoke パート2314（#2559：裏向きの手元の見落とし疑い5件。Q650・Q649・Q653）
import {
    assert,
    createGame,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState } from "./helpers"
import { planTacticalAttacks } from "../../server/src/ai/damageCalc"
import { countTegamotoCards } from "../../shared/rules/cardPick"

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const GALLEN = "CB09-057" // 仮面ライダーギャレン ［2］（黄・スピリット・コスト4）
const KANDAMADAN = "BS38-037" // 庚の金猿カンダマダン（黄・スピリット・コスト4）
const HANUMAN = "BS37-X05" // 申の十二神皇ハヌマーリン（黄・スピリット・コスト6）
const ASKLEPIOS = "BS46-10thX03" // 戦国蛇武将アルティメット・アスクレピオーズ（紫・アルティメット・コスト8）
const SHIVA = "BS48-X09" // 破壊の創界神シヴァ（紫・創界神ネクサス・コスト2）
const AVRIEL = "BS23-X05" // 大天使アヴリエル（黄・スピリット・コスト6）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3・系統：機竜）
const BINDING = "BS01-134" // バインディングソーン（緑・マジック・コスト2）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GALLEN).name.includes("ギャレン") && getCard(GALLEN).type === "spirit", "CB09-057はギャレン")
    assert(getCard(KANDAMADAN).name === "庚の金猿カンダマダン" && getCard(HANUMAN).name === "申の十二神皇ハヌマーリン", "BS38-037・BS37-X05確認")
    assert(getCard(ASKLEPIOS).type === "ultimate" && getCard(ASKLEPIOS).cost === 8, "BS46-10thX03はコスト8アルティメット")
    assert(getCard(SHIVA).colors.includes("purple") && getCard(SHIVA).nexusKind === "grandwalker", "BS48-X09は紫の創界神ネクサス")
    assert(getCard(AVRIEL).name === "大天使アヴリエル", "BS23-X05確認")
    assert(getCard(BRAVE).type === "brave" && getCard(BRAVE).family.includes("機竜"), "BS10-061は系統：機竜のブレイヴ")
    assert(getCard(BINDING).type === "magic" && getCard(BINDING).cost === 2, "BS01-134はコスト2マジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.tegamotoFaceDown = []
    s.players.p2.tegamotoFaceDown = []
    return s
}

console.log("=== 1a. CB09-057 Lv2：裏向きの手元も「手元のカード1枚につき」BP+2000に数える（Q650） ===")
{
    const s = game("2559-gallen")
    const me = putOnField(s, "p1", GALLEN, 2) // Lv2 BP5000
    s.players.p1.tegamoto = [VANILLA]
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", me) === 11000, `表1枚＋裏2枚でBP+6000の11000（実際${effectiveBp(s, "p1", me)}）`)
}

console.log("=== 1b. BS38-037：裏向きの手元もハヌマーリンのコスト-1に数える（Q650） ===")
{
    const s = game("2559-kandamadan")
    putOnField(s, "p1", KANDAMADAN, 1) // 黄シンボル1
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA]
    // コスト6 - 手元3枚 - 黄軽減1 = 2
    assert(effectiveCost(s, "p1", getCard(HANUMAN), false, [], false, true) === 2, "裏向き3枚でコスト-3される")
}

console.log("=== 1c. 種類で絞る手元カウントは裏向きを数えない（Q650・現状維持） ===")
{
    // BS37-065 巨人王子バラタ Lv1 BP5000：手元の【アクセル】持ちスピリット1枚につきBP+3000
    const s = game("2559-filtered")
    const me = putOnField(s, "p1", "BS37-065", 1)
    s.players.p1.tegamotoFaceDown = ["BS37-015"] // 【アクセル】持ちスピリットだが裏向き
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", me) === 5000, "裏向きのアクセル持ちは数えない")
    s.players.p1.tegamoto = ["BS37-015"]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", me) === 8000, "表向きのアクセル持ちだけ数える")
}

console.log("=== 1d. 計測用の印（__eid）が付いた空の pick でも裏向きを数える（CI の COV_OUT 実行） ===")
{
    const s = game("2559-eid")
    s.players.p1.tegamoto = [VANILLA]
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA]
    // coverageRecorder は効果エントリ配下の全オブジェクトに __eid を刻むので、空の pick も { __eid } になる
    const pick = { __eid: "CB09-057-e2" } as Parameters<typeof countTegamotoCards>[2]
    assert(countTegamotoCards(s, "p1", pick) === 3, "印だけの pick は絞り込み無しとして裏向きも数える")
}

console.log("=== 2a. BS46-10thX03：表向き手元から召喚し、手札の同名カードを破棄対象に選べる ===")
{
    const s = game("2559-prelude-tegamoto", true)
    putOnField(s, "p1", SHIVA, 0) // 紫の創界神ネクサス（召喚条件）
    s.players.p1.hand = [ASKLEPIOS, VANILLA]
    s.players.p1.tegamoto = [ASKLEPIOS]
    s.players.p1.reserve = 10
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        fromTegamoto: true,
        preludeTargets: [{ effectId: "BS46-10thX03-e1", instanceIds: ["hand:0"] }],
    })
    assert(err === null, `手札の同名を破棄して手元から召喚できる（${err ?? ""}）`)
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === ASKLEPIOS), "アルティメットが召喚された")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "手札の同名だけが破棄された")
    assert(s.players.p1.tegamoto.length === 0, "手元のカードが使われた")
}

console.log("=== 2b. BS46-10thX03：裏向き手元からは自身の召喚前効果を使えない（Q653） ===")
{
    const s = game("2559-prelude-facedown", true)
    putOnField(s, "p1", SHIVA, 0)
    s.players.p1.hand = [VANILLA, VANILLA]
    s.players.p1.tegamotoFaceDown = [ASKLEPIOS]
    s.players.p1.reserve = 10
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        fromTegamotoFaceDown: true,
        preludeTargets: [{ effectId: "BS46-10thX03-e1", instanceIds: ["hand:0"] }],
    })
    assert(err !== null, "裏向き手元からの召喚前効果は断られる")
    assert(s.players.p1.hand.length === 2 && s.players.p1.tegamotoFaceDown.length === 1, "断られたとき盤面は変わらない")
    // 効果なしなら通常召喚できる
    const err2 = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true })
    assert(err2 === null, `裏向き手元から通常召喚できる（${err2 ?? ""}）`)
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === ASKLEPIOS), "アルティメットが召喚された")
}

console.log("=== 2c. CB01-052：場の発生源の召喚前効果は裏向き手元からの召喚でも使える ===")
{
    const s = game("2559-prelude-field-facedown", true)
    putOnField(s, "p1", "CB01-052", 0) // フューチャーアース（ネクサス）
    const victim = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.tegamotoFaceDown = ["BSC24-006"] // 変身怪人ゼットン星人（コスト4）
    s.players.p1.reserve = 10
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        fromTegamotoFaceDown: true,
        preludeTargets: [{ effectId: "CB01-052-e1", sourceInstanceId: s.players.p1.field.nexuses[0]!.instanceId, instanceIds: [victim.instanceId] }],
    })
    assert(err === null, `裏向き手元からの召喚でも場の召喚前効果を使える（${err ?? ""}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BSC24-006"), "ゼットン星人が召喚された")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === victim.instanceId), "破壊対象がフィールドからいなくなった")
}

console.log("=== 2d. BS46-10thX03：手元召喚の写し自体は破棄対象にできない ===")
{
    const s = game("2559-prelude-copy", true)
    putOnField(s, "p1", SHIVA, 0)
    s.players.p1.hand = [VANILLA]
    s.players.p1.tegamoto = [ASKLEPIOS]
    s.players.p1.reserve = 10
    // hand:1 はサーバー側で手札末尾に写した召喚カード自身の位置
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        fromTegamoto: true,
        preludeTargets: [{ effectId: "BS46-10thX03-e1", instanceIds: ["hand:1"] }],
    })
    assert(err !== null, "写し自身を破棄対象にはできない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.tegamoto.length === 1, "断られたとき盤面は変わらない")
}

console.log("=== 3. BS23-X05：裏向き手元のブレイヴをコア1個トラッシュで無償召喚できる ===")
{
    const s = game("2559-brave-free", true)
    putOnField(s, "p1", AVRIEL, 1)
    s.players.p1.hand = [VANILLA] // 手札の同じ番号はスピリット（読み替えるとブレイヴでない）
    s.players.p1.tegamotoFaceDown = [BRAVE]
    s.players.p1.reserve = 3
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamotoFaceDown: true })
    assert(err === null, `裏向き手元のブレイヴ召喚が通る（${err ?? ""}）`)
    assert(s.pendingChoice?.options?.includes("コア1個をトラッシュに置き、コストを支払わずに召喚する") === true, "無償召喚の確認が出る")
    const err2 = handleAction(s, "p1", { type: "resolveChoice", option: "コア1個をトラッシュに置き、コストを支払わずに召喚する" })
    assert(err2 === null, `無償召喚を選べる（${err2 ?? ""}）`)
    const err3 = handleAction(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" })
    assert(err3 === null, `置くコアを選べる（${err3 ?? ""}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE), "ブレイヴがスピリット状態で召喚された")
    assert(s.players.p1.tegamotoFaceDown.length === 0 && s.players.p1.hand.length === 1, "裏向き手元から出て手札は残る")
}

console.log("=== 4. SD39-X01 系統指定：裏向き手元のブレイヴの系統が先頭候補に入る ===")
{
    const s = game("2559-declare", true)
    const self = putOnField(s, "p1", "SD39-X01", 1)
    s.players.p1.tegamotoFaceDown = [BRAVE] // 系統：機竜
    const declare = getCard("SD39-X01").effects.find((e) => e.id === "SD39-X01-e2")
    assert(declare?.kind === "triggered", "SD39-X01-e2確認")
    if (declare?.kind === "triggered") {
        resolveAction(s, "p1", self, declare.action, undefined, ["white"], "spirit", undefined, undefined, "SD39-X01")
    }
    assert(s.pendingChoice?.options?.[0] === "機竜", `系統候補の先頭が機竜（実際${s.pendingChoice?.options?.[0] ?? "なし"}）`)
    assert((s.pendingChoice?.leadOptions ?? 0) >= 1, "先頭候補として印が付く")
}

console.log("=== 5. AI：裏向き手元のフラッシュマジックを攻めの候補に入れる ===")
{
    const s = game("2559-ai-flash")
    const attacker = putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1) // ブロッカー1体
    s.players.p2.life = 1
    s.players.p1.reserve = 5
    s.players.p1.tegamotoFaceDown = [BINDING] // 相手スピリット1体を疲労
    const view = viewFor(s, { kind: "player", pid: "p1" })
    const plan = planTacticalAttacks(view, "p1", [attacker.instanceId])
    assert(plan.lethal === true, "裏向き手元の疲労マジックでブロッカーを止めればリーサルと判断する")
}

console.log("すべてのチェックに合格しました 🎉（part2314）")
