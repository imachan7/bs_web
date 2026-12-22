// smoke パート1460（BS34 u15：F22 globalConstraint bounceRedirect・F23 return deckBottom all のネクサス/バースト包含・F24 AuraCondition ownFieldOnlySymbolColor）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { burstZoneChoiceId } from "../../shared/rules"

const GOOD_LUCK = "BS34-066" // No.40 グッドラックヒル（白・ネクサス・コスト4）
const GENJI_MAGIC = "BS34-079" // 源氏八極無双陣（白・マジック・コスト5）
const DAYBREAK = "BS34-X04" // 天下武者デイブレイク・サード（白・スピリット・コスト5）
const ICE_CIRCLE = "BS34-078" // 氷雪サークル（白・マジック・コスト4）
const GINREI = "BS34-CP04" // 機巧の起導士ギンレイ（白・スピリット・コスト5）
const GENJI_SPIRIT = "BS31-041" // 源氏八騎 日数ディフェンダー（白・スピリット）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GOOD_LUCK).name === "No.40 グッドラックヒル" && getCard(GOOD_LUCK).type === "nexus", "BS34-066はネクサス")
    assert(getCard(GENJI_MAGIC).name === "源氏八極無双陣" && getCard(GENJI_MAGIC).type === "magic", "BS34-079はマジック")
    assert(getCard(DAYBREAK).name === "天下武者デイブレイク・サード" && getCard(DAYBREAK).type === "spirit", "BS34-X04はスピリット")
    assert(getCard(ICE_CIRCLE).name === "氷雪サークル" && getCard(ICE_CIRCLE).type === "magic", "BS34-078はマジック")
    assert(getCard(GINREI).name === "機巧の起導士ギンレイ" && getCard(GINREI).type === "spirit", "BS34-CP04はスピリット")
    assert(getCard(GENJI_SPIRIT).name.includes("源氏") && getCard(GENJI_SPIRIT).type === "spirit", "BS31-041は源氏スピリット")
    assert(getCard(ULTIMATE).type === "ultimate", "BS24-058はアルティメット")
    assert(getCard(RED_VANILLA).name === "ロクケラトプス" && getCard(RED_VANILLA).colors[0] === "red", "BS01-002は赤スピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 20 }, () => RED_VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => RED_VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F22 動く場面：Lv2グッドラックヒルでソウルコアを払い相手スピリット2体を好きな順でデッキの上に戻す ===")
{
    const s = game("f22-ok", true)
    s.phase = "attack"
    putNexus(s, "p1", GOOD_LUCK, 3) // Lv2
    const oppA = putSpirit(s, "p2", RED_VANILLA, 1)
    const oppB = putSpirit(s, "p2", GENJI_SPIRIT, 1)
    s.players.p2.hand = []
    const deckBefore = s.players.p2.deck.length

    resolveAction(s, "p1", null, { type: "return", to: "hand", all: true })
    assert(s.pendingChoice?.bounceRedirectChoice !== undefined, "F22: 振り替え確認の選択待ちが出る")
    assert(
        (s.pendingChoice?.options ?? []).includes("デッキの上に戻す") && (s.pendingChoice?.options ?? []).includes("デッキの下に戻す"),
        "F22: デッキの上/下の選択肢が出る",
    )
    const r1 = handleAction(s, "p1", { type: "resolveChoice", option: "デッキの上に戻す" })
    assert(r1 === null, `F22: 上選択が通る (${r1 ?? ""})`)
    assert(s.players.p1.soulCore?.zone === "trash", "F22: ソウルコアがトラッシュに置かれる")
    assert(s.pendingChoice?.bounceRedirectOrder !== undefined, "F22: 2体なので順番選択が出る")

    // oppA を先に選ぶ（unshift なので後から積まれる oppB がデッキの一番上）
    const r2 = handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(r2 === null, `F22: 順番選択が通る (${r2 ?? ""})`)
    assert(s.pendingChoice === null, "F22: 選択完了")
    assert(s.players.p2.field.spirits.length === 0, "F22: 相手スピリット2体が場を離れた")
    assert(s.players.p2.hand.length === 0, "F22: 手札には戻らない")
    assert(s.players.p2.deck.length === deckBefore + 2, "F22: デッキが2枚増えた")
    assert(s.players.p2.deck[0] === GENJI_SPIRIT && s.players.p2.deck[1] === RED_VANILLA, "F22: 選んだ順でデッキの上に戻った")
}

