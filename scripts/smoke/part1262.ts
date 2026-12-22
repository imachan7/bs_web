// smoke パート1262（#819：「相手のスピリットだけを破壊したとき」が、相手のアルティメットを破壊したときにも発揮していた件）
// 効果文の「スピリット」はアルティメットを含まない（ULTIMATE_PLAN B1）。「スピリット/アルティメット」と
// 書かれたエントリだけが、相手がアルティメットでも発揮する。勝者側（triggered／battleWon／fieldEvent）と
// 敗者側（onBattleLose／fieldEvent）の両方を確認する
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BODY = "BS05-006" // 城塞龍メガロン（赤・コスト5・バニラ・Lv1でBP5000）
const VTWIN = "P13-23" // ダーク・ライオライダーVツイン（Lv2『ブロック時』BPを比べ相手のスピリットだけを破壊したとき回復）
const PAEL = "BS27-057" // 超天使パフエル（アルティメット・Lv3でBP5000）
const ATLAS = "BS24-X05" // アルティメット・カイザーアトラス（アルティメット・Lv4『アタック時』スピリット/アルティメットだけを破壊したとき相手のライフをボイドへ）
const ENTERPRISE = "BS25-X01" // 甲竜戦艦エンタープライズ（Lv1『ブロック時』スピリット/アルティメットだけを破壊したとき回復＋相手のライフをボイドへ）
const SUNBREAKER = "SD26-015" // サンブレイカー（フラッシュで貸す battleWon：合体スピリットがスピリット/アルティメットだけを破壊したとき相手のライフをリザーブへ）
const CLAYO = "SD23-008" // アルティメット・クレイオ（アルティメット・Lv3でBP3000。合体側の相手役）
const ARQUIDLY = "BS19-074" // 砲獣アークィドリー（ブレイヴ・合体条件コスト4以上・合体時BP+4000）
const GATAN = "BS06-063" // 造兵技師ガタン（Lv2 battleWon：自分の系統「造兵」がバトルに勝ったとき自分にコア+1）
const GOLEM = "BS03-101" // ボルカノ・ゴレム（系統「造兵」・Lv1でBP6000）
const PIGOD = "BS03-036" // 神鳥ピーゴッド（Lv1『相手のスピリットに破壊されたとき』リザーブ+4）
const CORAL = "BS18-068" // O.K.コラル（ネクサス・Lv2『自分のアタックステップ』BPを比べ自分のスピリットが破壊されたとき、相手のスピリット1体を手札に戻す）
const WHEEL = "BS19-091" // 天翼の大観覧車（ネクサス・Lv2：自分の天霊が相手のスピリットだけに破壊されたときライフ+1）
const ENJU = "BS02-061" // 天使エンジュ（系統「天霊」・Lv1でBP2000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VTWIN).name === "ダーク・ライオライダーVツイン" && getCard(VTWIN).type === "spirit", "P13-23はダーク・ライオライダーVツイン")
    assert(getCard(PAEL).name === "超天使パフエル" && getCard(PAEL).type === "ultimate", "BS27-057は超天使パフエル（アルティメット）")
    assert(getCard(ATLAS).name === "アルティメット・カイザーアトラス" && getCard(ATLAS).type === "ultimate", "BS24-X05はアルティメット・カイザーアトラス（アルティメット）")
    assert(getCard(ENTERPRISE).name === "甲竜戦艦エンタープライズ" && getCard(ENTERPRISE).type === "spirit", "BS25-X01は甲竜戦艦エンタープライズ")
    assert(getCard(SUNBREAKER).name === "サンブレイカー" && getCard(SUNBREAKER).type === "magic", "SD26-015はサンブレイカー（マジック）")
    assert(getCard(CLAYO).name === "アルティメット・クレイオ" && getCard(CLAYO).type === "ultimate", "SD23-008はアルティメット・クレイオ（アルティメット）")
    assert(getCard(ARQUIDLY).name === "砲獣アークィドリー" && getCard(ARQUIDLY).type === "brave", "BS19-074は砲獣アークィドリー（ブレイヴ）")
    assert(getCard(GATAN).name === "造兵技師ガタン" && getCard(GOLEM).name === "ボルカノ・ゴレム", "BS06-063は造兵技師ガタン、BS03-101はボルカノ・ゴレム")
    assert(getCard(PIGOD).name === "神鳥ピーゴッド" && getCard(WHEEL).name === "天翼の大観覧車" && getCard(WHEEL).type === "nexus", "BS03-036は神鳥ピーゴッド、BS19-091は天翼の大観覧車（ネクサス）")
    assert(getCard(ENJU).name === "天使エンジュ" && getCard(BODY).name === "城塞龍メガロン", "BS02-061は天使エンジュ、BODYは城塞龍メガロン")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// フラッシュタイミングを両者パスで閉じる
