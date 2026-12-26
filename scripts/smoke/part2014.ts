// smoke パート2014（#2125 SDBSC47 u04 の12枚：BSC33-020〜047・X02。docs/design/SDBSC47_PLAN_basic.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const TG2 = "BSC23-020" // ［レイヤ・クワトロ］（【トワイライトゴシック】・コスト1）
const TG6 = "BSC18-027" // ［黒曜石の乙女］ネイ・ランテイル（【トワイライトゴシック】・コスト6）
const TG4 = "BSC18-028" // ディアナ・フルール（【トワイライトゴシック】・コスト4）
const PRETTY = "BSC18-016" // ウェンディ・ケイト（【プリティアニマルズ】・コスト1）
const HOST6 = "BSC16-011" // ［パペットアイドル］ヒルダ・マーガレット（詩姫・コスト6）
const HOST4 = "BSC33-043" // ［学園制服］グリムの歌姫シンデレラ（黄・コスト2）ではなく下で確認する

// 未実装の参照先（プロデューサーアレックス／制服でないコフィーナ）は名前だけ同じテスト用カードで確かめる
const T_ALEX = "TEST-BSC33U04-ALEX"
CARD_DB.set(T_ALEX, { ...getCard(VANILLA), cardId: T_ALEX, name: "プロデューサーアレックス", effects: [] } as never)
const T_KOFI = "TEST-BSC33U04-KOFI"
CARD_DB.set(T_KOFI, {
    ...getCard(VANILLA), cardId: T_KOFI, name: "［子フィンクスアイドル］コフィーナ",
    family: ["詩姫", "衣装"], team: ["グランシエスタ"], effects: [],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string, number][] = [
        ["BSC33-020", "［アイドル七将］ベルゼリア・ビート", 2], ["BSC33-021", "［磨羯歌姫］ボル美", 2],
        ["BSC33-022", "［冬の装い］ドーラ・クルセイル", 1], ["BSC33-027", "［学園制服］レオナ・ライクブーム", 2],
        ["BSC33-030", "［執事娘］ウィーゼ・Z・サンダー", 2],
        ["BSC33-033", "［学園制服］コフィーナ", 2], ["BSC33-037", "［学園制服］セイクレア・メトゥーム", 3],
        ["BSC33-043", "［学園制服］グリムの歌姫シンデレラ", 1],
        ["BSC33-047", "［学園の熾天使］アラフィエル", 4], ["BSC33-X02", "［冬の装い］ノア・フルール", 4],
    ]
    for (const [id, name, n] of names) {
        assert(getCard(id).name === name, `${id} は ${name}`)
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLA")
    assert((getCard(TG2).team ?? []).includes("トワイライトゴシック"), "TG2 は【トワイライトゴシック】")
    assert((getCard(PRETTY).team ?? []).includes("プリティアニマルズ"), "PRETTY は【プリティアニマルズ】")
    assert(getCard(HOST6).family.includes("詩姫") && getCard(HOST6).cost === 6, "HOST6 は詩姫・コスト6")
    assert(getCard("BSC33-030").family.includes("衣装") && !getCard("BSC33-030").family.includes("制服"),
        "030 は制服を持たないウィーゼ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.tegamoto = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].some((i) => i.cardId === cardId)
}

// 選択待ちを「発動する／指定の選択肢／先頭」で答え続ける（対話場面の再開確認用）
function answerAll(s: GameState, prefer?: string): void {
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = (prefer && pc.options?.find((o) => o.includes(prefer)))
                ?? pc.options?.find((o) => o.includes("発動する")) ?? pc.options?.[0]
            act(s, pc.pid, { type: "resolveChoice", option: opt! })
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function attack(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.phase = "attack"
    s.turnPlayer = pid
    s.priorityPlayer = pid
    handleAction(s, pid, { type: "attack", instanceId: inst.instanceId })
    answerAll(s)
}

console.log("=== 1. BSC33-020：バースト（トラッシュからコスト合計13まで召喚＋自身召喚）／Lv3シンボル追加 ===")
{
    const s = game("020a", true)
    s.players.p1.burst = "BSC33-020"
    s.players.p1.trashCards = [TG6, TG4, VANILLA]
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = ["BSC33-021"] // 召喚時効果を持つスピリット
    act(s, "p2", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", "BSC33-020"), "020-e1: バースト発揮後に自身を召喚する")
    assert(onField(s, "p1", TG6) || onField(s, "p1", TG4), "020-e1: トラッシュの【トワイライトゴシック】を召喚する")
    assert(!onField(s, "p1", VANILLA) && s.players.p1.trashCards.includes(VANILLA),
        "020-e1: チームを持たないカードは召喚しない")
}
{
    // 召喚時効果の無いスピリットの召喚では発動しない
    const s = game("020b", true)
    s.players.p1.burst = "BSC33-020"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [VANILLA]
    act(s, "p2", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(!onField(s, "p1", "BSC33-020") && s.players.p1.burst === "BSC33-020",
        "020-e1: 『召喚時』発揮後でなければバーストは発動しない")
}
{
    const s = game("020c")
    put(s, "p1", "BSC33-020", 4) // Lv3
    put(s, "p1", TG2, 1)
    assert(countSymbols(s.players.p1, ["yellow"]) === 2, "020-e2: メインステップではシンボルは増えない")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["yellow"]) === 4,
        "020-e2: 自分のアタックステップ中【トワイライトゴシック】すべてに黄シンボル+1")
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["yellow"]) === 2, "020-e2: 相手のアタックステップでは増えない")
}

console.log("=== 2. BSC33-021：召喚時デッキの下からドロー（最大3）／アタックしたときコアをリザーブへ ===")
{
    const s = game("021a", true)
    put(s, "p1", TG2, 1)
    put(s, "p1", TG4, 1)
    put(s, "p1", TG6, 1)
    s.players.p1.deck = [...Array.from({ length: 37 }, () => VANILLA), "BSC33-043", "BSC33-037", TG4]
    s.players.p1.hand = ["BSC33-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.hand.includes(TG4) && s.players.p1.hand.includes("BSC33-037")
        && s.players.p1.hand.includes("BSC33-043") && s.players.p1.hand.length === 3,
        "021-e1: チーム持ち4体でもデッキの下から最大3枚ドロー")
}
{
    const s = game("021b")
    const me = put(s, "p1", "BSC33-021", 2) // Lv2
    const ally = put(s, "p1", TG2, 1)
    const foe = put(s, "p2", VANILLA, 2)
    const reserveBefore = s.players.p2.reserve
    attack(s, "p1", ally)
    assert(foe.cores === 1 && s.players.p2.reserve === reserveBefore + 1,
        "021-e2: Lv2でチーム持ちがアタックしたとき相手スピリットのコア1個をリザーブへ")
    void me
}
{
    const s = game("021c")
    put(s, "p1", "BSC33-021", 1) // Lv1
    const ally = put(s, "p1", TG2, 1)
    const foe = put(s, "p2", VANILLA, 2)
    attack(s, "p1", ally)
    assert(foe.cores === 2, "021-e2: Lv1では発揮しない")
}

console.log("=== 3. BSC33-022：【マイユニット：1】BP-3000しBP0を破壊 ===")
{
    const s = game("022a", true)
    const me = put(s, "p1", "BSC33-022", 1)
    put(s, "p1", "BSC33-043", 1) // 詩姫・回復状態
    const foe = put(s, "p2", VANILLA, 1) // BP1000
    attack(s, "p1", me)
    assert(!s.players.p2.field.spirits.includes(foe), "022-e1: BP-3000でBP0になった相手スピリットを破壊する")
}
{
    const s = game("022b", true)
    const me = put(s, "p1", "BSC33-022", 1)
    const ally = put(s, "p1", "BSC33-043", 1)
    ally.isRested = true
    const foe = put(s, "p2", VANILLA, 1)
    attack(s, "p1", me)
    assert(s.players.p2.field.spirits.includes(foe) && effectiveBp(s, "p2", foe) === 1000,
        "022-e1: 回復状態の詩姫がいなければ並べられずBPも下がらない")
}

console.log("=== 4. BSC33-027：戻り免疫／他のチーム持ちが疲労したとき回復 ===")
{
    const s = game("027a")
    put(s, "p1", "BSC33-027", 1)
    const ally = put(s, "p1", PRETTY, 1)
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "return", to: "hand", count: 1, filter: { nameContains: "ウェンディ" } })
    assert(s.players.p1.field.spirits.includes(ally), "027-e1: 【プリティアニマルズ】は相手の効果で手札に戻らない")
    resolveAction(s, "p2", foe, { type: "return", to: "deckBottom", count: 1, filter: { nameContains: "ウェンディ" } })
    assert(s.players.p1.field.spirits.includes(ally), "027-e1: デッキにも戻らない")
}
{
    const s = game("027b")
    const me = put(s, "p1", "BSC33-027", 2) // Lv2
    me.isRested = true
    const ally = put(s, "p1", PRETTY, 1)
    attack(s, "p1", ally) // アタックで疲労する
    assert(!me.isRested, "027-e2: 他の【プリティアニマルズ】が疲労したとき回復する")
}
{
    const s = game("027c")
    const me = put(s, "p1", "BSC33-027", 1) // Lv1
    const ally = put(s, "p1", PRETTY, 1)
    me.isRested = true
    attack(s, "p1", ally)
    assert(me.isRested, "027-e2: Lv1では回復しない")
}

