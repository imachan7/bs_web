// smoke パート1293（BS29 u03：N2 skipHostUTrigger・N3 uTriggerHitReplace/uTriggerRepeat・
// F5① uTriggerForceCritical・F5② ultimateInstanceId＋timedEffect.target:"event"・
// F5③ targetKindsGrant＋段4の印・F5④ summon.maxCount）
import {
    act,
    assert,
    answerCoreLevel,
    answerPayConfirm,
    bpBuffOf,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    fireTrigger,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const YELLOW1 = "BS02-053" // 妖精ターニャ（黄・コスト1）
const WHITE1 = "BS01-074" // バーサーカー・ガン（白・コスト1）
const RED5 = "BS01-016" // スケルトン・ジョウ（赤・コスト5）
const PURPLE1 = "BS01-027" // ウィル・オーブ（紫シンボル1つ・コスト1）
const MAGIC2 = "BS02-088" // クロスファイア（赤・マジック・コスト2）
const GUARD = "BS28-079" // シャットアウト（白・コスト4・【トリガーカウンター】ヒット札が白ならガード）
const MIRROR = "BS26-080" // イリュージョンミラー（黄・マジック・コスト4・【トリガーカウンター】ヒット効果の「相手」を「自分」に読み替える）
const WARDEN = "BS25-X06" // アルティメット・グラン・ウォーデン（白・コスト8・Uトリガーのヒット効果に if {uTriggerHitCost} のクリティカルヒット）
const GAIA = "BS25-X03" // アルティメット・ガイ・アスラ（赤・コスト8・Uトリガーに hitBonus（pick：スピリット））
const SEIBER = "BS27-X03" // 聖龍皇アルティメット・セイバー（赤・コスト7・ブロック時Uトリガー Lv4-5）
const B055 = "BS29-055" // 星騎槍ガクルックス
const B059 = "BS29-059" // 星獣槍シリウス
const B063 = "BS29-063" // 金星神剣ヴィーナスサーベル
const B002 = "BS29-002" // リューマン・ルクス
const X03 = "BS29-X03" // 究極輝神アルティメット・オーバーレイ
const X06 = "BS29-X06" // アルティメット・グリフォン
const X07 = "BS29-X07" // 火星神剣マーズブリンガー
const M080 = "BS29-080" // アブソリュートゼロ
const B076 = "BS29-076" // バインディングツリー
const N082 = "BS27-082" // ディフェンスネビュラ
const V061 = "BS26-061" // 乙女星鎧ヴァルゴブレイヴ
const S048 = "BS29-048" // アルティメット・シリマナイト
const C065 = "BS28-065" // アルティメット・シーザー

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putCombined(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    assert(act(s, pid, { type: "attack", instanceId: inst.instanceId }) === null, "アタック宣言が通る")
}
// option の選択待ちに、部分一致で答える
function answerOptionContaining(s: GameState, pid: PlayerId, sub: string): void {
    const pc = s.pendingChoice
    assert(pc !== undefined && pc !== null && pc.kind === "option", `option の選択待ちがある（${sub}）`)
    const opt = pc!.options?.find((o) => o.includes(sub))
    assert(opt !== undefined, `選択肢に「${sub}」を含むものがある (${pc!.options?.join(" / ")})`)
    assert(act(s, pid, { type: "resolveChoice", option: opt! }) === null, `「${opt}」を選ぶ`)
}
// target の選択待ちに、指定した個体で答える
function answerTarget(s: GameState, pid: PlayerId, instanceId: string): void {
    const pc = s.pendingChoice
    assert(pc !== undefined && pc !== null && pc.kind === "target", "target の選択待ちがある")
    assert(act(s, pid, { type: "resolveChoice", instanceId }) === null, "対象を選ぶ")
}
// 非対話でバトルを最後まで進める（フラッシュはパス、ブロックせずライフで受ける）
function finishBattle(s: GameState, defender: PlayerId): void {
    for (let guard = 0; guard < 60 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            else act(s, pc.pid, { type: "resolveChoice" })
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
            continue
        }
        const e = act(s, defender, { type: "takeLife" })
        if (e) throw new Error(`バトルが進まない: ${e}`)
    }
    assert(!s.battle, "バトルが終わった")
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(B055).name === "星騎槍ガクルックス", "055は星騎槍ガクルックス")
    assert(getCard(B059).name === "星獣槍シリウス", "059は星獣槍シリウス")
    assert(getCard(B063).name === "金星神剣ヴィーナスサーベル", "063は金星神剣ヴィーナスサーベル")
    assert(getCard(B002).name === "リューマン・ルクス", "002はリューマン・ルクス")
    assert(getCard(X03).name === "究極輝神アルティメット・オーバーレイ", "X03は究極輝神アルティメット・オーバーレイ")
    assert(getCard(X06).name === "アルティメット・グリフォン", "X06はアルティメット・グリフォン")
    assert(getCard(X07).name === "火星神剣マーズブリンガー", "X07は火星神剣マーズブリンガー")
    assert(getCard(M080).name === "アブソリュートゼロ", "080はアブソリュートゼロ")
    assert(getCard(B076).name === "バインディングツリー", "076はバインディングツリー")
    assert(getCard(N082).name === "ディフェンスネビュラ", "082はディフェンスネビュラ")
    assert(getCard(S048).name === "アルティメット・シリマナイト", "048はアルティメット・シリマナイト")
    assert(getCard(C065).name === "アルティメット・シーザー", "065はアルティメット・シーザー")
    assert(JSON.stringify(getCard(C065).effects).includes("hitOncePerGameByName"), "065のUトリガーは同名ゲーム中1回")
    assert(JSON.stringify(getCard(B055).effects).includes("skipHostUTrigger"), "055-3は skipHostUTrigger の pay")
    assert(JSON.stringify(getCard(B059).effects).includes("skipHostUTrigger"), "059-3は skipHostUTrigger の pay")
    assert(getCard(X07).effects.some((e) => e.kind === "uTriggerHitReplace"), "X07-3は uTriggerHitReplace")
    assert(getCard(X06).effects.some((e) => e.kind === "uTriggerRepeat"), "X06-4は uTriggerRepeat")
    assert(getCard(B063).effects.some((e) => e.kind === "uTriggerForceCritical"), "063-2は uTriggerForceCritical")
    assert(getCard(B002).effects.some((e) => e.kind === "targetKindsGrant"), "002-2は targetKindsGrant")
    assert(JSON.stringify(getCard(X03).effects).includes("maxCount"), "X03-1の summon は maxCount を持つ")
}

