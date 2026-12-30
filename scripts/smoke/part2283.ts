// smoke パート2283（BS50-055 エジットの天使姫アメリエル・BS50-X11 創界神ツクヨミ・BS50-XX02 創界神ゼウス＝ロロ。設計：docs/design/BS50_PLAN_gw.md 055・X11・XX02 の表）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules"

const AMERIEL = "BS50-055" // エジットの天使姫アメリエル（黄・スピリット・コスト4。手元で相手のスピリット/アルティメットBP-1000）
const TSUKUYOMI = "BS50-X11" // 創界神ツクヨミ（紫/黄・創界神ネクサス。【神技：6】・【神域】）
const ZEUS = "BS50-XX02" // 創界神ゼウス＝ロロ（6色・創界神ネクサス。配置時・【神技：3】・【神域】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜。BP1000の相手スピリット）
const MAGIC_LOW = "BS09-011" // 盾騎士ガードナー（紫・スピリット・コスト2・魔影）
const MAGIC_FIVE = "BS02-021" // 髑髏騎士ズ・ガイン（紫・スピリット・コスト5・魔影。【神技：6】のコスト合計4を超える）
const GW_PLAIN = "SD50-CP01" // ジョニー別府（黄・創界神ネクサス。転神していない相手の創界神ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AMERIEL).name === "エジットの天使姫アメリエル" && getCard(AMERIEL).type === "spirit", "055はエジットの天使姫アメリエル")
    assert(getCard(TSUKUYOMI).name === "創界神ツクヨミ" && getCard(TSUKUYOMI).nexusKind === "grandwalker", "X11は創界神ツクヨミ")
    assert(getCard(ZEUS).name === "創界神ゼウス＝ロロ" && getCard(ZEUS).nexusKind === "grandwalker", "XX02は創界神ゼウス＝ロロ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(MAGIC_LOW).family.includes("魔影") && getCard(MAGIC_LOW).cost === 2, "BS09-011は魔影・コスト2")
    assert(getCard(MAGIC_FIVE).family.includes("魔影") && getCard(MAGIC_FIVE).cost === 5, "BS02-021は魔影・コスト5")
    assert(getCard(GW_PLAIN).nexusKind === "grandwalker", "SD50-CP01は創界神ネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 自分のアタックステップのフラッシュ（バトル中・攻撃側に優先権）に入れる。【神技】はフラッシュでしか起動できない
function ownAttackStep(s: GameState): void {
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.battle = null
    const atk = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言が通る")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側のパスが通る")
}

console.log("=== 1. BS50-055 手元にある間、相手のスピリット/アルティメットBP-1000 ===")
{
    const s = game("ameriel-aura")
    const foe = putSpirit(s, "p2", VANILLA, 1)
    const mine = putSpirit(s, "p1", VANILLA, 1)
    const foeBefore = effectiveBp(s, "p2", foe)
    const mineBefore = effectiveBp(s, "p1", mine)
    // 動く：手元に置くと相手のスピリットのBPが1000下がる
    s.players.p1.tegamoto = [AMERIEL]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", foe) === foeBefore - 1000, `055 手元で相手スピリットBP-1000（${foeBefore}→${effectiveBp(s, "p2", foe)}）`)
    // 動かない：自分のスピリットには効かない
    assert(effectiveBp(s, "p1", mine) === mineBefore, "055 手元で自分のスピリットのBPは変わらない")
    // 後から出た相手のスピリットにも効く
    const late = putSpirit(s, "p2", VANILLA, 1)
    assert(effectiveBp(s, "p2", late) === foeBefore - 1000, "055 手元の後に出た相手スピリットにもBP-1000")
    // 動かない：手元を離れれば消える
    s.players.p1.tegamoto = []
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", foe) === foeBefore, "055 手元を離れるとBPが戻る")
}
{
    // 動かない：場にあるだけでは効かない（whileInTegamoto は手元の間だけ）
    const s = game("ameriel-field")
    const foe = putSpirit(s, "p2", VANILLA, 1)
    const before = effectiveBp(s, "p2", foe)
    putSpirit(s, "p1", AMERIEL, 1)
    assert(effectiveBp(s, "p2", foe) === before, "055 が場にいるだけでは相手のBPは変わらない")
}

console.log("=== 2. BS50-X11【神技：6】 トラッシュの魔影・妖戒をコスト合計4まで召喚 ===")
{
    const s = game("tsukuyomi-skill", true)
    ownAttackStep(s)
    const gw = putGw(s, "p1", TSUKUYOMI, 6)
    s.players.p1.trashCards = [MAGIC_LOW, MAGIC_FIVE]
    refreshLevelAsOverrides(s)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X11-e2" })
    assert(err === null, `X11 神技6 起動が通る（err=${err}）`)
    // コスト5は選べない（候補はコスト2だけ）
    const cands = s.pendingChoice?.cardIndices ?? []
    const magicLowId = s.players.p1.trashCards.indexOf(MAGIC_LOW)
    const magicFiveId = s.players.p1.trashCards.indexOf(MAGIC_FIVE)
    assert(s.pendingChoice !== null && cands.includes(magicLowId), "X11 神技6 コスト2の魔影が候補に出る")
    assert(!cands.includes(magicFiveId), "X11 神技6 コスト5の魔影は候補に出ない（コスト合計4まで）")
    const pick = handleAction(s, "p1", { type: "resolveChoice", cardIndex: magicLowId })
    assert(pick === null, `X11 神技6 コスト2を選んで答える（err=${pick}）`)
    // 召喚された盾騎士ガードナーの効果（置くコアの数）も答える
    for (let i = 0; i < 3 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "召喚されたカードの効果の選択に答える")
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MAGIC_LOW), "X11 神技6 選んだ魔影が支払いなしで場に出る")
    assert(gw.cores === 0, `X11 神技6 コスト6のコアを払う（実値=${gw.cores}）`)
    // ターンに1回：2回目は起動できない
    const again = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X11-e2" })
    assert(again !== null, "X11 神技6 ターンに1回（2回目は起動できない）")
}
{
    // 動かない：相手のターンでは起動できない（自分のアタックステップだけ）
    const s = game("tsukuyomi-opp-turn")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    s.battle = null
    const gw = putGw(s, "p1", TSUKUYOMI, 6)
    s.players.p1.trashCards = [MAGIC_LOW]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X11-e2" }) !== null, "X11 神技6 相手のアタックステップでは起動できない")
    assert(gw.cores === 6, "X11 神技6 起動できないときはコアを払わない")
}

