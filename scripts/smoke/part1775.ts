// smoke パート1775（BS35・BS37 の見直し不具合修正：BS37-010 / 027 / 045 / 054 / X01 / CP01-03 / BS35-041 / 039）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    giveBp,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TIGER = "BS37-010" // 庚獣ゴールデン・アクセル・タイガー（赤・コスト6・十冠）
const BEAR = "BS37-072" // 熊魔神（赤・異魔神ブレイヴ・コスト4・右左合体条件コスト4以上）
const BEETLE = "BS37-027" // ヒルスビートル（緑・コスト3）
const TRIKERA = "BS37-045" // 恐竜機トリケラ・ビークル（白・コスト5）
const ANGADA = "BS37-054" // 庚の猿王子アンガダ（黄・コスト4）
const REVOL = "BS37-X01" // 寅の十二神皇リボル・ティーガ（赤・コスト7・神皇）
const CP01 = "BS37-CP01" // 加速戦士リボル・レッド（赤・アクセル）
const CP02 = "BS37-CP02" // 加速戦士ゲイル・グリーン（緑・アクセル）
const CP03 = "BS37-CP03" // 加速戦士イエロー・マーリン（黄・アクセル）
const ZEX5 = "BS35-041" // 天魔王ゴッド・ゼクス -伍ノ型-（白・コスト5）
const ZEX_BASE = "SD32-X02" // 天魔王ゴッド・ゼクス（6色・コスト8）
const BAT = "BS37-014" // ミストバット（紫・コスト2）
const IBERI_BASE = "BS35-038" // 己械人アイベリクセン（白・コスト4）
const IBERI_MODE = "BS35-039" // 己械人アイベリクセン -機獣モード-（白・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TIGER).name === "庚獣ゴールデン・アクセル・タイガー", "BS37-010")
    assert(getCard(BEAR).name === "熊魔神" && getCard(BEAR).type === "brave", "BS37-072")
    assert(getCard(BEETLE).name === "ヒルスビートル", "BS37-027")
    assert(getCard(TRIKERA).name === "恐竜機トリケラ・ビークル", "BS37-045")
    assert(getCard(ANGADA).name === "庚の猿王子アンガダ", "BS37-054")
    assert(getCard(REVOL).name === "寅の十二神皇リボル・ティーガ", "BS37-X01")
    assert(getCard(CP01).name === "加速戦士リボル・レッド", "BS37-CP01")
    assert(getCard(CP02).name === "加速戦士ゲイル・グリーン", "BS37-CP02")
    assert(getCard(CP03).name === "加速戦士イエロー・マーリン", "BS37-CP03")
    assert(getCard(ZEX5).name === "天魔王ゴッド・ゼクス -伍ノ型-", "BS35-041")
    assert(getCard(ZEX_BASE).name === "天魔王ゴッド・ゼクス", "SD32-X02")
    assert(getCard(IBERI_BASE).name === "己械人アイベリクセン", "BS35-038")
    assert(getCard(IBERI_MODE).name === "己械人アイベリクセン -機獣モード-", "BS35-039")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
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

function answerYes(s: GameState, pid: PlayerId): void {
    assert(s.pendingChoice !== null, "選択待ちが出ている")
    if (s.pendingChoice?.kind === "option") {
        const opt = s.pendingChoice.options?.[0]
        if (opt !== undefined) handleAction(s, pid, { type: "resolveChoice", option: opt })
    }
}

function answerNo(s: GameState, pid: PlayerId): void {
    assert(s.pendingChoice !== null, "選択待ちが出ている")
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, pid, { type: "resolveChoice" })
    }
}

console.log("=== 1. BS37-010-e1：できる。そうしたとき＋効果発揮後の手元置き ===")
{
    // 動く場面：BP5000以下の相手スピリットを破壊 → 自分の系統：「十冠」スピリット回復 → 手元に置く
    const s = game("tiger-e1-ok")
    const ally = put(s, "p1", TIGER, 1)
    ally.isRested = true
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TIGER]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-010-e1" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "1a: BP5000以下の相手を破壊した")
    assert(s.players.p1.field.spirits.find((x) => x.instanceId === ally.instanceId)?.isRested === false, "1a: 破壊したので系統：十冠スピリットが回復した")
    assert(s.players.p1.tegamoto.includes(TIGER), "1a: 効果発揮後に手元に置かれた")
}
{
    // 動かない（破壊しない）場面1：相手スピリット不在でも手元には置かれ、回復はしない
    const s = game("tiger-e1-no-target")
    const ally = put(s, "p1", TIGER, 1)
    ally.isRested = true
    s.players.p1.hand = [TIGER]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-010-e1" })
    assert(ally.isRested === true, "1b: 破壊していないので回復しない")
    assert(s.players.p1.tegamoto.includes(TIGER), "1b: 破壊しなくても手元に置かれる")
}
{
    // 動かない（破壊しない）場面2：interactiveTargets で破壊をスキップしても回復せず手元に置かれる
    const s = game("tiger-e1-skip", true)
    const ally = put(s, "p1", TIGER, 1)
    ally.isRested = true
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TIGER]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-010-e1" })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "1c: 任意破壊の対象選択待ちが出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "1c: スキップしたので相手は破壊されない")
    assert(ally.isRested === true, "1c: 破壊していないので回復しない")
    assert(s.players.p1.tegamoto.includes(TIGER), "1c: スキップしても手元に置かれる")
}

