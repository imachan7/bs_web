// smoke パート1573（#1566：キーワードを発揮させる fireEffect keyword 枝と、
// もう1度だけ発揮する keywordRepeat。docs/design/TWELVE_GODS.md §4.2 G・D）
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

const RIAS = "BSC28-028" // ［学園制服］リアス・ウロヴォルン（黄・コスト4・詩姫。Lv2【フレンド：6/7/8】）
const TENMA = "BSC28-017" // ［学園制服］ゼクシア・テンマ（黄・コスト7・詩姫。Lv2･Lv3【フレンド：7/8/9】＋もう1度）
const BLUEBERRY = "BS37-052" // 果物人ブルブルベリィ（黄・コスト3・漂精。Lv1･Lv2【増食：コスト4以下】＋Lv2もう1度）
const COST8 = "PX14-03" // ［お嬢様アイドル］グリーフィア・ダルク（黄・コスト8・詩姫。召喚時2ドロー）
const HYOSEI = "BS01-006" // メラット（黄・コスト2・漂精）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const COST7 = "BSC28-X01" // ［学園制服］ノア・フルール（黄・コスト7・詩姫。【フレンド】で召喚されたときライフが5になるように置く）
const NEI = "BSC28-022" // ［学園制服］ネイ・ランテイル（黄・コスト2・詩姫。破棄されるマジックを手札に加えたときもう1度）
const MAGIC = "BS01-114" // バスタースピア（赤・マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RIAS).name === "［学園制服］リアス・ウロヴォルン" && getCard(RIAS).family.includes("詩姫"), "RIASはリアス・ウロヴォルン")
    assert(getCard(TENMA).name === "［学園制服］ゼクシア・テンマ" && getCard(TENMA).cost === 7, "TENMAはゼクシア・テンマ")
    assert(getCard(BLUEBERRY).name === "果物人ブルブルベリィ" && getCard(BLUEBERRY).family.includes("漂精"), "BLUEBERRYは果物人ブルブルベリィ")
    assert(getCard(COST8).cost === 8 && getCard(COST8).family.includes("詩姫") && getCard(COST8).type === "spirit", "COST8はコスト8の詩姫スピリット")
    assert(getCard(HYOSEI).cost === 2 && getCard(HYOSEI).family.includes("漂精"), "HYOSEIはコスト2の漂精")
    assert(getCard(COST7).cost === 7 && getCard(COST7).family.includes("詩姫"), "COST7はコスト7の詩姫")
    assert(getCard(NEI).name === "［学園制服］ネイ・ランテイル" && (getCard(NEI).team ?? []).includes("トワイライトゴシック"), "NEIはネイ・ランテイル")
    assert(getCard(MAGIC).type === "magic", "MAGICはマジックカード")
    assert((getCard(RIAS).team ?? []).includes("トワイライトゴシック"), "RIASはトワイライトゴシック")
}