console.log("=== 2. F22 動く場面（スピリット上のソウルコア支払いで消滅しても振り替え成立） ===")
{
    const s = game("f22-spirit-sc", true)
    s.phase = "attack"
    putNexus(s, "p1", GOOD_LUCK, 3)
    const carrier = putSpirit(s, "p1", RED_VANILLA, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: carrier.instanceId }
    const oppA = putSpirit(s, "p2", GENJI_SPIRIT, 1)
    s.players.p2.hand = []

    resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1 })
    assert(s.pendingChoice?.bounceRedirectChoice !== undefined, "F22: スピリット上のソウルコアでも確認が出る")
    const r = handleAction(s, "p1", { type: "resolveChoice", option: "デッキの下に戻す" })
    assert(r === null, `F22: 下選択が通る (${r ?? ""})`)
    const scAfter = s.players.p1.soulCore as { zone: string } | null
    assert(scAfter?.zone === "trash", "F22: スピリット上のソウルコアがトラッシュへ")
    assert(s.players.p1.field.spirits.length === 0, "F22: コア0になった自分のスピリットは消滅した")
    assert(s.players.p2.hand.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === GENJI_SPIRIT, "F22: 消滅しても相手スピリットはデッキの下に戻った")
}

console.log("=== 3. F22 動かない場面（トラッシュのソウルコア・アルティメット・メインステップ） ===")
{
    // 3a: トラッシュのソウルコアでは払えない
    const s1 = game("f22-no-trash", true)
    s1.phase = "attack"
    putNexus(s1, "p1", GOOD_LUCK, 3)
    s1.players.p1.soulCore = { zone: "trash" }
    putSpirit(s1, "p2", RED_VANILLA, 1)
    s1.players.p2.hand = []
    resolveAction(s1, "p1", null, { type: "return", to: "hand", count: 1 })
    assert(s1.pendingChoice === null, "F22: ソウルコアがトラッシュなら確認が出ない")
    assert(s1.players.p2.hand.length === 1, "F22: 通常どおり手札に戻る")

    // 3b: 相手のアルティメットは振り替えない
    const s2 = game("f22-no-ult", true)
    s2.phase = "attack"
    putNexus(s2, "p1", GOOD_LUCK, 3)
    putSpirit(s2, "p2", ULTIMATE, 3)
    s2.players.p2.hand = []
    resolveAction(s2, "p1", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["ultimate"] } })
    assert(s2.pendingChoice === null, "F22: アルティメットには確認が出ない")
    assert(s2.players.p2.hand.length === 1 && s2.players.p2.hand[0] === ULTIMATE, "F22: アルティメットは手札のまま")

    // 3c: メインステップでは動かない
    const s3 = game("f22-no-main", true)
    s3.phase = "main"
    putNexus(s3, "p1", GOOD_LUCK, 3)
    putSpirit(s3, "p2", RED_VANILLA, 1)
    s3.players.p2.hand = []
    resolveAction(s3, "p1", null, { type: "return", to: "hand", count: 1 })
    assert(s3.pendingChoice === null, "F22: メインステップでは確認が出ない")
    assert(s3.players.p2.hand.length === 1, "F22: メインステップは手札に戻る")
}