console.log("=== N2 動く：ブレイヴ側を先に解決すると、待機中のUトリガーを支払いに使えて BP+7000 ===")
{
    const s = game("part1293-n2-a", true)
    const x03 = put(s, "p1", X03, 3)
    putCombined(s, "p1", x03, B055)
    put(s, "p2", VANILLA, 4)
    attack(s, "p1", x03)
    answerOptionContaining(s, "p1", "ガクルックス")
    answerPayConfirm(s, "p1")
    assert(s.players.p1.hand.length === 1, "055-3で1枚ドローした")
    assert(bpBuffOf(s, x03) === 7000, "055-3の BP+7000 がホストに付いた")
    assert(s.players.p2.deck.length === 40, "Uトリガーは発揮されなかった（札を置いていない）")
}

console.log("=== N2 動かない：ホストのUトリガーを先に解決すると、支払いに使えない（Q19363） ===")
{
    const s = game("part1293-n2-b")
    const x03 = put(s, "p1", X03, 3)
    putCombined(s, "p1", x03, B055)
    put(s, "p2", VANILLA, 4)
    attack(s, "p1", x03)
    assert(s.players.p2.field.spirits.length === 0, "ホストのUトリガーが先に解決され、相手スピリットが破壊された")
    assert(s.players.p2.deck.length === 39, "Uトリガーが札を1枚置いた")
    assert(s.players.p1.hand.length === 1, "055-3で1枚ドローした")
    assert(bpBuffOf(s, x03) === 0, "Uトリガーが済んでいるので支払えず、BP+7000 は付かない")
}

console.log("=== N2 動かない：スピリットのホストにはUトリガーがないので支払えない ===")
{
    const s = game("part1293-n2-c")
    const host = put(s, "p1", RED5, 5)
    putCombined(s, "p1", host, B055)
    attack(s, "p1", host)
    assert(s.players.p1.hand.length === 1, "055-3で1枚ドローした")
    assert(bpBuffOf(s, host) === 0, "ホストにUトリガーがないので支払えず、BP+7000 は付かない")
}

console.log("=== N3 X07-3 動く：ヒット札がすべてコスト4以下なら置き換えられ、ターン終了時に3体回復＋追加アタック ===")
{
    const s = game("part1293-x073-a")
    const x06 = put(s, "p1", X06, 2)
    const x03 = put(s, "p1", X03, 1)
    const seiber = put(s, "p1", SEIBER, 1)
    putCombined(s, "p1", x06, X07)
    x03.isRested = true
    seiber.isRested = true
    const opp = put(s, "p2", VANILLA, 4)
    attack(s, "p1", x06)
    assert(opp.cores === 4, "置き換えたのでヒット効果のコア除去は発揮されなかった")
    assert(s.players.p2.deck.length === 39, "Uトリガーが札を1枚置いた")
    assert(s.turnEndActions !== undefined && s.turnEndActions.length === 1, "ターン終了時の効果が予約された")
    finishBattle(s, "p2")
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターン終了が通る")
    assert(s.phase === "attack" && s.turnPlayer === "p1", "追加アタックステップに入った（ターン終了時効果）")
    assert(!x06.isRested && !x03.isRested && !seiber.isRested, "3体のアルティメットが回復した")
}