function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle) {
        const err = act(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じるパスに失敗: ${err}`)
    }
}

// 相手（p2）のターンに切り替えてアタックステップまで進める
function toOpponentAttack(s: GameState): void {
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "nextPhase" })
}

console.log("=== 1. P13-23-e2（対照: 相手がスピリットのときは回復する） ===")
{
    const s = game("b819-vtwin-spirit")
    const vtwin = put(s, "p1", VTWIN, 2)
    const attacker = put(s, "p2", BODY, 1)
    toOpponentAttack(s)
    const err = act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "相手がメガロンでアタックできる")
    const blockErr = declareBlock(s, "p1", vtwin.instanceId)
    assert(blockErr === null, "Vツインでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.spirits.includes(attacker), "相手のスピリットが破壊される")
    assert(vtwin.isRested === false, "相手のスピリットだけを破壊したのでVツインは回復する")
}

console.log("=== 2. P13-23-e2（本件: 相手がアルティメットでは回復しない） ===")
{
    const s = game("b819-vtwin-ultimate")
    const vtwin = put(s, "p1", VTWIN, 2)
    const attacker = putUltimate(s, "p2", PAEL, 1)
    toOpponentAttack(s)
    const err = act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "相手がパフエルでアタックできる")
    const blockErr = declareBlock(s, "p1", vtwin.instanceId)
    assert(blockErr === null, "Vツインでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.ultimates.includes(attacker), "BPを比べ相手のアルティメットが破壊される")
    assert(s.players.p1.field.spirits.includes(vtwin), "Vツインはフィールドに残る")
    assert(vtwin.isRested === true, "相手がアルティメットなのでVツインは回復しない（効果文どおり）")
}

console.log("=== 3. BS24-X05-e2（広げた側: アルティメットを破壊してもライフをボイドへ送る） ===")
{
    const s = game("b819-atlas-ultimate")
    const atlas = putUltimate(s, "p1", ATLAS, 3)
    const blocker = putUltimate(s, "p2", PAEL, 1)
    // Uトリガーの判定先（相手のデッキの一番上）を、コストが低くないカードにしてヒットさせない
    s.players.p2.deck = Array.from({ length: 40 }, () => ATLAS)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: atlas.instanceId })
    assert(err === null, "カイザーアトラスでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "パフエルでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.ultimates.includes(blocker), "相手のアルティメットが破壊される")
    assert(s.players.p2.life === 4, "「スピリット/アルティメットだけを破壊したとき」なので相手のライフが5から4になる")
}

console.log("=== 4. BS25-X01-e4（広げた側: アルティメットを破壊しても回復し、ライフをボイドへ送る） ===")
{
    const s = game("b819-enterprise-ultimate")
    const ent = put(s, "p1", ENTERPRISE, 1)
    const attacker = putUltimate(s, "p2", PAEL, 1)
    toOpponentAttack(s)
    const err = act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "相手がパフエルでアタックできる")
    const blockErr = declareBlock(s, "p1", ent.instanceId)
    assert(blockErr === null, "エンタープライズでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.ultimates.includes(attacker), "相手のアルティメットが破壊される")
    assert(ent.isRested === false, "「スピリット/アルティメットだけを破壊したとき」なのでエンタープライズは回復する")
    assert(s.players.p2.life === 3, "相手のライフ2つがボイドに送られ、5から3になる")
}

console.log("=== 5. SD26-015-e3（広げた側: 合体スピリットがアルティメットを破壊してもライフをリザーブへ） ===")
{
    const s = game("b819-sunbreaker-ultimate")
    const host = put(s, "p1", BODY, 1)
    const brave = put(s, "p1", ARQUIDLY, 0)
    const combineErr = act(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId })
    assert(combineErr === null, "メガロンにアークィドリーを合体できる")
    assert(s.players.p1.field.combinedBraves.length === 1, "合体できた")
    assert(effectiveBp(s, "p1", host) === 9000, "合体スピリットのBPは5000+4000で9000")
    const blocker = putUltimate(s, "p2", CLAYO, 1)
    s.players.p1.hand = [SUNBREAKER]
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, "合体メガロンでアタックできる")
    act(s, "p2", { type: "pass" })
    const castErr = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr === null, "フラッシュでサンブレイカーを使える")
    closeFlash(s)
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "クレイオでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.ultimates.includes(blocker), "相手のアルティメットが破壊される")
    assert(s.players.p2.life === 4, "「スピリット/アルティメットだけを破壊したとき」なので相手のライフが5から4になる")
    assert(s.players.p2.reserve === 12, "破壊されたクレイオのコア1つと、ライフから移った1つでリザーブが10から12になる")
}

console.log("=== 6. BS06-063-e2 battleWon（相手がアルティメットでは発揮しない） ===")
{
    const s = game("b819-gatan-ultimate")
    const gatan = put(s, "p1", GATAN, 3)
    const golem = put(s, "p1", GOLEM, 1)
    assert(effectiveBp(s, "p1", golem) === 7000, "ガタンのBP+でゴレムはBP7000")
    const blocker = putUltimate(s, "p2", PAEL, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: golem.instanceId })
    assert(err === null, "ゴレムでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "パフエルでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.ultimates.includes(blocker), "相手のアルティメットが破壊される")
    assert(gatan.cores === 3, "相手がアルティメットなのでガタンのコアは増えず3つのまま")
}

console.log("=== 6b. BS06-063-e2 battleWon（対照: 相手がスピリットのときは発揮する） ===")
{
    const s = game("b819-gatan-spirit")
    const gatan = put(s, "p1", GATAN, 3)
    const golem = put(s, "p1", GOLEM, 1)
    const blocker = put(s, "p2", BODY, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: golem.instanceId })
    assert(err === null, "ゴレムでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "メガロンでブロックできる")
    closeFlash(s)
    assert(!s.players.p2.field.spirits.includes(blocker), "相手のスピリットが破壊される")
    assert(gatan.cores === 4, "相手のスピリットだけを破壊したのでガタンのコアが3つから4つになる")
}

console.log("=== 7. BS03-036-e1 onBattleLose（勝者がアルティメットでは発揮しない） ===")
{
    const s = game("b819-pigod-ultimate")
    const pigod = put(s, "p1", PIGOD, 1)
    const attacker = putUltimate(s, "p2", PAEL, 1)
    toOpponentAttack(s)
    const err = act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "相手がパフエルでアタックできる")
    const blockErr = declareBlock(s, "p1", pigod.instanceId)
    assert(blockErr === null, "ピーゴッドでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(pigod), "ピーゴッドは破壊される")
    assert(s.players.p1.reserve === 11, "勝者がアルティメットなのでリザーブは自分のコア1つ分だけ増えて11（発揮していたら15）")
}

console.log("=== 7b. BS03-036-e1 onBattleLose（対照: 勝者がスピリットのときは発揮する） ===")
{
    const s = game("b819-pigod-spirit")
    const pigod = put(s, "p1", PIGOD, 1)
    const attacker = put(s, "p2", BODY, 1)
    toOpponentAttack(s)
    const err = act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, "相手がメガロンでアタックできる")
    const blockErr = declareBlock(s, "p1", pigod.instanceId)
    assert(blockErr === null, "ピーゴッドでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(pigod), "ピーゴッドは破壊される")
    assert(s.players.p1.reserve === 15, "相手のスピリットに破壊されたのでリザーブが10から15になる（自分のコア1つ＋効果の4つ）")
}

console.log("=== 7c. BS03-036-e1 onBattleLose（列の先の効果で勝者が場を離れても発揮する） ===")
{
    const s = game("b819-pigod-winner-leaves")
    const pigod = put(s, "p1", PIGOD, 1)
    putNexus(s, "p1", CORAL, 1)
    const blocker = put(s, "p2", BODY, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: pigod.instanceId })
    assert(err === null, "ピーゴッドでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "メガロンでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(pigod), "ピーゴッドは破壊される")
    assert(!s.players.p2.field.spirits.includes(blocker), "列の先のコラルの効果で勝者のメガロンが手札に戻る")
    assert(s.players.p2.hand.includes("BS05-006"), "メガロンが相手の手札に戻っている")
    assert(s.players.p1.reserve === 15, "勝者が場を離れても、破壊時点の勝者はスピリットなのでリザーブが10から15になる")
}

console.log("=== 8. BS19-091-e2 ownSpiritBattleLost（勝者がアルティメットでは発揮しない） ===")
{
    const s = game("b819-wheel-ultimate")
    putNexus(s, "p1", WHEEL, 1)
    const enju = put(s, "p1", ENJU, 1)
    const blocker = putUltimate(s, "p2", PAEL, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: enju.instanceId })
    assert(err === null, "エンジュでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "パフエルでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(enju), "エンジュは破壊される")
    assert(s.players.p1.life === 5, "勝者がアルティメットなのでライフは増えず5のまま")
}

console.log("=== 8b. BS19-091-e2 ownSpiritBattleLost（対照: 勝者がスピリットのときは発揮する） ===")
{
    const s = game("b819-wheel-spirit")
    putNexus(s, "p1", WHEEL, 1)
    const enju = put(s, "p1", ENJU, 1)
    const blocker = put(s, "p2", BODY, 1)
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: enju.instanceId })
    assert(err === null, "エンジュでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "メガロンでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(enju), "エンジュは破壊される")
    assert(s.players.p1.life === 6, "相手のスピリットだけに破壊されたのでライフが5から6になる")
}

console.log("=== 9. BS22-044-e3 相打ち（相手がアルティメットではドローしない） ===")
{
    const s = game("b819-kiriel-mutual-ultimate")
    const kiriel = put(s, "p1", "BS22-044", 3)
    const brave = put(s, "p1", ARQUIDLY, 0)
    const combineErr = act(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: kiriel.instanceId })
    assert(combineErr === null, "キリエルにアークィドリーを合体できる")
    const blocker = putUltimate(s, "p2", PAEL, 1)
    s.players.p1.hand = []
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: kiriel.instanceId })
    assert(err === null, "合体キリエルでアタックできる")
    const blockErr = declareBlock(s, "p2", blocker.instanceId)
    assert(blockErr === null, "パフエルでブロックできる")
    closeFlash(s)
    assert(!s.players.p1.field.spirits.includes(kiriel) && !s.players.p2.field.ultimates.includes(blocker), "Lv比べでLvが同じため相打ちになり、両方破壊される")
    assert(s.players.p1.hand.length === 0, "相手がアルティメットなので相打ちで破壊してもドローしない")
}

console.log("すべてのチェックに合格しました 🎉（part1262）")