console.log("=== 2. BS37-010-e2/e3：ことで＋ターンに1回（使い切り後は破壊も不可） ===")
{
    const s = game("tiger-e2-once")
    const tiger = put(s, "p1", TIGER, 3) // Lv2
    const bear = put(s, "p1", BEAR, 0)
    handleAction(s, "p1", { type: "combineBrave", braveInstanceId: bear.instanceId, hostInstanceId: tiger.instanceId })
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const opp3 = put(s, "p2", VANILLA, 1)
    // アタックステップへ
    handleAction(s, "p1", { type: "nextPhase" })
    // 1回目のアタック：BP10000以下を1体破壊して回復（熊魔神が左合体ならさらに1体バウンス、右合体なら真・激突）
    const oppCountBefore1 = s.players.p2.field.spirits.length
    handleAction(s, "p1", { type: "attack", instanceId: tiger.instanceId })
    assert(s.players.p2.field.spirits.length < oppCountBefore1, "2a: 1回目は相手スピリットを破壊した")
    assert(tiger.isRested === false, "2a: 1回目は自身が回復した")
    // バトルを終わらせる（フラッシュパス→相手ブロックまたはライフ受け）
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    if (s.battle !== null) {
        const blocker = s.players.p2.field.spirits[0]
        if (blocker !== undefined && !blocker.isRested) {
            handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
            handleAction(s, "p2", { type: "pass" })
            handleAction(s, "p1", { type: "pass" })
        } else {
            handleAction(s, "p2", { type: "takeLife" })
        }
    }
    // 2回目のアタック用に BP6000（熊魔神の左合体時BP5000以下バウンスは対象外、BS37-010-e2のBP10000以下破壊のみ対象）を置く
    const oppTarget = put(s, "p2", IBERI_MODE, 2)
    // 2回目のアタック：回復をすでに使い切っているので破壊も起きない
    handleAction(s, "p1", { type: "attack", instanceId: tiger.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "2b: 2回目はターンに1回を使い切っているため破壊も起きない")
    assert(tiger.isRested === true, "2b: 2回目は回復しない")
    void opp1
    void opp2
    void opp3
}

console.log("=== 3. BS37-045-e1：できる。そうしたとき（手札戻し） ===")
{
    // 動く場面：相手バウンス → 自分の【アクセル】持ちバウンス
    const s = game("trikera-ok")
    const tri = put(s, "p1", TRIKERA, 1)
    const accelAlly = put(s, "p1", CP01, 1)
    const opp = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: tri.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "3a: 相手スピリットを手札に戻した")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === accelAlly.instanceId), "3a: 自分のアクセル持ちスピリットも手札に戻した")
    assert(s.players.p1.hand.includes(CP01), "3a: 自分のアクセル持ちが手札にある")
}
{
    // 動く場面（後半不在でも可）：自分のアクセル持ちがいなくても相手を戻せる
    const s = game("trikera-no-accel")
    const tri = put(s, "p1", TRIKERA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: tri.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "3b: 自分のアクセル持ち不在でも相手をバウンスできる")
}
{
    // 動かない場面（対話ありで断る）：相手を戻さないので自分のアクセル持ちも戻らない
    const s = game("trikera-decline", true)
    const tri = put(s, "p1", TRIKERA, 1)
    const accelAlly = put(s, "p1", CP01, 1)
    const opp = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: tri.instanceId })
    assert(s.pendingChoice?.kind === "option", "3c: 相手を手札に戻すか確認が出る")
    answerNo(s, "p1")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "3c: 断ったので相手は場に残る")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === accelAlly.instanceId), "3c: 戻していないので自分のアクセル持ちも場に残る")
}