console.log("=== N3 X07-3：置き換えても hitBonus は残る ===")
{
    const s = game("part1293-x073-b")
    const gaia = put(s, "p1", GAIA, 3)
    putCombined(s, "p1", gaia, X07)
    const ownSpirit = put(s, "p1", VANILLA, 2)
    s.players.p1.trashCards.push(VANILLA)
    put(s, "p2", VANILLA, 4)
    attack(s, "p1", gaia)
    assert(ownSpirit.cores === 2, "置き換えたのでヒット効果のコア移動は発揮されなかった")
    assert(gaia.cores === 3, "ガイ・アスラのコアは増えていない")
    assert(s.players.p1.hand.includes(VANILLA), "hitBonusでトラッシュのスピリットが手札に戻った")
    assert(!s.players.p1.trashCards.includes(VANILLA), "トラッシュからスピリットが減った")
    assert(s.turnEndActions !== undefined && s.turnEndActions.length === 1, "ターン終了時の効果が予約された")
}

console.log("=== N3 X07-3 動かない：ヒット札にコスト5以上があると置き換えが出ない ===")
{
    const s = game("part1293-x073-c")
    s.players.p2.deck = [RED5, ...Array.from({ length: 39 }, () => VANILLA)]
    const x06 = put(s, "p1", X06, 2)
    putCombined(s, "p1", x06, X07)
    const opp = put(s, "p2", VANILLA, 4)
    attack(s, "p1", x06)
    assert(opp.cores === 3, "置き換えが出ず、ヒット効果のコア除去が発揮された")
    assert(s.players.p2.deck.length === 39, "Uトリガーが札を1枚置いた")
    assert((s.turnEndActions ?? []).length === 0, "ターン終了時の効果は予約されなかった")
}

console.log("=== N3 X07-3 動かない：断るとヒット効果が発揮され、ターン1回は使われない ===")
{
    const s = game("part1293-x073-d", true)
    const x06 = put(s, "p1", X06, 2)
    putCombined(s, "p1", x06, X07)
    const opp = put(s, "p2", VANILLA, 4)
    attack(s, "p1", x06)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "置き換えの質問が出た")
    assert(
        (s.pendingChoice!.options ?? []).includes("置き換える") && (s.pendingChoice!.options ?? []).includes("置き換えない"),
        "置き換える／置き換えないの選択肢がある",
    )
    answerOptionContaining(s, "p1", "置き換えない")
    assert(opp.cores === 3, "断ったのでヒット効果のコア除去が発揮された")
    assert((s.turnEndActions ?? []).length === 0, "断ったのでターン終了時の効果は予約されなかった")
    fireTrigger(s, "p1", x06, "onAttack")
    assert(
        s.pendingChoice !== null && s.pendingChoice.kind === "option" && (s.pendingChoice.options ?? []).includes("置き換える"),
        "断ったあとでも、同じターンの次のUトリガーで置き換えの質問が出る",
    )
    answerOptionContaining(s, "p1", "置き換えない")
    assert(opp.cores === 2, "2回目のヒット効果も発揮された")
}

console.log("=== N3 X07-3 動かない：合体アタック時でないUトリガーでは置き換えが出ない ===")
{
    const s = game("part1293-x073-e")
    s.turnPlayer = "p2"
    const seiber = put(s, "p1", SEIBER, 3)
    putCombined(s, "p1", seiber, X07)
    const attacker = put(s, "p2", VANILLA, 1)
    attack(s, "p2", attacker)
    assert(declareBlock(s, "p1", seiber.instanceId) === null, "セイバーでブロックできる")
    for (let guard = 0; guard < 60 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            else act(s, pc.pid, { type: "resolveChoice" })
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
            continue
        }
        break
    }
    assert(!s.battle, "ブロックのバトルが終わった")
    assert(s.players.p2.deck.length === 39, "ブロック時Uトリガーが札を1枚置いた")
    assert((s.turnEndActions ?? []).length === 0, "ブロック時のUトリガーでは置き換えは出ない")
}

