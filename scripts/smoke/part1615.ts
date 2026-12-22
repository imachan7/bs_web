// smoke パート1615（BS37 手元から働く効果2種：tegamotoLifeDamageGuard・tegamotoSymbolAsField）
// 対象: BS37-049・BS37-055・BS37-CP03・BS37-060・BS37-061（Q6031・Q6038・Q6093・Q6046・Q6047・Q6049・Q6050）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols, ownFieldOnlySymbolColor, ownSymbolColorCount } from "../../shared/rules"
import { handAbilityEffectiveCost, ownFieldSymbolColors } from "../../shared/cost"

const PENTAN = "BS37-049" // レーシングペンタン（黄・コスト2・手元ライフ減少置換）
const ONKOTTO = "BS37-055" // 猿道士オンコット（黄・コスト4・手元ライフ減少置換）
const MERLIN = "BS37-CP03" // 加速戦士イエロー・マーリン（黄・コスト4・手元ライフ減少置換）
const LAKSHMANA = "BS37-060" // 巨人王子ラクシュマナ（青・コスト1(青1)・手元シンボル）
const SHATRUGHNA = "BS37-061" // 巨人王子シャトルグナ（青・コスト3(青1)・手元シンボル）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BLUE_ACCEL = "BS37-070" // 通常【アクセル】持ち青スピリット（手元シンボルなし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PENTAN).name === "レーシングペンタン" && getCard(PENTAN).type === "spirit", "PENTAN")
    assert(getCard(ONKOTTO).name === "猿道士オンコット" && getCard(ONKOTTO).type === "spirit", "ONKOTTO")
    assert(getCard(MERLIN).name === "加速戦士イエロー・マーリン" && getCard(MERLIN).type === "spirit", "MERLIN")
    assert(getCard(LAKSHMANA).name === "巨人王子ラクシュマナ" && getCard(LAKSHMANA).cost === 1, "LAKSHMANA")
    assert(getCard(SHATRUGHNA).name === "巨人王子シャトルグナ" && getCard(SHATRUGHNA).cost === 3, "SHATRUGHNA")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(BLUE_ACCEL).type === "spirit" && !getCard(BLUE_ACCEL).effects.some((e) => e.kind === "tegamotoSymbolAsField"), "BLUE_ACCEL")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 手元ライフ減少置換：相手の効果で減るとき破棄して1回だけ防ぐ（Q6031・Q6038・Q6093） ===")
{
    for (const guardId of [PENTAN, ONKOTTO, MERLIN]) {
        const s = game(`guard-${guardId}`)
        s.players.p2.tegamoto.push(guardId)
        const src = put(s, "p1", VANILLA, 1)
        // 1回目：相手の効果（lifeCrush 2点）は手元のカードを破棄して防ぐ
        resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 2 })
        assert(s.players.p2.life === 5, `${guardId}: 1回目の相手効果はライフが減らない`)
        assert(s.players.p2.tegamoto.length === 0, `${guardId}: 手元から破棄された`)
        assert(s.players.p2.trashCards.includes(guardId), `${guardId}: トラッシュに置かれた`)
        // 2回目：ターン中継続ではないので、別の相手効果では通常どおり減る（Q6031・Q6038・Q6093）
        resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
        assert(s.players.p2.life === 4, `${guardId}: 2回目の別効果ではライフが減る`)
    }
}

console.log("=== 2. 手元ライフ減少置換：動かない場面（アタックダメージ・自分の効果） ===")
{
    const s = game("guard-not-attack")
    s.turn = 3
    s.players.p2.tegamoto.push(PENTAN)
    const atk = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言成功")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける成功")
    assert(s.players.p2.life === 4, "相手のアタックではライフが減る")
    assert(s.players.p2.tegamoto.includes(PENTAN), "相手のアタックでは手元のカードは破棄されない")

    // 自分の効果で自分のライフを減らすときは発火しない
    const s2 = game("guard-not-own")
    s2.players.p1.tegamoto.push(ONKOTTO)
    const selfSrc = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", selfSrc, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(s2.players.p1.life === 4, "自分の効果によるライフ減少では防がない")
    assert(s2.players.p1.tegamoto.includes(ONKOTTO), "自分の効果では手元のカードは破棄されない")
}