console.log("=== 4. BS37-027-e2：できる。そうしたとき（手元召喚＋コア+2） ===")
{
    // 動く場面：手元の緑アクセル持ちを召喚 → ボイドからコア2個
    const s = game("beetle-ok")
    s.players.p1.hand = [BEETLE]
    s.players.p1.tegamoto = [CP02]
    const totalCores = () => s.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0) + s.players.p1.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CP02), "4a: 手元の緑アクセル持ちを召喚した")
    assert(s.players.p1.tegamoto.length === 0, "4a: 手元から出た")
    // 初期リザーブ12 - BEETLEコスト3 + BEETLE-e2コア2 + CP02-e2召喚時コア1 = 12
    assert(totalCores() === 12, `4a: 召喚したのでボイドからコア2個が増えた（実測: ${totalCores()}）`)
}
{
    // 動かない場面（対話ありで断る）：手元召喚をスキップ → コア+2も起きない
    const s = game("beetle-decline", true)
    s.players.p1.hand = [BEETLE]
    s.players.p1.tegamoto = [CP02]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "4b: 手元からの任意召喚の選択待ちが出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === CP02), "4b: スキップしたので召喚されない")
    assert(s.players.p1.tegamoto.includes(CP02), "4b: 手元に残っている")
    const totalCores = s.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0) + s.players.p1.reserve
    assert(totalCores === 9, `4b: 召喚していないのでコアは増えない（実測: ${totalCores}）`)
}

console.log("=== 5. BS37-CP01/02/03：オープンできる（任意確認あり） ===")
for (const [cardId, effectId] of [
    [CP01, "BS37-CP01-e1"],
    [CP02, "BS37-CP02-e1"],
    [CP03, "BS37-CP03-e2"],
] as const) {
    // 承認してオープンする場面（デッキの上は先頭 index 0）
    const sYes = game(`cp-yes-${cardId}`, true)
    sYes.players.p1.hand = [cardId]
    sYes.players.p1.deck = [CP01, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(sYes, "p1", { type: "useHandAbility", handIndex: 0, effectId })
    assert(sYes.pendingChoice?.kind === "option", `5a(${cardId}): オープンするか確認が出る`)
    answerYes(sYes, "p1")
    // 残ったカードをデッキ下に戻す順序選択（interactiveTargets=true）を完了する
    // 順番選択（#1784）は order で1回に全部返す（今の順のまま）
    if (sYes.pendingChoice?.orderPick) handleAction(sYes, "p1", { type: "resolveChoice", order: [...sYes.pendingChoice.orderPick.keys] })
    assert(sYes.players.p1.hand.includes(CP01), `5a(${cardId}): オープンしたアクセル持ちが手札に加わった`)
    assert(sYes.players.p1.deck.length === 4, `5a(${cardId}): 残った2枚がデッキ下に戻った`)
    assert(sYes.players.p1.tegamoto.includes(cardId), `5a(${cardId}): 効果発揮後に手元に置かれた`)

    // 断ってオープンしない場面
    const sNo = game(`cp-no-${cardId}`, true)
    sNo.players.p1.hand = [cardId]
    sNo.players.p1.deck = [CP01, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(sNo, "p1", { type: "useHandAbility", handIndex: 0, effectId })
    assert(sNo.pendingChoice?.kind === "option", `5b(${cardId}): オープンするか確認が出る`)
    answerNo(sNo, "p1")
    assert(sNo.players.p1.hand.length === 0, `5b(${cardId}): 断ったので手札に加わらない`)
    assert(sNo.players.p1.deck.length === 5 && sNo.players.p1.deck[0] === CP01, `5b(${cardId}): 断ったのでデッキは動かない`)
    assert(sNo.players.p1.tegamoto.includes(cardId), `5b(${cardId}): 断っても手元に置かれる`)
}

console.log("=== 6. BS37-054-e2：onlyRecordNewlyZero（すでにBP0なら破壊しない） ===")
{
    // 動く場面：BP1000 の相手スピリットが BP-5000 で新たに0になり破壊される
    const s = game("angada-newly-zero", true)
    put(s, "p1", ANGADA, 2) // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [TIGER]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" }) // フラッシュ優先権を自分へ
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-010-e1" })
    handleAction(s, "p1", { type: "resolveChoice" }) // TIGER の任意破壊をスキップ
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "6a: 新たにBP0になった相手スピリットを破壊した")
}
{
    // 動かない場面：すでに BP0 になっている相手スピリットには BP-5000 しても破壊されない
    const s = game("angada-already-zero", true)
    put(s, "p1", ANGADA, 2) // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    giveBp(s, opp, -1000) // すでに BP0
    assert(effectiveBp(s, "p2", opp) === 0, "6b: 事前にBP0になっている")
    s.players.p1.hand = [TIGER]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-010-e1" })
    handleAction(s, "p1", { type: "resolveChoice" }) // TIGER の破壊はスキップ
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "6b: すでにBP0だったので破壊されない")
}