console.log("=== N3 X07-3：追加アタックステップではターン1回が復活せず、置き換えは出ない（Q20491） ===")
{
    const s = game("part1293-x073-f")
    const x06 = put(s, "p1", X06, 2)
    const x03 = put(s, "p1", X03, 1)
    const seiber = put(s, "p1", SEIBER, 1)
    putCombined(s, "p1", x06, X07)
    x03.isRested = true
    seiber.isRested = true
    const opp = put(s, "p2", VANILLA, 4)
    attack(s, "p1", x06)
    assert((s.turnEndActions ?? []).length === 1, "1回目のアタックでターン終了時の効果が予約された")
    finishBattle(s, "p2")
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターン終了が通る")
    assert(s.phase === "attack" && s.turnPlayer === "p1", "追加アタックステップに入った")
    assert(!x06.isRested, "X06が回復した")
    attack(s, "p1", x06)
    assert(s.players.p2.deck.length === 38, "追加アタックステップでもUトリガーは発揮された（札を合計2枚置いた）")
    assert(opp.cores === 3, "置き換えが出ず、ヒット効果のコア除去が発揮された")
    assert((s.turnEndActions ?? []).length === 0, "ターン終了時の効果は新たに予約されなかった（ターン1回は復活しない）")
}

console.log("=== N3 X06-4：紫シンボルの数だけ追加で発揮する ===")
{
    const run = (seed: string, purples: number, expectFirings: number): void => {
        const s = game(seed)
        const x06 = put(s, "p1", X06, 2)
        putCombined(s, "p1", x06, B063)
        for (let i = 0; i < purples; i++) put(s, "p1", PURPLE1, 1)
        const opp = put(s, "p2", VANILLA, 10)
        attack(s, "p1", x06)
        assert(opp.cores === 10 - expectFirings, `紫${purples}個で ${expectFirings} 回発揮され、相手のコアが ${10 - expectFirings} 個になった`)
        assert(s.players.p2.deck.length === 40 - expectFirings, `札を ${expectFirings} 枚置いた`)
    }
    run("part1293-x064-2", 2, 3)
    run("part1293-x064-1", 1, 2)
    run("part1293-x064-0", 0, 1)
}

