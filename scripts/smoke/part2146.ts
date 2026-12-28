// smoke パート2146（#2330：コアを分けて置ける／「出るまで破棄」の途中破棄は後／
// フェアヴァイレの再発揮と『召喚時』封じ／相手リザーブ行きコアのトラッシュ振り替えとライフ）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SPREAD = "BSC22-069" // 征空の翼アクィリーズ（緑・スピリット・コスト5）
const AMAIMON = "BS08-014" // 冥将アマイモン（紫・スピリット・コスト4）
const PEGASIDA = "BS11-038" // 天星馬ペガシーダ（緑・スピリット・コスト5）
const FAIR = "BS18-081" // フェアヴァイレ（マジック・コスト3）
const GOLD = "SD39-012" // ラインの黄金（白・ネクサス・コスト3）
const BUSOU = "SD39-003" // 秩序軍ソルダー・アズール（武装のみ・破棄されたとき無償召喚）
const STEIN = "BS12-X02" // 魔羯邪神シュタイン・ボルグ（紫・スピリット・コスト6）
const WISE = "BS42-018" // 智の伝承者ワイズスネーク（紫・スピリット・コスト4・妖蛇）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SNAKE = "BS01-038" // スケル・バイパー（紫・コスト4・妖蛇・召喚時1ドロー）
const KYOSHIN = "BS15-X02" // 虚皇帝ネザード・バァラル（虚神）
const COST6 = "BS02-046" // ウィンガル（コスト6・効果なし。BS41-069 は「コストを支払わなければ召喚できない」を持つので使えない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SPREAD).name === "征空の翼アクィリーズ" && getCard(SPREAD).type === "spirit", "BSC22-069確認")
    assert(getCard(AMAIMON).name === "冥将アマイモン" && getCard(PEGASIDA).name === "天星馬ペガシーダ", "BS08-014・BS11-038確認")
    assert(getCard(FAIR).name === "フェアヴァイレ" && getCard(FAIR).type === "magic", "BS18-081確認")
    assert(getCard(GOLD).name === "ラインの黄金" && getCard(GOLD).type === "nexus", "SD39-012確認")
    assert(getCard(BUSOU).family.join() === "武装" && getCard(SNAKE).family.includes("妖蛇"), "武装・妖蛇フィクスチャ確認")
    assert(getCard(STEIN).name === "魔羯邪神シュタイン・ボルグ" && getCard(WISE).family.includes("妖蛇"), "BS12-X02・BS42-018確認")
    assert(getCard(KYOSHIN).family.includes("虚神") && getCard(COST6).cost === 6 && getCard(COST6).type === "spirit", "虚神・コスト6フィクスチャ確認")
    // 対象18エントリすべてに spread が付いている（BS45-030 は「英雄獣」の方だけ）
    const spreadEntries = [
        "BS34-067-e1", "BS37-027-e2", "BS37-032-e2", "BS37-033-e2", "BS40-007-e3", "BS43-031-e1",
        "BS46-087-e3", "BSC22-069-e1", "BSC29-010-e1", "CB02-031-e1", "CB02-031-e2", "CB02-X05-e1",
        "CB07-046-e2", "PX14-04-e2", "SD40-X03-e3", "SJ16-02-e1", "SJ17-04-e2",
        // レビューで追加した9件（個数が数え方で決まる形を含む）
        "BS31-CP04-e1", "BS41-034-e2", "PX16-03-e2", "BS24-082-e1", "BS37-062-e1",
        "BS38-RV015-e1", "BS38-RV024-e2", "BS41-035-e4", "LM16-05-e2",
    ]
    const hasSpread = (x: unknown): boolean =>
        !!x && typeof x === "object" &&
        ((x as Record<string, unknown>).type === "placeCores" && (x as Record<string, unknown>).spread === true ||
            Object.values(x as Record<string, unknown>).some(hasSpread))
    for (const id of spreadEntries) {
        const cardId = id.replace(/-e\d+$/, "")
        const entry = getCard(cardId).effects.find((e) => e.id === id)
        assert(entry !== undefined && hasSpread(entry), `${id} に spread がある`)
    }
    const hero = getCard("BS45-030").effects.find((e) => e.id === "BS45-030-e2")
    assert(hero !== undefined && JSON.stringify(hero).includes('"spread":true'), "BS45-030-e2 の英雄獣側に spread がある")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function drain(s: GameState): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 50) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options?.[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        else if (ch.candidates[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        else break
    }
}

console.log("=== 1a. コア2個を別々のスピリットに分けて置ける（対話） ===")
{
    const s = game("spread-a", true)
    const self = put(s, "p1", SPREAD, 1)
    const ally = put(s, "p1", VANILLA, 1)
    fireSummonTrigger(s, "p1", self)
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.length === 2, "置き先を1個ずつ選ぶ選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(ally.cores === 2 && s.pendingChoice !== null, "1個目を味方に置き、2個目の選択が続く")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: self.instanceId })
    assert(self.cores === 2 && ally.cores === 2 && !s.pendingChoice, "2個目を自身に置いて分けて置けた")
}

console.log("=== 1b. コア2個を1体にまとめても置ける（対話） ===")
{
    const s = game("spread-b", true)
    const self = put(s, "p1", SPREAD, 1)
    const ally = put(s, "p1", VANILLA, 1)
    fireSummonTrigger(s, "p1", self)
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(ally.cores === 3 && self.cores === 1 && !s.pendingChoice, "同じ1体に2個まとめて置けた")
}

console.log("=== 1c. 候補が1体だけなら選択なしで2個置く ===")
{
    const s = game("spread-c", true)
    const self = put(s, "p1", SPREAD, 1)
    fireSummonTrigger(s, "p1", self)
    assert(!s.pendingChoice && self.cores === 3, "候補1体だけなら聞かれずに2個置く")
}

console.log("=== 1d. 個数が数え方で決まる形（BS37-062）も分けて置ける（対話） ===")
{
    // 手元の【アクセル】スピリット4枚で「2枚につきコア1個」＝2個。placeCoresSpread が countCounter を読む
    assert(getCard("BS37-062").name === "巨人姫シーター" && getCard("BS37-012").effect.includes("【アクセル】"), "BS37-062・アクセル札確認")
    const s = game("spread-d", true)
    const self = put(s, "p1", "BS37-062", 1)
    const ally = put(s, "p1", VANILLA, 1)
    s.players.p1.tegamoto = ["BS37-012", "BS37-012", "BS37-012", "BS37-012"]
    fireSummonTrigger(s, "p1", self)
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.length === 2, "数えた2個の置き先を1個ずつ選ぶ選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(ally.cores === 2 && s.pendingChoice !== null, "1個目を味方に置き、2個目の選択が続く")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: self.instanceId })
    assert(self.cores === 2 && ally.cores === 2 && !s.pendingChoice, "数えた個数を分けて置けた")
}

console.log("=== 2a. BS08-014: 出た虚神を手札に戻した後に、途中破棄の効果が解決する ===")
{
    const s = game("mill-a", true)
    const self = put(s, "p1", AMAIMON, 1)
    s.players.p1.deck = [BUSOU, KYOSHIN, ...Array.from({ length: 10 }, () => VANILLA)]
    fireTrigger(s, "p1", self, "onDestroy")
    drain(s)
    // drain の途中経過は見えないので、手札と召喚の両方が済んでいることと順番の前提を確認する
    assert(s.players.p1.hand.includes(KYOSHIN), "出た虚神が手札に戻る")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BUSOU), "途中破棄されたカードの効果も消えずに解決する")
    assert(!s.pendingChoice, "選択が残らない")
}