console.log("=== 7. BS37-X01-e2/e3：自分のほかのスピリットの【砲撃】でライフが減らなかったとき ===")
{
    // 動く場面：Lv1のAが【砲撃】でライフ減らず → Lv2の別スピリットBのe3が発揮し自分の赤BP+10000
    const s = game("revol-other-hogeki")
    s.players.p1.soulCore = { zone: "life" }
    const revolA = put(s, "p1", REVOL, 1) // Lv1（e3 を持たない）
    const revolB = put(s, "p1", REVOL, 3) // Lv2（e3 を持つ）
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA] // 非神皇・非十冠なのでライフ減らず
    const bpBefore = effectiveBp(s, "p1", revolB)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: revolA.instanceId })
    assert(s.players.p2.life === 5, "7a: 相手のライフは減っていない")
    assert(effectiveBp(s, "p1", revolB) === bpBefore + 10000, `7a: 別スピリットの【砲撃】に反応してBP+10000（前:${bpBefore}, 後:${effectiveBp(s, "p1", revolB)}）`)
}
{
    // 動かない場面：Aの【砲撃】で相手のライフが減ったときはBのe3は発揮しない
    const s = game("revol-reduced")
    s.players.p1.soulCore = { zone: "life" }
    const revolA = put(s, "p1", REVOL, 1) // Lv1
    const revolB = put(s, "p1", REVOL, 3) // Lv2
    s.players.p1.deck = [TIGER, VANILLA, VANILLA] // 先頭（デッキ上）に十冠1枚でライフ1減少
    const bpBefore = effectiveBp(s, "p1", revolB)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: revolA.instanceId })
    assert(s.players.p2.life === 4, "7b: 相手のライフが1減った")
    assert(effectiveBp(s, "p1", revolB) === bpBefore, "7b: ライフが減ったのでBP+10000は起きない")
}

console.log("=== 8. BS35-041-e2：ターンに1回は回復のみ、六天連鎖は回数制限を受けない ===")
{
    const s = game("zex5-rokuten")
    const zex5 = put(s, "p1", ZEX5, 2) // Lv2（白のみ＝1色）
    const allyZex = createInstance(ZEX_BASE, s.turn, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    // 1回目のアタック（1色のみ）：回復を使い切る。六天連鎖は不成立
    handleAction(s, "p1", { type: "attack", instanceId: zex5.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(zex5.isRested === false, "8a: 1回目はターンに1回の回復が発揮した")
    // ここで別ゴッド・ゼクスと赤・紫・緑・黄のスピリットを並べてシンボル5色以上にし、2回目のアタックへ
    s.players.p1.field.spirits.push(allyZex)
    put(s, "p1", VANILLA, 1) // 赤
    put(s, "p1", BAT, 1) // 紫
    put(s, "p1", BEETLE, 1) // 緑
    put(s, "p1", ANGADA, 1) // 黄
    refreshLevelAsOverrides(s)
    assert(!timedHas(s, allyZex, "unblockable"), "8b: 2回目アタック前はまだアンブロッカブルではない")
    handleAction(s, "p1", { type: "attack", instanceId: zex5.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(zex5.isRested === true, "8b: 2回目は回復がターンに1回を使い切っているので疲労のまま")
    assert(timedHas(s, allyZex, "unblockable"), "8b: 2回目でも六天連鎖は回数制限を受けずに発揮する")
}

console.log("=== 9. BS35-039-e3：カード名完全一致（己械人アイベリクセン） ===")
{
    // 動く場面：手札に BS35-038（己械人アイベリクセン）があれば召喚できる
    const s = game("iberi-exact-ok")
    const mode = put(s, "p1", IBERI_MODE, 2) // Lv2
    s.players.p1.hand = [IBERI_BASE]
    destroySpirit(s, "p1", mode.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === IBERI_BASE), "9a: 完全一致の己械人アイベリクセンを召喚した")
}
{
    // 動かない場面：手札に BS35-039（己械人アイベリクセン -機獣モード-）しか無ければ召喚されない
    const s = game("iberi-partial-ng")
    const mode = put(s, "p1", IBERI_MODE, 2) // Lv2
    s.players.p1.hand = [IBERI_MODE]
    destroySpirit(s, "p1", mode.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === IBERI_MODE), "9b: 部分一致の機獣モードは召喚されない")
    assert(s.players.p1.hand.includes(IBERI_MODE), "9b: 手札に残ったまま")
}

console.log("すべてのチェックに合格しました 🎉（part1775）")