for (const n of [2, 0]) {
    const s = game(`tsukuyomi-skill-${n}`, true)
    ownAttackStep(s)
    const gw = putGw(s, "p1", TSUKUYOMI, 6)
    s.players.p1.trashCards = [MAGIC_LOW, MAGIC_LOW, MAGIC_LOW]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X11-e2" }) === null, "X11 神技6 起動が通る")
    for (let i = 0; i < 12 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        const idx = pc.cardIndices?.[0]
        const a = pc.kind === "option" ? { type: "resolveChoice" as const, option: pc.options![0]! } : idx !== undefined && n > 0 ? { type: "resolveChoice" as const, cardIndex: idx } : { type: "resolveChoice" as const }
        assert(handleAction(s, "p1", a) === null, "X11 神技6 選択に答える")
    }
    const out = s.players.p1.field.spirits.filter((x) => x.cardId === MAGIC_LOW).length
    assert(out === n, `X11 神技6 コスト合計4まで好きなだけ（${n}枚。実値=${out}）`)
}

console.log("=== 2b. BS50-X11《神託》 コスト0とコスト3以上で置き、コスト2では置かない（Q23030） ===")
for (const [id, cost, want] of [["BS14-012", 0, 1], ["BS33-042", 2, 0], ["BS10-015", 3, 1]] as const) {
    const s = game(`tsukuyomi-oracle-${cost}`)
    s.phase = "main"
    s.turnPlayer = "p1"
    const gw = putGw(s, "p1", TSUKUYOMI, 0)
    s.players.p1.reserve = 20
    s.players.p1.hand = [id]
    refreshLevelAsOverrides(s)
    assert(getCard(id).cost === cost, `${id} はコスト${cost}`)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, `コスト${cost}の対象を召喚する`)
    assert(gw.cores === want, `X11《神託》 コスト${cost}で置くコアは${want}個（実値=${gw.cores}）`)
}