console.log("=== 3. 手元ライフ減少置換：対話あり（選択待ち→破棄する／破棄しない） ===")
{
    // 3a: 破棄を選ぶとライフを守って再開完了
    const s1 = game("guard-interactive-yes", true)
    s1.players.p2.tegamoto.push(PENTAN)
    const src1 = put(s1, "p1", VANILLA, 1)
    resolveAction(s1, "p1", src1, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s1.pendingChoice !== null, "対話ありでは手元破棄の確認で止まる")
    assert(s1.pendingChoice?.pid === "p2", "確認を受けるのはライフを減らされる側（p2）")
    const err1 = handleAction(s1, "p2", { type: "resolveChoice", option: "手元のレーシングペンタンを破棄してライフを守る" })
    assert(err1 === null, `破棄選択の応答成功: ${String(err1)}`)
    assert(s1.pendingChoice === null, "選択待ちが解消")
    assert(s1.players.p2.life === 5, "ライフは減らない")
    assert(s1.players.p2.tegamoto.length === 0 && s1.players.p2.trashCards.includes(PENTAN), "手元からトラッシュへ")

    // 3b: 破棄しないを選ぶと手元に残りライフが減る
    const s2 = game("guard-interactive-no", true)
    s2.players.p2.tegamoto.push(MERLIN)
    const src2 = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.pendingChoice !== null, "対話ありで選択待ちが立つ")
    const err2 = handleAction(s2, "p2", { type: "resolveChoice", option: "破棄しない（ライフを減らす）" })
    assert(err2 === null, `拒否選択の応答成功: ${String(err2)}`)
    assert(s2.pendingChoice === null, "選択待ちが解消")
    assert(s2.players.p2.life === 4, "破棄しない場合はライフが減る")
    assert(s2.players.p2.tegamoto.includes(MERLIN), "手元に残る")
}

console.log("=== 4. 手元シンボル：他カード・アクセル・各種シンボル参照に数えられる（Q6046・Q6049） ===")
{
    const s = game("sym-tegamoto")
    s.players.p1.field.spirits = []
    assert(countSymbols(s.players.p1, ["blue"]) === 0, "手元が空なら青シンボル0")
    s.players.p1.tegamoto.push(LAKSHMANA, SHATRUGHNA)
    assert(countSymbols(s.players.p1, ["blue"]) === 2, "手元の2枚ぶん青シンボル2つ")
    assert(ownFieldSymbolColors(s, "p1").has("blue"), "ownFieldSymbolColors に青が入る")
    assert(ownFieldOnlySymbolColor(s, "p1", "blue") === true, "ownFieldOnlySymbolColor が青のみで成立")
    assert(ownSymbolColorCount(s.players.p1) === 1, "ownSymbolColorCount が1色")
    // 他のカードの召喚コスト軽減（青軽減1の SHATRUGHNA コスト3 → 2）
    assert(effectiveCost(s, "p1", getCard(SHATRUGHNA), false, [], false, true) === 2, "他カードの召喚コスト軽減に効く")
    // 【アクセル】コスト軽減（コスト3(青2) → 青シンボル2つでコスト1）
    assert(handAbilityEffectiveCost(s, "p1", 3, ["blue", "blue"], getCard(SHATRUGHNA)) === 1, "アクセルの軽減にも効く")
}

console.log("=== 5. 手元シンボル：自身の手元からの召喚コストも軽減できる（Q6047・Q6050） ===")
{
    const s = game("sym-self-summon")
    s.players.p1.field.spirits = []
    s.players.p1.reserve = 1 // 維持コア1個のみ（コストが0に軽減されなければ召喚できない）
    s.players.p1.tegamoto.push(LAKSHMANA)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(err === null, `手元のラクシュマナ自身の青シンボルで軽減しコスト0召喚できる: ${String(err)}`)
    assert(s.players.p1.tegamoto.length === 0, "召喚後は手元から消える")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === LAKSHMANA), "フィールドに召喚された")
    assert(s.players.p1.reserve === 0, "コスト0＋維持コア1のみ消費")
}

console.log("=== 6. 手元シンボル：動かない場面（手札・トラッシュ・通常アクセル） ===")
{
    const s = game("sym-negative")
    s.players.p1.field.spirits = []
    s.players.p1.hand.push(LAKSHMANA)
    s.players.p1.trashCards.push(SHATRUGHNA)
    s.players.p1.tegamoto.push(BLUE_ACCEL)
    assert(countSymbols(s.players.p1, ["blue"]) === 0, "手札・トラッシュ・通常手元カードはシンボルに数えない")
    assert(!ownFieldSymbolColors(s, "p1").has("blue"), "ownFieldSymbolColors にも入らない")
}

console.log("=== 7. 5枚の【アクセル】使用でオープンして手元へ置かれる ===")
{
    // メイン【アクセル】：BS37-060（2ドロー2破棄→手元）、BS37-CP03（3オープン→手元）
    const s = game("accel-main")
    s.players.p1.hand = [LAKSHMANA, MERLIN, VANILLA, VANILLA]
    s.players.p1.deck = [PENTAN, VANILLA, VANILLA, VANILLA, VANILLA]
    const e1 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-060-e2" })
    assert(e1 === null && s.players.p1.tegamoto.includes(LAKSHMANA), `BS37-060 アクセル成功: ${String(e1)}`)
    const merlinIdx = s.players.p1.hand.indexOf(MERLIN)
    const e2 = handleAction(s, "p1", { type: "useHandAbility", handIndex: merlinIdx, effectId: "BS37-CP03-e2" })
    assert(e2 === null && s.players.p1.tegamoto.includes(MERLIN), `BS37-CP03 アクセル成功: ${String(e2)}`)
}

console.log("すべてのチェックに合格しました 🎉（part1615）")