console.log("=== 6. BSC33-030：召喚時オープン3枚／Lv3戻り免疫 ===")
{
    const s = game("030a", true)
    s.players.p1.deck = [T_ALEX, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = ["BSC33-030"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.hand.includes(T_ALEX), "030-e1: オープンした中のカード名：「プロデューサーアレックス」を手札に加える")
    assert(s.players.p1.deck.length === 39, "030-e1: 残りはデッキの上か下だけに戻す")
}
{
    const s = game("030b")
    put(s, "p1", "BSC33-030", 3) // Lv3
    const ally = put(s, "p1", "BSC33-033", 1) // 【グランシエスタ】
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "return", to: "hand", count: 1, filter: { nameContains: "コフィーナ" } })
    assert(s.players.p1.field.spirits.includes(ally), "030-e2: Lv3で【グランシエスタ】は相手の効果で戻らない")
    const s2 = game("030c")
    put(s2, "p1", "BSC33-030", 1) // Lv1
    const ally2 = put(s2, "p1", "BSC33-033", 1)
    const foe2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", foe2, { type: "return", to: "hand", count: 1, filter: { nameContains: "コフィーナ" } })
    assert(!s2.players.p1.field.spirits.includes(ally2), "030-e2: Lv1では戻る")
}

console.log("=== 7. BSC33-033：召喚時BP-2000／アタック時入れ替え ===")
{
    const s = game("033a", true)
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC33-033"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(!s.players.p2.field.spirits.includes(foe), "033-e1: 召喚時BP-2000でBP0になった相手スピリットを破壊する")
}
{
    const s = game("033b", true)
    const me = put(s, "p1", "BSC33-033", 1)
    s.players.p1.hand = [T_KOFI]
    attack(s, "p1", me)
    assert(s.players.p1.hand.includes("BSC33-033") && onField(s, "p1", T_KOFI),
        "033-e2: 自身を手札に戻し、制服でないコフィーナを無償召喚する")
}