console.log("=== 3. BS50-X11【神域】 自分の効果でスピリットが召喚されたとき、相手のコア1個をリザーブへ ===")
{
    // 動く：自分のターン・自分の効果（神技6）で召喚 → 相手のスピリットのコア1個がリザーブへ。
    // 神技で6個払うので、Lv2を保つ9個から起動する（6個だけだと払った後Lv1になり、Lv2の【神域】は働かない）
    const s = game("tsukuyomi-domain-on", true)
    ownAttackStep(s)
    const gw = putGw(s, "p1", TSUKUYOMI, 9)
    const foe = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.trashCards = [MAGIC_LOW]
    refreshLevelAsOverrides(s)
    const reserveBefore = s.players.p2.reserve
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X11-e2" })
    assert(err === null, `X11 神域の場面：神技6で召喚（err=${err}）`)
    // 選択待ちが出たら答える（任意：置ける）
    // 召喚するカードは選ぶ（トラッシュの魔影1枚）。召喚された盾騎士ガードナーの効果の選択も答える
    for (let i = 0; i < 3 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        const err2 = pc.kind === "card" ? handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) : handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! })
        assert(err2 === null, `X11 神域 選択に答える（err=${err2}）`)
    }
    assert(foe.cores === 1, `X11 神域 自分の効果の召喚で相手のコアが1個減る（実値=${foe.cores}）`)
    assert(s.players.p2.reserve === reserveBefore + 1, "X11 神域 取ったコアは相手のリザーブへ")
}
{
    // 断る場面：「発動しますか」で断ると、相手のコアは減らず、召喚自体は起きている
    const s = game("tsukuyomi-domain-decline", true)
    ownAttackStep(s)
    const gw = putGw(s, "p1", TSUKUYOMI, 9)
    const foe = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.trashCards = [MAGIC_LOW]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X11-e2" }) === null, "X11 神域の断る場面：神技6起動")
    for (let i = 0; i < 5 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        const isDomainAsk = pc.prompt.includes("発動しますか")
        const err3 = pc.kind === "card" ? handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) : isDomainAsk ? handleAction(s, "p1", { type: "resolveChoice" }) : handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! })
        assert(err3 === null, `X11 神域の断る場面：選択に答える（err=${err3}）`)
    }
    assert(foe.cores === 2 && s.players.p2.reserve === 15, "X11 神域 断ると相手のコアは減らない")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MAGIC_LOW), "X11 神域 断っても召喚は起きている")
}
{
    // 動かない：手札からの通常の召喚では起きない（Lv2・自分のターン・メインステップ）
    const s = game("tsukuyomi-domain-normal")
    putGw(s, "p1", TSUKUYOMI, 3)
    const foe = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [VANILLA]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "X11 神域の否定場面：通常の召喚は成立")
    assert(foe.cores === 2 && s.pendingChoice === null, "X11 神域 通常の召喚では相手のコアは減らない")
}

console.log("=== 4. BS50-XX02 配置時：相手の創界神ネクサス1つのコアすべてをボイドへ ===")
{
    const s = game("zeus-place")
    const target = putGw(s, "p2", GW_PLAIN, 3)
    s.players.p1.hand = [ZEUS]
    refreshLevelAsOverrides(s)
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(err === null, `XX02 配置（err=${err}）`)
    assert(target.cores === 0, `XX02 配置時に相手の創界神ネクサスのコアがすべて無くなる（実値=${target.cores}）`)
}