console.log("=== N3 X06-4：1回目がガードされても、追加の発揮はする（Q19361） ===")
{
    const s = game("part1293-x064-g", true)
    s.players.p2.deck = [WHITE1, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.hand = [GUARD]
    const x06 = put(s, "p1", X06, 2)
    putCombined(s, "p1", x06, B063)
    put(s, "p1", PURPLE1, 1)
    const opp = put(s, "p2", VANILLA, 10)
    attack(s, "p1", x06)
    answerOptionContaining(s, "p2", "発動する")
    answerOptionContaining(s, "p2", "支払う")
    assert(opp.cores === 9, "ガードされた1回目ではコアは減らず、2回目のヒットで1個減った")
    assert(s.players.p2.deck.length === 38, "札を2枚置いた（2回発揮された）")
}

console.log("=== N3 X06-4：途中で紫シンボルが減ると、数え直した数までで止まる（Q19362） ===")
{
    const s = game("part1293-x064-mirror", true)
    const x06 = put(s, "p1", X06, 2)
    putCombined(s, "p1", x06, B063)
    const orb1 = put(s, "p1", PURPLE1, 1)
    const orb2 = put(s, "p1", PURPLE1, 1)
    s.players.p2.hand = [MIRROR]
    const opp = put(s, "p2", VANILLA, 10)
    attack(s, "p1", x06)
    // 1回目の段3でイリュージョンミラーを使われ、ヒット効果が反転して自分のウィル・オーブが消滅する（紫2→1）
    answerOptionContaining(s, "p2", "発動する")
    answerOptionContaining(s, "p2", "支払う")
    answerTarget(s, "p1", orb1.instanceId)
    // 数え直し（紫1個・済んだ追加0回）で2回目は発揮する。反転は続くので、もう1体も消滅する（紫1→0）
    answerTarget(s, "p1", orb2.instanceId)
    // 数え直し（紫0個・済んだ追加1回）で3回目は発揮しない
    assert(s.pendingChoice === null, "3回目のUトリガーは発揮しなかった")
    assert(s.players.p2.deck.length === 38, "札を2枚置いた（合計2回発揮。紫が減らなければ3回発揮される）")
    assert(s.players.p1.field.spirits.length === 0, "ウィル・オーブが2体とも消滅した")
    assert(opp.cores === 10, "ヒット効果が反転したので、相手のスピリットのコアは減っていない")
}

console.log("=== F5① 動く：063合体時、pickに合わないヒット札でも hitBonus が発揮される ===")
{
    const s = game("part1293-f51-a")
    const gaia = put(s, "p1", GAIA, 3)
    putCombined(s, "p1", gaia, B063)
    s.players.p1.trashCards.push(VANILLA)
    s.players.p2.deck = [MAGIC2, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s, "p1", gaia)
    assert(s.players.p1.hand.includes(VANILLA), "hitBonusでトラッシュのスピリットが手札に戻った")
    assert(!s.players.p1.trashCards.includes(VANILLA), "トラッシュからスピリットが減った")
}

console.log("=== F5① 動かない：063がいないと、pickに合わないヒット札では hitBonus が出ない ===")
{
    const s = game("part1293-f51-b")
    const gaia = put(s, "p1", GAIA, 3)
    s.players.p1.trashCards.push(VANILLA)
    s.players.p2.deck = [MAGIC2, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s, "p1", gaia)
    assert(!s.players.p1.hand.includes(VANILLA), "hitBonusが出ず、トラッシュのスピリットは戻らなかった")
    assert(s.players.p1.trashCards.includes(VANILLA), "トラッシュにスピリットが残った")
}

console.log("=== F5① 動く：063合体時、ヒット札のコストが足りなくても if {uTriggerHitCost} のクリティカルヒットが発揮される ===")
{
    const s = game("part1293-f51-c")
    const warden = put(s, "p1", WARDEN, 2)
    putCombined(s, "p1", warden, B063)
    for (let i = 0; i < 4; i++) put(s, "p2", VANILLA, 3)
    attack(s, "p1", warden)
    // ヒット札はコスト1で、クリティカルヒットの条件（コスト3以上）を満たさないが、強制で満たしたものとして扱う
    assert(s.players.p2.field.spirits.length === 0, "残した1体もクリティカルヒットで手札に戻り、相手のスピリットは残らなかった")
    assert(s.players.p2.hand.length === 1, "クリティカルヒットで相手のスピリット1体が手札に戻った")
    assert(s.players.p2.deck.length === 42, "残りの3体はデッキの下に戻った（置いた札1枚を差し引いて40-1+3）")
}

console.log("=== F5① 動かない：063がいないと、ヒット札のコストが足りなければクリティカルヒットは出ない ===")
{
    const s = game("part1293-f51-d")
    const warden = put(s, "p1", WARDEN, 2)
    for (let i = 0; i < 4; i++) put(s, "p2", VANILLA, 3)
    attack(s, "p1", warden)
    assert(s.players.p2.field.spirits.length === 1, "ヒット札のコストと同じ体数だけ相手のスピリットが残った")
    assert(s.players.p2.hand.length === 0, "クリティカルヒットは出ず、手札には戻らなかった")
    assert(s.players.p2.deck.length === 42, "残りの3体はデッキの下に戻った（置いた札1枚を差し引いて40-1+3）")
}

console.log("=== F5② 動く：黄色のヒット札で080を使うと、ヒットさせたアルティメットだけがすべての効果を失う ===")
{
    const s = game("part1293-f52-a", true)
    s.players.p2.deck = [YELLOW1, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.hand = [M080]
    const x06 = put(s, "p1", X06, 2)
    const other = put(s, "p1", X03, 1)
    const opp = put(s, "p2", VANILLA, 4)
    attack(s, "p1", x06)
    answerOptionContaining(s, "p2", "発動する")
    answerOptionContaining(s, "p2", "支払う")
    assert(s.pendingChoice === null, "080の解決に対象の選択はいらない")
    assert(timedHas(s, x06, "effectsDisabled"), "ヒットさせたアルティメットがすべての効果を失った")
    assert(!timedHas(s, other, "effectsDisabled"), "ヒットさせていないアルティメットは効果を失っていない")
    assert(opp.cores === 4, "効果を失ったのでヒット効果のコア除去は発揮されなかった")
}

console.log("=== F5② 動かない：ヒット札が黄色でないと080は効果を失わせない ===")
{
    const s = game("part1293-f52-b", true)
    s.players.p2.hand = [M080]
    const x06 = put(s, "p1", X06, 2)
    const opp = put(s, "p2", VANILLA, 4)
    attack(s, "p1", x06)
    answerOptionContaining(s, "p2", "発動する")
    answerOptionContaining(s, "p2", "支払う")
    assert(!timedHas(s, x06, "effectsDisabled"), "ヒット札が黄色でないので、アルティメットは効果を失わなかった")
    assert(opp.cores === 3, "効果を失わなかったのでヒット効果のコア除去が発揮された")
}

console.log("=== F5②：080でX03が効果を失うと、合体上限が1に戻り余分なブレイヴが分離する ===")
{
    const s = game("part1293-f52-c", true)
    s.players.p2.deck = [YELLOW1, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.hand = [M080]
    const x03 = put(s, "p1", X03, 3)
    putCombined(s, "p1", x03, B063)
    putCombined(s, "p1", x03, X07)
    assert(x03.braveRefs?.length === 2, "X03に2枚のブレイヴが合体している")
    put(s, "p2", VANILLA, 4)
    attack(s, "p1", x03)
    answerOptionContaining(s, "p2", "発動する")
    answerOptionContaining(s, "p2", "支払う")
    assert(timedHas(s, x03, "effectsDisabled"), "X03がすべての効果を失った")
    // 分離のあとの「残す」確認が出たら「残す」を選ぶ
    for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && (pc.options ?? []).includes("残す")) {
            answerOptionContaining(s, "p1", "残す")
            continue
        }
        if (pc.kind === "target") {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            continue
        }
        if (pc.kind === "option") {
            act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            continue
        }
        act(s, pc.pid, { type: "resolveChoice" })
    }
    assert(x03.braveRefs?.length === 1, "合体上限が1に戻り、ブレイヴが1枚分離した")
    assert(
        s.players.p1.field.spirits.some((x) => getCard(x.cardId).type === "brave"),
        "分離したブレイヴがスピリット状態で場に残った",
    )
}

console.log("=== F5③ 動く：選択待ちを挟んでも、ヒット効果の中では相手のアルティメットを選べる ===")
{
    const s = game("part1293-f53-a", true)
    const x03 = put(s, "p1", X03, 3)
    putCombined(s, "p1", x03, B063)
    put(s, "p1", B002, 3)
    const oppSpirit = put(s, "p2", VANILLA, 4)
    const oppUlt = put(s, "p2", SEIBER, 1)
    attack(s, "p1", x03)
    answerTarget(s, "p1", oppUlt.instanceId)
    assert(s.players.p2.field.ultimates.length === 0, "相手のアルティメットが破壊された")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppSpirit.instanceId, "相手のスピリットは残った")
}