function game(seed: string, deckTop: string[]): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = [...deckTop, ...Array.from({ length: 40 }, () => VANILLA)]
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function activate(s: GameState, label: string): void {
    assert(s.pendingChoice?.kind === "option", `${label}: 発動確認が出る（${s.pendingChoice?.prompt ?? "なし"}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, `${label}: 発動を承認`)
}

function chooseRevealed(s: GameState, label: string): void {
    const pc = s.pendingChoice
    assert(pc?.kind === "card", `${label}: オープンしたカードの選択が出ている`)
    assert((pc?.cardIndices ?? []).length === 1, `${label}: 候補は1枚`)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc!.cardIndices![0]! }) === null, `${label}: 候補を選ぶ`)
}

function settleCores(s: GameState, label: string): void {
    for (let i = 0; i < 10 && s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("置くコアの数"); i++) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, `${label}: 置くコアは最小で答える`)
    }
}

console.log("=== 1. G: Lv2で【フレンド】を持つスピリットを発揮できる ===")
{
    const s = game("1573-g-lv2", [COST8])
    put(s, "p1", RIAS, 2) // Lv2
    resolveAction(s, "p1", null, { type: "fireEffect", keyword: "friend" })
    activate(s, "1")
    chooseRevealed(s, "1")
    settleCores(s, "1")
    assert(s.pendingChoice === null, "1: 選択待ちが残らない")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === COST8)
    assert(summoned !== undefined && summoned.isRested === true, "1: コスト8の詩姫が疲労状態で召喚された")
}

console.log("=== 2. G: Lv1では【フレンド】を持たないので発揮できない（Q12059） ===")
{
    const s = game("1573-g-lv1", [COST8])
    put(s, "p1", RIAS, 1) // Lv1（【フレンド】はLv2）
    resolveAction(s, "p1", null, { type: "fireEffect", keyword: "friend" })
    assert(s.pendingChoice === null, "2: 発動確認は出ない")
    assert(!s.players.p1.field.spirits.some((i) => i.cardId === COST8), "2: 召喚されない")
    assert(s.players.p1.deck[0] === COST8, "2: オープンもされない")
}

console.log("=== 3. D: 召喚時効果の解決後にもう1度発揮される（Q12040） ===")
{
    const s = game("1573-d-repeat", [COST7, VANILLA])
    const me = put(s, "p1", TENMA, 2) // Lv2
    s.players.p1.life = 3
    fireTrigger(s, "p1", me, "onAttack")
    activate(s, "3-1回目")
    chooseRevealed(s, "3-1回目")
    settleCores(s, "3-1回目")
    // 召喚時効果を解決し終えてから、2回目の確認が来る
    assert(s.players.p1.life === 5, "3: 召喚時効果（ライフを5にする）が先に解決された")
    assert(s.pendingChoice?.kind === "option", "3: もう1度の発動確認が出る")
    activate(s, "3-2回目")
    settleCores(s, "3-2回目")
    assert(s.pendingChoice === null, "3: 2回目で終わり、3回目は無い")
    assert(s.players.p1.trashCards.includes(VANILLA), "3: 2回目にオープンしたカードは破棄された")
}

console.log("=== 4. D: 1回目のオープンを断ったら2回目は無い ===")
{
    const s = game("1573-d-decline", [COST8])
    const me = put(s, "p1", TENMA, 2)
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.pendingChoice?.kind === "option", "4: 発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "4: オープンを断る")
    assert(s.pendingChoice === null, "4: もう1度の確認は出ない")
    assert(s.players.p1.deck[0] === COST8, "4: オープンされていない")
}

console.log("=== 5. D: 重複しない効果は2枚あっても1回だけ（BS37-052） ===")
{
    const s = game("1573-d-nostack", [VANILLA, VANILLA, VANILLA, VANILLA])
    const me = put(s, "p1", BLUEBERRY, 2) // Lv2
    put(s, "p1", BLUEBERRY, 2) // もう1体もLv2
    fireSummonTrigger(s, "p1", me)
    activate(s, "5-1回目")
    settleCores(s, "5-1回目")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("もう1度"), "5: もう1度の確認が1回出る")
    activate(s, "5-2回目")
    settleCores(s, "5-2回目")
    assert(s.pendingChoice === null, "5: 2枚あってももう1度は1回だけ")
    assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 4, "5: オープンした4枚が破棄された")
}

console.log("=== 6. D: 召喚されたときは notSummoned のもう1度は無い ===")
{
    const s = game("1573-d-summoned", [HYOSEI, VANILLA])
    const me = put(s, "p1", BLUEBERRY, 2)
    fireSummonTrigger(s, "p1", me)
    activate(s, "6")
    chooseRevealed(s, "6")
    settleCores(s, "6")
    assert(s.pendingChoice === null, "6: もう1度の確認は出ない")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === HYOSEI), "6: 漂精が召喚された")
}

console.log("=== 7. D: keywordRepeatが無い【フレンド】では召喚時効果は後続アクションより先に解決されない ===")
{
    // TENMA Lv1 は【フレンド】を持つが、もう1度（Lv2･Lv3）は持たない。
    // 同じ効果の後続（ドロー）より先に召喚時効果が解決されたら、区切りを挟みすぎている
    const s = game("1573-d-no-settle", [COST7, VANILLA])
    s.interactiveTargets = false // 中断を挟まず、同じ列の中で順番を見る
    put(s, "p1", TENMA, 1) // Lv1
    s.players.p1.life = 3
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [{ type: "fireEffect", keyword: "friend" }, { type: "draw", count: 1 }],
    })
    assert(s.pendingChoice === null, "7: 選択待ちが残らない")
    assert(s.players.p1.life === 5, "7: 召喚時効果は効果全体の出口で解決された")
    const drawAt = s.log.findLastIndex((l) => l.includes("1枚ドローした"))
    const lifeAt = s.log.findIndex((l) => l.includes("ライフに置いた"))
    assert(drawAt >= 0 && lifeAt >= 0 && drawAt < lifeAt, `7: 後続のドローが召喚時効果より先（draw=${drawAt} life=${lifeAt}）`)
}

console.log("=== 8. D/E: 残りのマジックを手札に加えたときもう1度だけ発揮し、2回目ではさらに起きない ===")
{
    // BSC28-017（もう1度は自分の【フレンド】だけ）と BSC28-022（トワイライトゴシックの
    // 【フレンド】だけ）は、チームが違うため同じ解決に両方は掛からない。ここでは
    // 017 も場に置いたうえで、022 のもう1度が1回だけ起き、2回目の中では起きないことを見る
    const s = game("1573-d-then-repeat", [MAGIC, MAGIC, VANILLA])
    const rias = put(s, "p1", RIAS, 2) // Lv2【フレンド：6/7/8】トワイライトゴシック
    put(s, "p1", NEI, 1)
    put(s, "p1", TENMA, 2) // Lv2（もう1度持ち。ただし自分の【フレンド】だけ）
    fireTrigger(s, "p1", rias, "onAttack")
    activate(s, "8-1回目")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("手札に加える") === true, "8: 残りのマジックを手札に加える確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, "8: 手札に加える")
    assert(s.players.p1.hand.filter((c) => c === MAGIC).length === 1, "8: マジック1枚が手札に入った")
    // もう1度の発揮（2回目の「オープンできる」確認）
    activate(s, "8-2回目")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("手札に加える") === true, "8: 2回目も残りの確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, "8: 2回目も手札に加える")
    assert(s.pendingChoice === null, "8: 3回目は無い")
    assert(s.players.p1.hand.filter((c) => c === MAGIC).length === 2, "8: マジック2枚が手札に入った")
    assert(s.players.p1.deck[0] === VANILLA, "8: オープンは2回だけ")
}

console.log("すべてのチェックに合格しました 🎉（part1573）")