console.log("=== 4. F23 動く場面：源氏8体以上で相手のスピリット/U/ネクサス/バーストすべてを指定順でデッキの下へ ===")
{
    const s = game("f23-ok", true)
    s.phase = "main"
    // 両陣営合わせて源氏スピリット8体（p1 に 7体、p2 に 1体）
    for (let i = 0; i < 7; i++) putSpirit(s, "p1", GENJI_SPIRIT, 1)
    const oppSp = putSpirit(s, "p2", GENJI_SPIRIT, 1)
    const oppUlt = putSpirit(s, "p2", ULTIMATE, 3)
    const oppNex = putNexus(s, "p2", GOOD_LUCK, 0)
    s.players.p2.burst = DAYBREAK
    s.players.p2.burstSet = true
    const deckBefore = s.players.p2.deck.length
    const logBefore = s.log.length

    const magicEffect = getCard(GENJI_MAGIC).effects.find((e) => e.id === "BS34-079-e2")
    assert(magicEffect?.kind === "magic", "BS34-079-e2はマジック効果")
    resolveAction(s, "p1", null, magicEffect!.kind === "magic" ? magicEffect!.action : { type: "noop" })
    const burstId = burstZoneChoiceId("p2")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 4, "F23: 4枚すべてが順番選択の候補に入る")
    assert(s.pendingChoice?.candidates.includes(oppNex.instanceId) === true, "F23: 相手ネクサスが候補に含まれる")
    assert(s.pendingChoice?.candidates.includes(burstId) === true, "F23: 相手バーストが候補に含まれる")

    // 順番：ネクサス → バースト → スピリット → （残りのアルティメットが最後）
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppNex.instanceId }) === null, "F23: 1番目にネクサスを選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: burstId }) === null, "F23: 2番目にバーストを選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId }) === null, "F23: 3番目にスピリットを選択")
    assert(s.pendingChoice === null, "F23: 順番選択完了")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "F23: 相手スピリット/Uがすべて離れた")
    assert(s.players.p2.field.nexuses.length === 0, "F23: 相手ネクサスが離れた")
    assert(s.players.p2.burst === null && !s.players.p2.burstSet, "F23: 相手バーストが離れた")
    assert(s.players.p2.deck.length === deckBefore + 4, "F23: デッキが4枚増えた")
    const tail = s.players.p2.deck.slice(-4)
    assert(
        tail[0] === GOOD_LUCK && tail[1] === DAYBREAK && tail[2] === GENJI_SPIRIT && tail[3] === ULTIMATE,
        `F23: 選んだ順（ネクサス→バースト→スピリット→U）でデッキの下に積まれた (実際: ${tail.join(",")})`,
    )
    const newLogs = s.log.slice(logBefore).join("\n")
    assert(!newLogs.includes("天下武者デイブレイク・サード"), "F23: 非公開バーストのカード名はログに出ない")
}