console.log("=== 2a2. BS08-014: 手札に戻す時点では途中破棄の召喚確認がまだ出ていない ===")
{
    const s = game("mill-a2", true)
    const self = put(s, "p1", AMAIMON, 1)
    s.players.p1.deck = [BUSOU, KYOSHIN, ...Array.from({ length: 10 }, () => VANILLA)]
    fireTrigger(s, "p1", self, "onDestroy")
    // 任意確認に答える
    assert(s.pendingChoice !== null, "破壊時の任意確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.players.p1.hand.includes(KYOSHIN), "虚神を手札に戻した")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BUSOU), "途中破棄のカードはまだ召喚されていない")
    drain(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BUSOU), "その後で途中破棄の効果が解決する")
}

console.log("=== 2b. BS11-038: 出たコスト6を召喚した後に、途中破棄の効果が解決する ===")
{
    const s = game("mill-b", true)
    const self = put(s, "p1", PEGASIDA, 1)
    s.players.p1.deck = [BUSOU, COST6, ...Array.from({ length: 10 }, () => VANILLA)]
    fireTrigger(s, "p1", self, "onDestroy")
    assert(s.pendingChoice !== null, "破壊時の任意確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 召喚で置くコア数の選択に答える
    assert(s.pendingChoice !== null && (s.pendingChoice.prompt ?? "").includes("置くコアの数"), "召喚のコア数選択が出る（前提）")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === COST6), "出たコスト6が召喚された")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BUSOU), "途中破棄のカードはまだ召喚されていない")
    drain(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BUSOU), "その後で途中破棄の効果が解決する")
}