console.log("=== 5. BS50-XX02【神技：3】 【転神】している相手の創界神ネクサス1つを破壊 ===")
{
    // 動く：相手の転神中の創界神ネクサスを破壊（コア3個を払う）
    const s = game("zeus-skill")
    ownAttackStep(s)
    const zeus = putGw(s, "p1", ZEUS, 3)
    const tenshin = putGw(s, "p2", GW_PLAIN, 1)
    tenshin.tenshin = { bp: 5000, until: "turn" }
    refreshLevelAsOverrides(s)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: zeus.instanceId, effectId: "BS50-XX02-e2" })
    assert(err === null, `XX02 神技3 転神中の相手創界神を破壊（err=${err}）`)
    assert(!s.players.p2.field.grandwalkers.some((g) => g.instanceId === tenshin.instanceId), "XX02 神技3 転神中の相手の創界神ネクサスが場から消える")
    assert(zeus.cores === 0, `XX02 神技3 コア3個をボイドに置く（実値=${zeus.cores}）`)
}
{
    // 動かない：【転神】していない相手の創界神ネクサスは選べず、コアも払わない
    const s = game("zeus-skill-plain")
    ownAttackStep(s)
    const zeus = putGw(s, "p1", ZEUS, 3)
    const plain = putGw(s, "p2", GW_PLAIN, 1)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: zeus.instanceId, effectId: "BS50-XX02-e2" }) !== null, "XX02 神技3 転神していない相手創界神は対象にできず起動不可")
    assert(zeus.cores === 3 && s.players.p2.field.grandwalkers.some((g) => g.instanceId === plain.instanceId), "XX02 神技3 不発の場面でコアも相手の創界神も変わらない")
}

console.log("=== 6. BS50-XX02【神域】 お互いのエンドステップ：相手の手札を4枚にする ===")
{
    const s = game("zeus-end")
    putGw(s, "p1", ZEUS, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    endTurn(s)
    // 破棄の後、相手は次のターンのドローで1枚増える（手札6→4→5）
    assert(s.players.p2.hand.length === 5, `XX02 神域 エンドステップで相手の手札が4枚になり、次のドローで5枚（実値=${s.players.p2.hand.length}）`)
    assert(s.log.some((l) => l.includes("ランダムに破棄")), "XX02 神域 相手の手札を内容を見ないで（ランダムに）破棄した")
}
{
    // 動かない：相手の手札が4枚以下なら何もしない
    const s = game("zeus-end-few")
    putGw(s, "p1", ZEUS, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    endTurn(s)
    assert(s.players.p2.hand.length === 4 && !s.log.some((l) => l.includes("ランダムに破棄")), "XX02 神域 手札が4枚以下なら破棄しない（ドロー後4枚）")
}

console.log("=== 1b. BS50-055【アクセル：コスト3(1)】 相手の創界神ネクサス1つのシンボルを0にし、手元に置く ===")
{
    // 動く：手札から黄の軽減1つでコスト3を払い、使ったあと手元に置く
    const s = game("ameriel-accel", true)
    ownAttackStep(s)
    const foeGw = putGw(s, "p2", GW_PLAIN, 0)
    s.players.p1.hand = [AMERIEL]
    refreshLevelAsOverrides(s)
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS50-055-e2" })
    assert(err === null, `055 アクセル使用が通る（err=${err}）`)
    for (let i = 0; i < 3 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        const e4 = pc.kind === "target" ? handleAction(s, "p1", { type: "resolveChoice", instanceId: pc.candidates[0]! }) : handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! })
        assert(e4 === null, `055 アクセル 選択に答える（err=${e4}）`)
    }
    assert(s.players.p1.tegamoto.includes(AMERIEL) && !s.players.p1.hand.includes(AMERIEL), "055 アクセルの後、カードは手元に置かれる")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === foeGw.instanceId), "055 アクセルは相手の創界神ネクサスを破壊しない")
    assert(s.timedEffects.some((r) => JSON.stringify(r).includes("symbolSet") && JSON.stringify(r).includes(foeGw.instanceId)), "055 アクセル：相手の創界神ネクサス1つのシンボルを0にする（このバトルの間）が記録される")
    assert(instanceSymbolCount(foeGw) === 0, "055 アクセル：相手の創界神ネクサスのシンボルが0になる")
}

console.log("=== 7. destroyGrandwalker 形①（同名ごとに残す）が変わっていないこと ===")
{
    // 形①の既存の場面は part2169・part2175・part2211 で確かめる（この part では形②だけ）
    assert(currentLevel(putGw(game("lv-check"), "p1", ZEUS, 1)).level === 2, "XX02 Lv2（コア1）")
}

console.log("すべてのチェックに合格しました 🎉（part2283）")