console.log("=== 4b. F23 バーストの順番（先頭・最後） ===")
{
    const magicEffect = getCard(GENJI_MAGIC).effects.find((e) => e.id === "BS34-079-e2")
    const action = magicEffect?.kind === "magic" ? magicEffect.action : { type: "noop" as const }
    const burstId = burstZoneChoiceId("p2")

    // 先頭：バースト → ネクサス → スピリット
    const sHead = game("f23-head", true)
    sHead.phase = "main"
    for (let i = 0; i < 7; i++) putSpirit(sHead, "p1", GENJI_SPIRIT, 1)
    const spH = putSpirit(sHead, "p2", GENJI_SPIRIT, 1)
    const nxH = putNexus(sHead, "p2", GOOD_LUCK, 0)
    sHead.players.p2.burst = DAYBREAK
    sHead.players.p2.burstSet = true
    resolveAction(sHead, "p1", null, action)
    assert(handleAction(sHead, "p1", { type: "resolveChoice", instanceId: burstId }) === null, "F23先頭: 1番目にバースト")
    assert(handleAction(sHead, "p1", { type: "resolveChoice", instanceId: nxH.instanceId }) === null, "F23先頭: 2番目にネクサス")
    assert(sHead.pendingChoice === null && sHead.players.p2.burst === null && !sHead.players.p2.burstSet, "F23先頭: 完了・バースト離脱")
    const tailH = sHead.players.p2.deck.slice(-3)
    assert(tailH[0] === DAYBREAK && tailH[1] === GOOD_LUCK && tailH[2] === GENJI_SPIRIT, `F23先頭: バースト→ネクサス→スピリット (${tailH.join(",")})`)
    assert(spH.instanceId.length > 0, "F23先頭: 対象スピリット使用")

    // 最後：スピリット → ネクサス → バースト
    const sTail = game("f23-tail", true)
    sTail.phase = "main"
    for (let i = 0; i < 7; i++) putSpirit(sTail, "p1", GENJI_SPIRIT, 1)
    const spT = putSpirit(sTail, "p2", GENJI_SPIRIT, 1)
    const nxT = putNexus(sTail, "p2", GOOD_LUCK, 0)
    sTail.players.p2.burst = DAYBREAK
    sTail.players.p2.burstSet = true
    resolveAction(sTail, "p1", null, action)
    assert(handleAction(sTail, "p1", { type: "resolveChoice", instanceId: spT.instanceId }) === null, "F23最後: 1番目にスピリット")
    assert(handleAction(sTail, "p1", { type: "resolveChoice", instanceId: nxT.instanceId }) === null, "F23最後: 2番目にネクサス")
    assert(sTail.pendingChoice === null && sTail.players.p2.burst === null && !sTail.players.p2.burstSet, "F23最後: 完了・バースト離脱")
    const tailT = sTail.players.p2.deck.slice(-3)
    assert(tailT[0] === GENJI_SPIRIT && tailT[1] === GOOD_LUCK && tailT[2] === DAYBREAK, `F23最後: スピリット→ネクサス→バースト (${tailT.join(",")})`)
}

console.log("=== 4c. F23 隣のスピリットの戻しが別効果で取り消されてもバーストがデッキの下に戻る ===")
{
    const s = game("f23-cancel-neighbor", true)
    s.phase = "main"
    for (let i = 0; i < 7; i++) putSpirit(s, "p1", GENJI_SPIRIT, 1)
    // BS33-XX02 Lv2 の ownSpiritReturned 条件（相手トラッシュ20枚以上）を満たす
    for (let i = 0; i < 20; i++) s.players.p1.trashCards.push(RED_VANILLA)
    const neighborSp = putSpirit(s, "p2", GENJI_SPIRIT, 1) // 白（非青）なので BS33-XX02 の誘発で破壊され戻しが取り消される
    const xx02 = putSpirit(s, "p2", "BS33-XX02", 4) // 青 Lv2
    s.players.p2.burst = DAYBREAK
    s.players.p2.burstSet = true
    const deckBefore = s.players.p2.deck.length
    const burstId = burstZoneChoiceId("p2")

    const magicEffect = getCard(GENJI_MAGIC).effects.find((e) => e.id === "BS34-079-e2")
    resolveAction(s, "p1", null, magicEffect!.kind === "magic" ? magicEffect!.action : { type: "noop" })
    // 順番：隣スピリット → バースト → BS33-XX02（隣スピリットは誘発で破壊されて戻しが消える）
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: neighborSp.instanceId }) === null, "F23取消: 1番目に隣スピリット")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: burstId }) === null, "F23取消: 2番目にバースト")
    assert(s.pendingChoice === null, "F23取消: 解決完了")
    assert(s.players.p2.trashCards.includes(GENJI_SPIRIT), "F23取消: 隣のスピリットは破壊されてトラッシュへ（戻しは取消）")
    assert(s.players.p2.burst === null && !s.players.p2.burstSet, "F23取消: 隣のスピリットの戻しが消えてもバーストは離れた")
    assert(s.players.p2.deck.length === deckBefore + 2, "F23取消: デッキの下にはバーストとBS33-XX02の2枚が戻った")
    const tail = s.players.p2.deck.slice(-2)
    assert(tail[0] === DAYBREAK && tail[1] === "BS33-XX02", `F23取消: バースト→BS33-XX02の順でデッキの下 (${tail.join(",")})`)
    assert(xx02.instanceId.length > 0, "F23取消: 対象参照")
}