console.log("=== F5③ 動かない：ヒット効果でない効果は、相手のアルティメットを選べない ===")
{
    const s = game("part1293-f53-b", true)
    const x03 = put(s, "p1", X03, 3)
    putCombined(s, "p1", x03, B063)
    put(s, "p1", B002, 3)
    const oppSpirit1 = put(s, "p2", VANILLA, 4)
    put(s, "p2", VANILLA, 4)
    const oppUlt = put(s, "p2", SEIBER, 1)
    resolveAction(s, "p1", x03, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "target", "破壊の対象選択が出た")
    assert(pc!.candidates.includes(oppSpirit1.instanceId), "相手のスピリットは候補に入る")
    assert(!pc!.candidates.includes(oppUlt.instanceId), "相手のアルティメットは候補に入らない（ヒット効果でないため）")
    answerTarget(s, "p1", oppSpirit1.instanceId)
    assert(s.players.p2.field.spirits.length === 1, "相手のスピリットが1体破壊された")
    assert(s.players.p2.field.ultimates.length === 1, "相手のアルティメットは残った")
}

console.log("=== F5③：ヒット効果の中の指定アタックは、相手のアルティメットを指定できる ===")
{
    const s = game("part1293-f53-c")
    const x03 = put(s, "p1", X03, 3)
    putCombined(s, "p1", x03, B063)
    put(s, "p1", B002, 3)
    put(s, "p2", VANILLA, 4)
    attack(s, "p1", x03)
    assert(s.players.p2.field.spirits.length === 0, "ヒット破壊で相手スピリットが破壊された")
    assert(s.battle !== null && s.battle.attackerInstanceId === x03.instanceId, "X03のアタック中のバトルである")
    const oppUlt = put(s, "p2", SEIBER, 1)
    resolveAction(s, "p1", x03, { type: "directAttack", constraint: { type: "canDirectAttack", targetFilter: "any" }, uTriggerHit: true })
    assert(s.battle?.directedTargetInstanceId === oppUlt.instanceId, "相手のアルティメットを指定してアタックできた")
}

console.log("=== F5③：ヒット効果でない指定アタックは、相手のアルティメットを指定できない ===")
{
    const s = game("part1293-f53-d")
    const x03 = put(s, "p1", X03, 3)
    putCombined(s, "p1", x03, B063)
    put(s, "p1", B002, 3)
    put(s, "p2", VANILLA, 4)
    attack(s, "p1", x03)
    assert(s.players.p2.field.spirits.length === 0, "ヒット破壊で相手スピリットが破壊された")
    put(s, "p2", SEIBER, 1)
    resolveAction(s, "p1", x03, { type: "directAttack", constraint: { type: "canDirectAttack", targetFilter: "any" } })
    assert(s.battle?.directedTargetInstanceId === undefined, "ヒット効果でない指定アタックでは、相手のアルティメットを指定できなかった")
}