console.log("=== 2c. 該当カードが出なくても後回しの効果は消えない ===")
{
    const s = game("mill-c", true)
    const self = put(s, "p1", AMAIMON, 1)
    s.players.p1.deck = [BUSOU, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    fireTrigger(s, "p1", self, "onDestroy")
    drain(s)
    assert(s.players.p1.deck.length === 1, "上限6枚破棄した（前提）")
    assert(!s.players.p1.hand.includes(KYOSHIN), "虚神は出ていない（前提）")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BUSOU), "後回しの効果が解決する")
}

console.log("=== 3a. フェアヴァイレ: 『召喚時』封じに掛かるスピリットは候補に出ず、掛からない方で発揮できる ===")
{
    const s = game("fair-a", true)
    put(s, "p1", GOLD, 0) // Lv1
    const busou = put(s, "p1", BUSOU, 1) // 武装のみ＝封じに掛からない
    put(s, "p1", "SD39-004", 1) // 愛国の機士パトリオート（武装のみ）
    const snake = put(s, "p1", SNAKE, 1) // 妖蛇＝封じに掛かる
    s.lastOpponentSummonEffect = { cardId: SNAKE, level: 1 } // 召喚時1ドロー
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "replayOpponentSummonEffect" })
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.length === 2 && s.pendingChoice.candidates.includes(busou.instanceId), "候補は封じに掛からない武装のみ")
    assert(!s.pendingChoice!.candidates.includes(snake.instanceId), "封じに掛かる妖蛇は候補に出ない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: busou.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "武装のスピリットが発揮して1枚引く")
}

console.log("=== 3b. フェアヴァイレ: 封じに掛かるスピリットを指定しても発揮しない／封じが無ければ発揮する ===")
{
    const s = game("fair-b")
    put(s, "p1", GOLD, 0)
    const snake = put(s, "p1", SNAKE, 1)
    s.lastOpponentSummonEffect = { cardId: SNAKE, level: 1 }
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "replayOpponentSummonEffect", chosenId: snake.instanceId })
    assert(s.players.p1.hand.length === handBefore, "封じに掛かるスピリットでは発揮しない")

    const s2 = game("fair-b2")
    const snake2 = put(s2, "p1", SNAKE, 1)
    s2.lastOpponentSummonEffect = { cardId: SNAKE, level: 1 }
    const handBefore2 = s2.players.p1.hand.length
    resolveAction(s2, "p1", null, { type: "replayOpponentSummonEffect", chosenId: snake2.instanceId })
    assert(s2.players.p1.hand.length === handBefore2 + 1, "封じが無ければ同じスピリットで発揮する")
}