console.log("=== 5. F23 動かない場面：源氏7体では1体手札戻しのみでネクサス・バーストは残る ===")
{
    const s = game("f23-no", false)
    s.phase = "main"
    for (let i = 0; i < 6; i++) putSpirit(s, "p1", GENJI_SPIRIT, 1)
    putSpirit(s, "p2", GENJI_SPIRIT, 1) // 合計7体
    putNexus(s, "p2", GOOD_LUCK, 0)
    s.players.p2.burst = DAYBREAK
    s.players.p2.burstSet = true
    s.players.p2.hand = []

    const magicEffect = getCard(GENJI_MAGIC).effects.find((e) => e.id === "BS34-079-e2")
    resolveAction(s, "p1", null, magicEffect!.kind === "magic" ? magicEffect!.action : { type: "noop" })
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === GENJI_SPIRIT, "F23: 7体なら1体手札戻し")
    assert(s.players.p2.field.nexuses.length === 1, "F23: 相手ネクサスは残る")
    assert(s.players.p2.burstSet && s.players.p2.burst === DAYBREAK, "F23: 相手バーストは残る")
}

console.log("=== 6. F24 動く場面：X04 Lv3アタック時に白シンボルのみ+相手バースト未セットでブロック不可 ===")
{
    const s = game("f24-ok", false)
    s.phase = "attack"
    const x04 = putSpirit(s, "p1", DAYBREAK, 4) // Lv3（白シンボルのみ）
    const blocker = putSpirit(s, "p2", RED_VANILLA, 1)
    s.players.p2.burst = null
    s.players.p2.burstSet = false

    const atk = handleAction(s, "p1", { type: "attack", instanceId: x04.instanceId })
    assert(atk === null, `F24: アタック成功 (${atk ?? ""})`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blk = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(blk !== null, "F24: 白シンボルのみ+相手バースト未セットならブロックできない")
}

console.log("=== 7. F24 動かない場面（他色シンボルあり・自アルティメットあり・相手バーストありならブロック可） ===")
{
    // 7a: 赤シンボルが混ざる
    const s1 = game("f24-no-red", false)
    s1.phase = "attack"
    const x04a = putSpirit(s1, "p1", DAYBREAK, 4)
    putSpirit(s1, "p1", RED_VANILLA, 1)
    const blkA = putSpirit(s1, "p2", RED_VANILLA, 1)
    handleAction(s1, "p1", { type: "attack", instanceId: x04a.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    handleAction(s1, "p1", { type: "pass" })
    assert(handleAction(s1, "p2", { type: "block", instanceId: blkA.instanceId }) === null, "F24: 赤シンボルがあればブロックできる")

    // 7b: 自分のアルティメット（究極シンボル）がある
    const s2 = game("f24-no-ult", false)
    s2.phase = "attack"
    const x04b = putSpirit(s2, "p1", DAYBREAK, 4)
    putSpirit(s2, "p1", ULTIMATE, 3)
    const blkB = putSpirit(s2, "p2", RED_VANILLA, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: x04b.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    assert(handleAction(s2, "p2", { type: "block", instanceId: blkB.instanceId }) === null, "F24: 自アルティメットがあればブロックできる")

    // 7c: 相手がバーストをセットしている
    const s3 = game("f24-no-burst", false)
    s3.phase = "attack"
    const x04c = putSpirit(s3, "p1", DAYBREAK, 4)
    const blkC = putSpirit(s3, "p2", RED_VANILLA, 1)
    s3.players.p2.burst = DAYBREAK
    s3.players.p2.burstSet = true
    handleAction(s3, "p1", { type: "attack", instanceId: x04c.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    assert(handleAction(s3, "p2", { type: "block", instanceId: blkC.instanceId }) === null, "F24: 相手バーストがあればブロックできる")
}

console.log("すべてのチェックに合格しました 🎉（part1460）")