console.log("=== F5④ 動く：召喚は2枚まで（3枚目は出ない） ===")
{
    const s = game("part1293-f54-a")
    const x03 = put(s, "p1", X03, 3)
    s.players.p1.hand = [B055, B059, B063]
    fireTrigger(s, "p1", x03, "onSummon")
    const braves = s.players.p1.field.spirits.filter((x) => getCard(x.cardId).type === "brave")
    assert(braves.length === 2, "2枚のブレイヴが召喚された")
    assert(s.players.p1.hand.length === 1, "手札にブレイヴが1枚残った")
}

console.log("=== F5④ 動く：対話では合体先を1枚ずつ選べ、2枚で上限に達する ===")
{
    const s = game("part1293-f54-b", true)
    const x03 = put(s, "p1", X03, 3)
    s.players.p1.hand = [B055, B059, B063]
    fireTrigger(s, "p1", x03, "onSummon")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "召喚するブレイヴの選択が出た")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: s.players.p1.hand.indexOf(B055) }) === null, "星騎槍ガクルックスを選ぶ")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "合体先の選択が出た")
    answerTarget(s, "p1", x03.instanceId)
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "2枚目のブレイヴの選択が出た")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: s.players.p1.hand.indexOf(B059) }) === null, "星獣槍シリウスを選ぶ")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2枚目の合体先の選択が出た")
    answerTarget(s, "p1", x03.instanceId)
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    // 2枚のブレイヴの『召喚時』が同時に発揮されるので、解決順の選択が出る（どちらも対象がいないので何も起きない）
    if (s.pendingChoice !== null && s.pendingChoice.triggerOrder) {
        answerOptionContaining(s, "p1", "ガクルックス")
    }
    assert(s.pendingChoice === null, "2枚で上限に達し、3枚目の選択は出ない")
    assert(x03.braveRefs?.length === 2, "X03に2枚のブレイヴが合体した")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === B063, "手札にブレイヴが1枚残った")
}

console.log("=== F5④ 動く：1枚で止めることもできる ===")
{
    const s = game("part1293-f54-c", true)
    const x03 = put(s, "p1", X03, 3)
    s.players.p1.hand = [B055, B059, B063]
    fireTrigger(s, "p1", x03, "onSummon")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "召喚するブレイヴの選択が出た")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: s.players.p1.hand.indexOf(B055) }) === null, "星騎槍ガクルックスを選ぶ")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "合体先の選択が出た")
    answerTarget(s, "p1", x03.instanceId)
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "2枚目のブレイヴの選択が出た")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "2枚目は選ばない")
    assert(s.pendingChoice === null, "召喚が終わった")
    assert(x03.braveRefs?.length === 1, "X03に1枚のブレイヴが合体した")
    assert(s.players.p1.hand.length === 2, "手札にブレイヴが2枚残った")
}

console.log("=== F5② ①：バインディングツリーは対象を聞いて自分のスピリットにBP+10000、ディフェンスネビュラはヒットさせたアルティメットにBP-10000 ===")
{
    const s = game("part1293-f52-d", true)
    s.players.p2.hand = [B076, N082]
    const x06 = put(s, "p1", X06, 2)
    const target = put(s, "p2", VANILLA, 4)
    const other = put(s, "p2", VANILLA, 4)
    attack(s, "p1", x06)
    // カウンターの窓：2枚あるのでカード名で選ぶ
    answerOptionContaining(s, "p2", "バインディングツリー")
    answerOptionContaining(s, "p2", "支払う")
    // 自分のスピリットが2体いるので対象を聞かれる（聞かずに空振りするのがレビュー指摘の不具合）
    answerTarget(s, "p2", target.instanceId)
    assert(bpBuffOf(s, target) === 10000, "バインディングツリーで選んだ自分のスピリットにBP+10000が付いた")
    // 窓が戻るのでディフェンスネビュラも使う（残り1枚なので選択肢は「発動する」）
    answerOptionContaining(s, "p2", "発動する")
    answerOptionContaining(s, "p2", "支払う")
    assert(bpBuffOf(s, x06) === -10000, "ディフェンスネビュラでヒットさせたアルティメットにBP-10000が付いた")
    // ヒット効果：相手のスピリット1体のコア1個をリザーブへ。候補が2体いるので聞かれる
    answerTarget(s, "p1", target.instanceId)
    assert(target.cores === 3, "ヒット効果で選んだスピリットのコアが1個減った")
    assert(other.cores === 4, "選ばなかったスピリットのコアは減っていない")
}