console.log("=== 4a. BS12-X02 Lv2: 効果で減らした相手ライフのコアはトラッシュへ ===")
{
    const s = game("life-a")
    const stein = put(s, "p1", STEIN, 3) // Lv2
    s.players.p2.life = 5
    s.players.p2.reserve = 0
    s.players.p2.trashCores = 0
    resolveAction(s, "p1", stein, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === 4 && s.players.p2.trashCores === 1 && s.players.p2.reserve === 0, "ライフのコアがリザーブでなくトラッシュへ置かれる")
}

console.log("=== 4b. BS12-X02 Lv1では振り替えない／マジックの効果・相手ライフ除去でも振り替える ===")
{
    const s = game("life-b")
    const stein = put(s, "p1", STEIN, 1) // Lv1
    s.players.p2.life = 5
    s.players.p2.reserve = 0
    s.players.p2.trashCores = 0
    resolveAction(s, "p1", stein, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === 4 && s.players.p2.reserve === 1 && s.players.p2.trashCores === 0, "Lv1ではリザーブへ置かれる")

    const s2 = game("life-b2")
    put(s2, "p1", STEIN, 3) // Lv2
    s2.players.p2.life = 5
    s2.players.p2.reserve = 0
    s2.players.p2.trashCores = 0
    resolveAction(s2, "p1", null, { type: "opponentLifeToReserve", count: 1 }, undefined, ["purple"], "magic")
    assert(s2.players.p2.life === 4 && s2.players.p2.trashCores === 1 && s2.players.p2.reserve === 0, "マジックの効果でもトラッシュへ振り替える")

    const s3 = game("life-b3")
    const stein3 = put(s3, "p1", STEIN, 3)
    s3.players.p2.life = 5
    s3.players.p2.reserve = 0
    s3.players.p2.trashCores = 0
    resolveAction(s3, "p1", stein3, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", downTo: 4, count: 0 })
    assert(s3.players.p2.life === 4 && s3.players.p2.trashCores === 1 && s3.players.p2.reserve === 0, "相手ライフを下げる形でもトラッシュへ振り替える")
}

console.log("=== 4c. BS42-018: 妖蛇スピリットの効果だけ振り替える ===")
{
    const s = game("life-c")
    const wise = put(s, "p1", WISE, 1) // 妖蛇・Lv1から有効
    s.players.p2.life = 5
    s.players.p2.reserve = 0
    s.players.p2.trashCores = 0
    resolveAction(s, "p1", wise, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === 4 && s.players.p2.trashCores === 1 && s.players.p2.reserve === 0, "妖蛇スピリットの効果はトラッシュへ")

    const s2 = game("life-c2")
    put(s2, "p1", WISE, 1)
    const vanilla = put(s2, "p1", VANILLA, 1) // 地竜
    s2.players.p2.life = 5
    s2.players.p2.reserve = 0
    s2.players.p2.trashCores = 0
    resolveAction(s2, "p1", vanilla, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.players.p2.life === 4 && s2.players.p2.reserve === 1 && s2.players.p2.trashCores === 0, "妖蛇でないスピリットの効果はリザーブへ")
}

console.log("=== 4d. アタックで減ったライフのコアはリザーブのまま ===")
{
    const s = game("life-d")
    put(s, "p1", STEIN, 3) // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p2.life = 5
    s.players.p2.reserve = 0
    s.players.p2.trashCores = 0
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    if (s.battle) handleAction(s, "p2", { type: "pass" })
    if (s.battle) handleAction(s, "p1", { type: "pass" })
    if (s.battle) handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 4, "アタックでライフが1減った（前提）")
    assert(s.players.p2.reserve === 1 && s.players.p2.trashCores === 0, "アタックのライフコアはリザーブへ置かれる")
}

console.log("すべてのチェックに合格しました 🎉（part2146）")
