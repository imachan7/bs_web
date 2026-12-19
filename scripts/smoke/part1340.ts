// smoke パート1340（BSC18-u05：新部品 F27＝revealOpen の枚数選択、F19 の続き＝場のマジックを
// pay のコストとして使う成立判定、F18 の続き＝【歌】がある間の timed 記録の再判定（whileCondition）。
// あわせて単位の8枚の節の場面。issue #1081）
import { act, assert, createGame, createInstance, effectiveBp, endTurn, fireSummonTrigger, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { activeConstraints } from "../../shared/rules"

const DIANA = "BSC18-028" // ディアナ・フルール（Lv2 コア2）
const SEINA = "BSC18-030" // ［闇夜の微風］セイナ・リューミン（Lv2 コア2）
const MAI = "BSC18-032" // ［幻の姫君］マイ・アスカ（Lv3 コア4）
const RACHEL = "BSC18-035" // ［アルティメットスタイル］ラクェル（Lv3 コア1）
const CATHY = "BSC18-024" // キャシー・レイム（Lv1 コア1）
const SEFI = "BSC18-020" // セフィ・アリエス
const SEFI_COSTUME = "BSC18-021" // ［もふもふひつじ］セフィ・アリエス（詩姫・コスト6・Lv2 コア3）
const DIANA_X = "BSC18-X02" // ［漆黒の女神］ディアナ・フルール（Lv1 コア1・Lv2 コア2・Lv3 コア3）
const ANGEL = "BSC18-043" // いたずらエンジェル（歌）
const CUTE = "BSC18-044" // キュート×キュート（歌）
const FLAMEFIELD = "BS19-099" // フレイムフィールド（歌でないマジック）
const WENDY = "BSC18-016" // ウェンディ・ケイト（詩姫・コスト1・プリティアニマルズ）
const VANILLA = "BS01-002" // ロクケラトプス（BP1000・バニラ）
const HADES = "BS01-031" // デス・ハーデス（BP4000・バニラ）
const BIG6 = "BS02-023" // 双蛇ヒュドラム（コスト6・妖蛇）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ANGEL).typeTags?.includes("歌") === true && getCard(CUTE).typeTags?.includes("歌") === true, "043・044 は【タイプ：歌】")
    assert(getCard(FLAMEFIELD).typeTags === undefined, "フレイムフィールドは歌でない")
    assert(getCard(DIANA_X).family.includes("衣装") && getCard(DIANA_X).name.includes("ディアナ・フルール"), "X02 は衣装のディアナ・フルール")
    assert(getCard(SEFI_COSTUME).family.includes("詩姫") && getCard(SEFI_COSTUME).cost === 6, "021 は詩姫・コスト6")
    assert(!getCard(HADES).family.includes("詩姫"), "デス・ハーデスは詩姫でない")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function placeMagic(s: GameState, pid: PlayerId, cardId: string): CardInstance {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    return inst
}

const onFieldMagic = (s: GameState, pid: PlayerId, cardId: string): boolean =>
    s.players[pid].field.magics.some((m) => m.cardId === cardId)
const toAttackStep = (s: GameState): void => {
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    refreshLevelAsOverrides(s)
}
// ブロック宣言まで進めてバトルを解決する（フラッシュは両者パス）
function battleToResolve(s: GameState, attacker: CardInstance, blocker: CardInstance): void {
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(act(s, "p2", { type: "pass" }) === null, "フラッシュ①防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "フラッシュ①攻撃側パス")
    assert(act(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    assert(act(s, "p2", { type: "pass" }) === null, "フラッシュ②防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "フラッシュ②攻撃側パス（バトル解決）")
}

console.log("=== F27 BSC18-024-2 黄のシンボル2つで0〜2枚を選んでオープンできる ===")
{
    const run = (seed: string, choose: string): GameState => {
        const s = game(seed, true)
        put(s, "p1", WENDY, 1) // 黄シンボル1つ
        const cathy = put(s, "p1", CATHY, 1) // 黄シンボルもう1つ
        s.players.p1.deck = [ANGEL, VANILLA, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
        s.players.p1.hand = []
        fireSummonTrigger(s, "p1", cathy)
        assert(s.pendingChoice?.options?.includes("発動する") === true, "「できる」の確認が出る")
        assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
        assert(s.pendingChoice?.options?.join(",") === "0枚,1枚,2枚", `枚数を選ぶ（実際: ${s.pendingChoice?.options}）`)
        assert(act(s, "p1", { type: "resolveChoice", option: choose }) === null, `${choose}を選ぶ`)
        return s
    }
    const s1 = run("cathy-open1", "1枚")
    assert(s1.players.p1.hand.includes(ANGEL), "1枚だけ開いて【歌】を手札へ")
    assert(s1.players.p1.deck.length === 32 && s1.players.p1.deck[0] === VANILLA, "2枚目は開かずデッキの上に残る")
    const s0 = run("cathy-open0", "0枚")
    assert(s0.players.p1.hand.length === 0 && s0.players.p1.deck[0] === ANGEL, "0枚なら何も開かない")
    const s2 = game("cathy-open-auto")
    put(s2, "p1", WENDY, 1)
    const cathy2 = put(s2, "p1", CATHY, 1)
    s2.players.p1.deck = [VANILLA, ANGEL, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    s2.players.p1.hand = []
    fireSummonTrigger(s2, "p1", cathy2)
    assert(s2.players.p1.hand.includes(ANGEL), "非対話は上限2枚を開いて【歌】を手札へ")
    assert(s2.players.p1.deck[s2.players.p1.deck.length - 1] === VANILLA, "残りはデッキの下へ")
}

console.log("=== F19コスト BSC18-032-2 アタック時に場の【歌】を破棄して回復する／歌が無ければ払えない ===")
{
    const s = game("mai-pay")
    const mai = put(s, "p1", MAI, 1)
    placeMagic(s, "p1", ANGEL)
    toAttackStep(s)
    assert(act(s, "p1", { type: "attack", instanceId: mai.instanceId }) === null, "マイ・アスカでアタック")
    assert(!onFieldMagic(s, "p1", ANGEL) && s.players.p1.trashCards.includes(ANGEL), "【歌】を破棄して払った")
    assert(!mai.isRested, "このスピリットは回復した")

    const s2 = game("mai-nopay")
    const mai2 = put(s2, "p1", MAI, 1)
    placeMagic(s2, "p1", FLAMEFIELD)
    toAttackStep(s2)
    assert(act(s2, "p1", { type: "attack", instanceId: mai2.instanceId }) === null, "マイ・アスカでアタック")
    assert(onFieldMagic(s2, "p1", FLAMEFIELD), "歌でないマジックは破棄されない")
    assert(mai2.isRested, "回復しない")
}

console.log("=== F19コスト BSC18-028-3 アタックステップ開始時に【歌】を破棄し、衣装のディアナを召喚して自身はデッキの下へ／歌が無ければ何もしない ===")
{
    const s = game("diana-pay")
    const diana = put(s, "p1", DIANA, 2)
    placeMagic(s, "p1", ANGEL)
    s.players.p1.hand = [DIANA_X]
    toAttackStep(s)
    assert(!onFieldMagic(s, "p1", ANGEL) && s.players.p1.trashCards.includes(ANGEL), "【歌】を破棄して払った")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === DIANA_X), "［漆黒の女神］を召喚した")
    assert(!s.players.p1.field.spirits.includes(diana) && s.players.p1.deck[s.players.p1.deck.length - 1] === DIANA, "このスピリットはデッキの下へ")

    const s2 = game("diana-nopay")
    const diana2 = put(s2, "p1", DIANA, 2)
    s2.players.p1.hand = [DIANA_X]
    toAttackStep(s2)
    assert(s2.players.p1.field.spirits.includes(diana2) && s2.players.p1.hand.includes(DIANA_X), "【歌】が無ければ発揮しない")

    // 置くコアはフィールドのコアでも賄える（効果文にリザーブ限定の記載は無い。#1584）
    const s3 = game("diana-field-cores", true)
    put(s3, "p1", DIANA, 2)
    placeMagic(s3, "p1", ANGEL)
    s3.players.p1.hand = [DIANA_X]
    s3.players.p1.reserve = 1
    toAttackStep(s3)
    assert(s3.pendingChoice?.options?.includes("発動する") === true, "発動確認が出る")
    assert(act(s3, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    assert(s3.pendingChoice?.options?.includes("コア3個（Lv3）") === true, `リザーブ1個でもフィールドのコアでLv3まで選べる（実際: ${s3.pendingChoice?.options}）`)
    assert(act(s3, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" }) === null, "コア1個で召喚する")
    const summoned3 = s3.players.p1.field.spirits.find((i) => i.cardId === DIANA_X)
    assert(s3.pendingChoice === null && summoned3?.cores === 1, `［漆黒の女神］をコア1個で召喚した（実際: ${summoned3?.cores}）`)
    assert(s3.players.p1.reserve === 2, "戻ったこのスピリットのコア2個がリザーブへ（1-1+2）")

    const s4 = game("diana-no-reserve")
    put(s4, "p1", DIANA, 2)
    placeMagic(s4, "p1", ANGEL)
    s4.players.p1.hand = [DIANA_X]
    s4.players.p1.reserve = 0
    toAttackStep(s4)
    assert(s4.players.p1.field.spirits.some((i) => i.cardId === DIANA_X), "リザーブが無くてもフィールドのコアで召喚できる")
    assert(s4.players.p1.deck[s4.players.p1.deck.length - 1] === DIANA, "このスピリットはデッキの下へ戻る")
}

console.log("=== whileCondition BSC18-032-3 【歌】がある間、BPを比べ破壊した相手のスピリットのコアはボイドへ／歌が無ければリザーブへ ===")
{
    const run = (seed: string, songs: number): { s: GameState; reserveBefore: number } => {
        const s = game(seed)
        const mai = put(s, "p1", MAI, 4) // Lv3
        for (let i = 0; i < songs; i++) placeMagic(s, "p1", i === 0 ? ANGEL : CUTE)
        const blocker = put(s, "p2", VANILLA, 2)
        const reserveBefore = s.players.p2.reserve
        toAttackStep(s)
        battleToResolve(s, mai, blocker)
        assert(!s.players.p2.field.spirits.includes(blocker), "ブロッカーは破壊された")
        return { s, reserveBefore }
    }
    // 032-2 のコストで【歌】1枚を破棄しても、もう1枚残っていれば効く
    const withSong = run("mai-void", 2)
    assert(withSong.s.players.p2.reserve === withSong.reserveBefore, "破壊されたスピリットのコアはボイドへ（リザーブは増えない）")
    const noSong = run("mai-reserve", 0)
    assert(noSong.s.players.p2.reserve === noSong.reserveBefore + 2, "【歌】が無ければコアはリザーブへ")
}

console.log("=== BSC18-028-2 アルティメットとバトルしているトワイライトゴシックは BP+10000 ===")
{
    const s = game("diana-aura")
    const diana = put(s, "p1", DIANA, 1) // Lv1 BP4000
    const wendy = put(s, "p1", WENDY, 1)
    const ult = put(s, "p2", RACHEL, 1)
    toAttackStep(s)
    assert(act(s, "p1", { type: "attack", instanceId: diana.instanceId }) === null, "ディアナでアタック")
    assert(act(s, "p2", { type: "pass" }) === null, "フラッシュ①防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "フラッシュ①攻撃側パス")
    assert(act(s, "p2", { type: "block", instanceId: ult.instanceId }) === null, "アルティメットでブロック")
    assert(effectiveBp(s, "p1", diana) === 14000, `バトル中は BP+10000（実際: ${effectiveBp(s, "p1", diana)}）`)
    assert(effectiveBp(s, "p1", wendy) === 1000, "バトルしていないものには効かない")
}

console.log("=== BSC18-030-2 召喚時に相手のネクサス1つを手札に戻す／030-3 エンドステップに【歌】があればトラッシュのコアすべてを置く ===")
{
    const s = game("seina-nexus")
    const nexus = put(s, "p2", "BS01-106", 1)
    s.players.p2.hand = []
    fireSummonTrigger(s, "p1", put(s, "p1", SEINA, 1))
    assert(!s.players.p2.field.nexuses.includes(nexus) && s.players.p2.hand.includes("BS01-106"), "相手のネクサスは手札へ")

    const s2 = game("seina-end")
    const seina = put(s2, "p1", SEINA, 2)
    placeMagic(s2, "p1", ANGEL)
    s2.players.p1.trashCores = 3
    assert(act(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    endTurn(s2)
    assert(s2.players.p1.trashCores === 0 && seina.cores === 5, `トラッシュのコアすべてを置いた（実際: ${seina.cores}）`)

    const s3 = game("seina-end-nosong")
    const seina3 = put(s3, "p1", SEINA, 2)
    s3.players.p1.trashCores = 3
    assert(act(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    endTurn(s3)
    assert(s3.players.p1.trashCores === 3 && seina3.cores === 2, "【歌】が無ければ置かない")
}

console.log("=== BSC18-035 召喚条件：詩姫がいなければ召喚できない／Uトリガーヒットで BP-10000 し、初めて BP0 になったら詩姫を無償召喚 ===")
{
    const s = game("rachel-cond")
    s.players.p1.hand = [RACHEL]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) !== null, "詩姫がいなければ召喚できない")
    put(s, "p1", WENDY, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "詩姫がいれば召喚できる")

    const s2 = game("rachel-utrigger")
    put(s2, "p1", WENDY, 1)
    const rachel = put(s2, "p1", RACHEL, 1)
    const foe = put(s2, "p2", HADES, 1) // BP4000
    s2.players.p1.trashCards = [WENDY]
    s2.players.p2.deck = [VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    toAttackStep(s2)
    assert(act(s2, "p1", { type: "attack", instanceId: rachel.instanceId }) === null, "ラクェルでアタック")
    assert(effectiveBp(s2, "p2", foe) === 0, `ヒットして相手は BP-10000 で BP0（実際: ${effectiveBp(s2, "p2", foe)}）`)
    assert(s2.players.p2.field.spirits.includes(foe), "BP0 でも破壊されない")
    assert(s2.players.p1.field.spirits.filter((i) => i.cardId === WENDY).length === 2, "トラッシュの詩姫を無償召喚した")
}

console.log("=== BSC18-020-2 詩姫でないコスト6以上のスピリットは疲労状態で召喚する／詩姫は回復状態 ===")
{
    const s = game("sefi-exhausted")
    put(s, "p1", SEFI, 1)
    s.players.p1.hand = [BIG6]
    assert(getCard(BIG6).cost >= 6 && !getCard(BIG6).family.includes("詩姫"), "双蛇ヒュドラムは詩姫でないコスト6")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "詩姫でないスピリットを召喚")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === BIG6)
    assert(summoned?.isRested === true, "疲労状態で召喚された")

    const s2 = game("sefi-shihime")
    put(s2, "p1", SEFI, 1)
    s2.players.p1.hand = [SEFI_COSTUME]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "詩姫・コスト6を召喚")
    const summoned2 = s2.players.p1.field.spirits.find((i) => i.cardId === SEFI_COSTUME)
    assert(summoned2?.isRested === false, "詩姫は回復状態で召喚された")
}

console.log("=== BSC18-021-2 プリティアニマルズは BP+3000／021-3 BPを比べ破壊したら詩姫1体を回復 ===")
{
    const s = game("sefi-costume")
    const costume = put(s, "p1", SEFI_COSTUME, 3) // Lv2 BP6000
    const wendy = put(s, "p1", WENDY, 1)
    assert(effectiveBp(s, "p1", costume) === 9000, `自身は BP+3000（実際: ${effectiveBp(s, "p1", costume)}）`)
    assert(effectiveBp(s, "p1", wendy) === 4000, "同じチームのウェンディも BP+3000")
    costume.isRested = true
    const attacker = put(s, "p1", HADES, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    toAttackStep(s)
    battleToResolve(s, attacker, blocker)
    assert(!s.players.p2.field.spirits.includes(blocker), "ブロッカーは破壊された")
    assert(!costume.isRested, "疲労状態の詩姫が回復した")
}

console.log("=== BSC18-X02-2 トワイライトゴシックが BPを比べ破壊したら相手のライフのコア1個をリザーブへ／X02-3・X02-4 の制約 ===")
{
    const s = game("diana-x")
    const dianaX = put(s, "p1", DIANA_X, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    toAttackStep(s)
    battleToResolve(s, dianaX, blocker)
    assert(!s.players.p2.field.spirits.includes(blocker), "ブロッカーは破壊された")
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.reserve === reserveBefore + 2, "相手のライフのコア1個がリザーブへ（破壊されたブロッカーのコアと合わせて+2）")

    const s2 = game("diana-x-constraint")
    const lv2 = put(s2, "p1", DIANA_X, 2)
    assert(activeConstraints(s2, "p1", lv2).some((c) => c.type === "canDirectAttack" && c.includeUltimate === true), "Lv2 でアルティメットも指定できる")
    const s3 = game("diana-x-lv1")
    const lv1 = put(s3, "p1", DIANA_X, 1)
    assert(!activeConstraints(s3, "p1", lv1).some((c) => c.type === "canDirectAttack"), "Lv1 では指定できない")
}

console.log("すべてのチェックに合格しました 🎉")