console.log("=== placeBp side:\"opponent\"：対話で相手の対象が2体いるとき持ち主に聞かれる（BS26-061） ===")
{
    const s = game("part1293-placebp-opp", true)
    const host = put(s, "p1", RED5, 5)
    const brave = putCombined(s, "p1", host, V061)
    const opp1 = put(s, "p2", VANILLA, 4)
    const opp2 = put(s, "p2", VANILLA, 4)
    attack(s, "p1", host)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側がパスして優先権が攻撃側へ")
    assert(
        act(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS26-061-e1" }) === null,
        "ヴァルゴブレイヴのフラッシュ能力を発動できる",
    )
    // コスト（自分のスピリットのコア1個）はホストから自動で払われる（自分のスピリットはホスト1体だけ）
    // 相手の対象が2体いるので聞かれる（聞かずに自動選択するのがレビュー指摘の不具合）
    answerTarget(s, "p1", opp2.instanceId)
    assert(bpBuffOf(s, opp2) === -3000, "選んだ相手のスピリットにBP-3000が付いた")
    assert(bpBuffOf(s, opp1) === 0, "選ばなかった相手のスピリットには付かない")
    assert(host.cores === 4, "コストとしてホストのコアが1個トラッシュへ行った")
}

console.log("=== placeBp side:\"opponent\"：非対話では実効BP最大を自動で選ぶ（従来どおり） ===")
{
    const s = game("part1293-placebp-opp-auto")
    const host = put(s, "p1", RED5, 5)
    const brave = putCombined(s, "p1", host, V061)
    const small = put(s, "p2", VANILLA, 4)
    const big = put(s, "p2", RED5, 4)
    attack(s, "p1", host)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側がパスして優先権が攻撃側へ")
    assert(
        act(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS26-061-e1" }) === null,
        "ヴァルゴブレイヴのフラッシュ能力を発動できる",
    )
    assert(s.pendingChoice === null, "非対話では対象を聞かれない")
    assert(bpBuffOf(s, big) === -3000, "実効BP最大の相手のスピリットにBP-3000が付いた")
    assert(bpBuffOf(s, small) === 0, "実効BPが小さい相手のスピリットには付かない")
}

console.log("=== F5① 動かない：063合体時でも、ブロック時のUトリガーではクリティカルにならない ===")
{
    const s = game("part1293-f51-e")
    s.turnPlayer = "p2"
    s.players.p2.deck = [MAGIC2, ...Array.from({ length: 39 }, () => VANILLA)]
    const sil = put(s, "p1", S048, 1)
    putCombined(s, "p1", sil, B063)
    const attacker = put(s, "p2", VANILLA, 1)
    attack(s, "p2", attacker)
    assert(declareBlock(s, "p1", sil.instanceId) === null, "シリマナイトでブロックできる")
    // ブロック時のUトリガーは合体アタック時ではないので、063の強制クリティカルは効かない。
    // ヒットと hitBonus はどちらも同じ文言でログに出る。効かないときは hit の1行だけ、効くときは
    // hitBonus の分でもう1行出る（BP の実効値は whileEntry で上書き合うため 5000 のまま。別件）
    const bpLines = s.log.filter((l) => l === "アルティメット・シリマナイトはBP+5000（このバトルの間）。").length
    assert(bpLines === 1, "クリティカルヒットは出ず、BP+5000は1回だけ")
    assert(bpBuffOf(s, sil) === 5000, "ヒット効果のBP+5000だけが付いた")
    assert(s.players.p2.deck.length === 39, "ブロック時Uトリガーが札を1枚置いた")
    for (let guard = 0; guard < 60 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            else act(s, pc.pid, { type: "resolveChoice" })
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
            continue
        }
        break
    }
    assert(!s.battle, "ブロックのバトルが終わった")
}

console.log("=== N3 X07-3：置き換えても同名ゲーム中1回を使わない。次のヒットでは発揮される ===")
{
    const s = game("part1293-x073-g", true)
    const caesar1 = put(s, "p1", C065, 4)
    putCombined(s, "p1", caesar1, X07)
    const caesar2 = put(s, "p1", C065, 4)
    put(s, "p2", VANILLA, 4)
    attack(s, "p1", caesar1)
    answerOptionContaining(s, "p1", "置き換える")
    assert(!(s.players.p1.usedOncePerGameNames ?? []).includes("アルティメット・シーザー"), "置き換えたので同名ゲーム中1回を使っていない")
    assert((s.turnEndActions ?? []).length === 1, "ターン終了時の効果が予約された")
    finishBattle(s, "p2")
    attack(s, "p1", caesar2)
    assert((s.players.p1.usedOncePerGameNames ?? []).includes("アルティメット・シーザー"), "次のヒットで同名ゲーム中1回を使った（ヒット効果が発揮された）")
    assert((s.turnEndActions ?? []).length === 1, "2回目に置き換えは出ない（X07が合体していない）ので予約は増えない")
}

console.log("すべてのチェックに合格しました 🎉（part1293）")