console.log("=== 8. BSC33-037：バーストBP-5000／召喚・アタック時BP-3000 ===")
{
    const s = game("037a", true)
    s.players.p1.burst = "BSC33-037"
    const foe = put(s, "p2", VANILLA, 1)
    attack(s, "p2", foe)
    assert(!s.players.p2.field.spirits.includes(foe) && onField(s, "p1", "BSC33-037"),
        "037-e1: 相手のアタック後バーストでBP-5000破壊し、自身を召喚する")
}
{
    const s = game("037b", true)
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC33-037"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(!s.players.p2.field.spirits.includes(foe), "037-e2: 召喚時BP-3000で破壊する")
    const foe2 = put(s, "p2", VANILLA, 1)
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "BSC33-037")!
    attack(s, "p1", me)
    assert(!s.players.p2.field.spirits.includes(foe2), "037-e3: アタック時BP-3000で破壊する")
}

console.log("=== 9. BSC33-043：制服はコスト4以下の相手スピリットからブロックされない ===")
{
    const s = game("043a", true)
    const me = put(s, "p1", "BSC33-043", 1)
    const blocker = put(s, "p2", VANILLA, 1) // コスト1
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    passFlash(s)
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err !== null, `043-e1: コスト4以下の相手スピリットではブロックできない (err=${err})`)
}
{
    const s = game("043b", true)
    put(s, "p1", "BSC33-043", 1)
    const attacker = put(s, "p1", VANILLA, 1) // 制服でない
    const blocker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    answerAll(s)
    passFlash(s)
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err === null, `043-e1: 制服でないスピリットはブロックされる (err=${err})`)
}

console.log("=== 11. BSC33-047：《煌臨》・全チーム・煌臨時デッキ下・煌臨中Lv2免疫付与 ===")
{
    const s = game("047a", true)
    s.players.p1.soulCore = { zone: "reserve" }
    const host = put(s, "p1", "BSC33-037", 2) // 黄・コスト4・Lv2（制服）
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC33-047"]
    s.phase = "attack"
    s.isFlashTiming = true
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    answerAll(s)
    assert(err === null && onField(s, "p1", "BSC33-047"), `047-e1: 黄・コスト4以上に《煌臨》 (err=${err})`)
    assert(!s.players.p2.field.spirits.includes(foe)
        && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA,
        "047-e3: 煌臨時に相手スピリット1体をデッキの下に戻す")
    const ally = put(s, "p1", "BSC33-043", 1) // 制服
    const foe2 = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe2, { type: "destroy", count: 1, filter: { nameContains: "シンデレラ" } })
    assert(s.players.p1.field.spirits.includes(ally),
        "047-e4: 【煌臨中】Lv2で制服すべては相手スピリットの効果を受けない")
}
{
    const s = game("047b", true)
    s.players.p1.soulCore = { zone: "reserve" }
    const host = put(s, "p1", VANILLA, 1) // 赤・コスト1
    s.players.p1.hand = ["BSC33-047"]
    s.phase = "attack"
    s.isFlashTiming = true
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.players.p1.hand.includes("BSC33-047"), "047-e1: 黄・コスト4以上でない対象には《煌臨》できない")
}

console.log("=== 12. BSC33-X02：《煌臨》・煌臨/アタック時破壊・煌臨中Lv3ゲーム中1回 ===")
{
    const s = game("x02a", true)
    s.players.p1.soulCore = { zone: "reserve" }
    const host = put(s, "p1", HOST6, 4) // 詩姫・コスト6・Lv3相当のコア
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BSC33-X02"]
    s.players.p1.tegamoto = [VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA]
    s.players.p2.tegamoto = [VANILLA]
    s.phase = "attack"
    s.isFlashTiming = true
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    answerAll(s)
    assert(err === null && onField(s, "p1", "BSC33-X02"), `X02-e1: 詩姫・コスト6以上に《煌臨》 (err=${err})`)
    assert(!s.players.p2.field.spirits.includes(foe), "X02-e2: 煌臨時にBP12000以下の相手スピリットを破壊する")
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "BSC33-X02")!
    const foe2 = put(s, "p2", VANILLA, 1)
    attack(s, "p1", me)
    assert(!s.players.p2.field.spirits.includes(foe2), "X02-e3: アタック時にBP12000以下の相手スピリットを破壊する")
    assert(s.players.p1.hand.length === 3 && s.players.p2.hand.length === 3
        && s.players.p1.tegamoto.length === 0 && s.players.p2.tegamoto.length === 0,
        "X02-e4: 【煌臨中】Lv3アタック時、お互い手札/手元を破棄し手札3枚までドロー")
    // ゲーム中1回：2回目のアタックでは発揮しない
    me.isRested = false
    s.players.p1.hand = [VANILLA]
    s.players.p2.hand = [VANILLA]
    attack(s, "p1", me)
    assert(s.players.p1.hand.length === 1 && s.players.p2.hand.length === 1,
        "X02-e4: ゲーム中に1回しか使えない")
}

{
    // 047-e2: すべてのチームを持つ（カード単体で見る場所）
    const s = game("047c")
    s.players.p1.trashCards = ["BSC33-047"]
    resolveAction(s, "p1", null, {
        type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1,
        pick: { cardType: "spirit", team: "トワイライトゴシック" },
    })
    assert(onField(s, "p1", "BSC33-047"), "047-e2: 【トワイライトゴシック】を持つものとして選べる")
}

console.log("すべてのチェックに合格しました 🎉（part2014）")
