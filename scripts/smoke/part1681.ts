// smoke パート1681（BS36 u04 後半：F2 dest:"hand" picks・F4 pay return→destroy.budget.fromPaidBp・F5 asPaidOriginalCost・BS36-008/X01/CP01/CP02）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const PIUS = "BS36-008" // 五賢龍帝ピウス（赤/白・コスト8・Lv1:6000 / Lv2:8000 / Lv3:15000）
const AURELIUS = "BS36-X01" // 五賢龍帝アウレリウス（赤/紫・コスト12）
const PEGAS = "BS36-CP01" // 庚天獣レディアント・ペガス（赤・コスト5）
const WEDGETAIL = "BS36-CP02" // 丁騎士ウェッジテイル（緑・コスト5）
const HADRIANUS = "BS36-007" // 五賢龍帝ハドリアヌス（赤/青・コスト7・本来コスト召喚時ネクサス配置）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const MID_SPIRIT = "BS36-010" // 五賢龍帝トラヤヌス（Lv1:5000 / Lv2:9000）
const BRAVE1 = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・合体BP+3000・合体条件コスト3以上）
const BRAVE2 = "BS36-057" // 火魔神（赤・ブレイヴ）
const SHINOU = "BS36-X02" // 辰の十二神皇ウロヴォリアス（紫・神皇スピリット）
const NEXUS = "BS17-062" // 彷徨う天空寺院（ネクサス）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3:6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PIUS).name === "五賢龍帝ピウス" && getCard(PIUS).cost === 8, "PIUS確認")
    assert(getCard(AURELIUS).name === "五賢龍帝アウレリウス" && getCard(AURELIUS).cost === 12, "AURELIUS確認")
    assert(getCard(PEGAS).name === "庚天獣レディアント・ペガス" && getCard(PEGAS).cost === 5, "PEGAS確認")
    assert(getCard(WEDGETAIL).name === "丁騎士ウェッジテイル" && getCard(WEDGETAIL).cost === 5, "WEDGETAIL確認")
    assert(getCard(BRAVE1).type === "brave" && getCard(BRAVE2).type === "brave", "BRAVE確認")
    assert(getCard(SHINOU).family.includes("神皇"), "SHINOUは神皇")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS36-008 五賢龍帝ピウス（召喚時）：本来のコスト召喚でBP合計15000まで破壊／コスト5召喚では不発 ===")
{
    const s = game("pius-summon-ok")
    s.players.p1.hand = [PIUS]
    // 赤軽減1つ（通常軽減は本来のコスト扱い）
    put(s, "p1", VANILLA, 1)
    put(s, "p2", MID_SPIRIT, 2) // BP9000
    put(s, "p2", MID_SPIRIT, 1) // BP5000（合計14000 <= 15000）
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `BS36-008 本来のコスト召喚が成功すること: ${err}`)
    assert(s.players.p2.field.spirits.length === 0, `相手スピリット2体（BP合計14000）が破壊されること（残${s.players.p2.field.spirits.length}）`)
}
{
    const s = game("pius-summon-cost5-ng")
    s.players.p1.hand = [PIUS]
    put(s, "p2", MID_SPIRIT, 1) // BP5000
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, useOptionalCost: 5 })
    assert(err === null, `BS36-008 コスト5召喚が成功すること: ${err}`)
    assert(s.players.p2.field.spirits.length === 1, "コスト5召喚では召喚時効果が発揮せず相手スピリットが残ること")
}

console.log("=== 2. F4 & BS36-008 Lv2・3（対話あり・Q5874）：合体BP込みで手札に戻し、ブレイヴを残しても合体BPまで破壊 ===")
{
    const s = game("pius-f4-interactive", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    // p1: BS36-008 Lv2（BP8000）＋ BS10-062（合体BP+3000 → 実効BP11000）と、もう1体の五賢龍帝（BP5000）
    const pius = put(s, "p1", PIUS, 2)
    const brave = createInstance(BRAVE1, s.turn, 0)
    attachBrave(s, "p1", pius, brave)
    const otherGoken = put(s, "p1", HADRIANUS, 1) // BP5000
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", pius) === 11000, `合体後のピウスのBPが11000であること（実際${effectiveBp(s, "p1", pius)}）`)

    // p2: BP5000 × 2体（合計10000 <= 11000）
    const opp1 = put(s, "p2", MID_SPIRIT, 1) // BP5000
    const opp2 = put(s, "p2", MID_SPIRIT, 1) // BP5000

    // p2 が opp1 でアタック → p1 の BS36-008-e3 が誘発し、発動確認待ちになる
    const errAtk = handleAction(s, "p2", { type: "attack", instanceId: opp1.instanceId })
    assert(errAtk === null, `相手アタックが成功すること: ${errAtk}`)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "p1 に発動確認が出ること")

    // 1) 発動確認：「発動する」
    const err1 = handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(err1 === null, `発動確認の応答が成功すること: ${err1}`)

    // 2) コストとして戻す五賢龍帝を選ぶ（pius と otherGoken の2体から pius を選ぶ）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "戻すスピリット選択待ちになること")
    assert(s.pendingChoice!.candidates.includes(pius.instanceId) && s.pendingChoice!.candidates.includes(otherGoken.instanceId), "2体の五賢龍帝が候補に出ること")
    const err2 = handleAction(s, "p1", { type: "resolveChoice", instanceId: pius.instanceId })
    assert(err2 === null, `戻すスピリット選択が成功すること: ${err2}`)

    // 3) BP合計11000までの破壊対象トグル選択 → opp1 と opp2 の両方を選んで確定（バウンス待機は効果出口で確定）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "破壊対象トグル選択待ちになること")
    assert(s.pendingChoice!.counter?.max === 11000, `破壊予算の上限が合体BP11000であること（実際${s.pendingChoice!.counter?.max}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId }) === null, "1体目トグル")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId }) === null, "2体目トグル")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "トグル確定")

    // 4) Q5874：効果出口でブレイヴをスピリット状態で残すか確認 → 「残す」を選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "ブレイヴを残す確認待ちになること")
    const remainOpt = s.pendingChoice!.options?.find((o) => o.includes("残す"))
    assert(remainOpt !== undefined, "「残す」選択肢があること")
    const err3 = handleAction(s, "p1", { type: "resolveChoice", option: remainOpt! })
    assert(err3 === null, `ブレイヴを残す選択が成功すること: ${err3}`)

    assert(s.players.p1.hand.includes(PIUS), "BS36-008 が手札に戻っていること")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE1), "ブレイヴがスピリット状態でフィールドに残っていること")
    assert(s.players.p2.field.spirits.length === 0, `相手スピリット2体（BP合計10000）が破壊されていること（残${s.players.p2.field.spirits.length}）`)
}

console.log("=== 3. F4 & BS36-008 Lv2・3（動かない場面）：予算内に相手がいない／相手アルティメットのアタック ===")
{
    const s = game("pius-f4-no-target")
    s.turnPlayer = "p2"
    s.phase = "attack"
    put(s, "p1", PIUS, 2) // BP8000
    const oppBig = put(s, "p2", MID_SPIRIT, 2) // BP9000 (> 8000)
    const err = handleAction(s, "p2", { type: "attack", instanceId: oppBig.instanceId })
    assert(err === null, `相手アタックが成功すること: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PIUS), `破壊対象がBP予算内にいないためピウスは手札に戻らないこと（log: ${s.log.slice(-5).join(" / ")}）`)
    assert(s.players.p2.field.spirits.length === 1, "相手スピリットも破壊されないこと")
}
{
    const s = game("pius-f4-ult-attack-ng")
    s.turnPlayer = "p2"
    s.phase = "attack"
    put(s, "p1", PIUS, 2) // BP8000
    const oppUlt = put(s, "p2", ULTIMATE, 1) // BP6000 のアルティメット
    put(s, "p2", VANILLA, 1) // BP1000 のスピリット
    const err = handleAction(s, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(err === null, `相手アルティメットのアタックが成功すること: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PIUS), "相手のアルティメットのアタックではBS36-008-e3は発揮しないこと")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.ultimates.length === 1, "相手スピリット/アルティメットは破壊されないこと")
}

console.log("=== 4. F5 & BS36-X01 五賢龍帝アウレリウス（対話あり・Q5935）：全破壊後トラッシュの五賢龍帝を本来コスト扱い無償召喚 ===")
{
    const s = game("aurelius-f5-interactive", true)
    s.players.p1.hand = [AURELIUS, NEXUS]
    s.players.p1.trashCards = [HADRIANUS, VANILLA]
    // 相手のスピリットとアルティメット両方を用意
    put(s, "p2", VANILLA, 1)
    put(s, "p2", ULTIMATE, 1)

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `BS36-X01 本来のコスト召喚が成功すること: ${err}`)
    // トラッシュから五賢龍帝を選ぶ選択待ちへ（破壊待機は解決軸終了後にトラッシュへ）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "trash", "トラッシュから五賢龍帝を選ぶ選択待ちになること")
    assert(s.pendingChoice!.cardIndices?.length === 1 && s.pendingChoice!.cardIndices[0] === 0, "候補は五賢龍帝（index 0）のみでバニラは含まれないこと")

    // 五賢龍帝ハドリアヌスを選択 → 置くコア選択待ち（1個を置く）
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "トラッシュの五賢龍帝を選択")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "召喚時の置くコア選択待ちになること")
    const opt1 = s.pendingChoice!.options?.find((o) => o.includes("1個")) ?? s.pendingChoice!.options?.[0]
    assert(opt1 !== undefined, "コア選択の選択肢があること")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt1! }) === null, "コア1個で召喚確定")

    // Q5935：無償召喚されたハドリアヌスが「本来のコストを支払ったものとして」扱われ、召喚時効果（手札のネクサス配置）の選択待ちが出る
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "hand", "召喚されたハドリアヌスの本来コスト召喚時効果（手札のネクサス配置）が発揮すること")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "手札のネクサスを配置選択")
    // ネクサス配置の置くコア選択があれば0個で確定
    if (s.pendingChoice !== null && s.pendingChoice.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "ネクサス配置確定")
    }
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "相手のスピリット/アルティメットがすべて破壊されていること")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === HADRIANUS), "ハドリアヌスがトラッシュから召喚されていること")
    assert(s.players.p1.field.nexuses.some((nx) => nx.cardId === NEXUS), "Q5935：ハドリアヌスの本来コスト召喚時効果でネクサスが配置されていること")
}

console.log("=== 5. F5 & BS36-X01（動かない場面）：コスト5召喚では全破壊もトラッシュ召喚も起きない ===")
{
    const s = game("aurelius-cost5-ng")
    s.players.p1.hand = [AURELIUS]
    s.players.p1.trashCards = [HADRIANUS]
    put(s, "p2", VANILLA, 1)
    put(s, "p2", ULTIMATE, 1)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, useOptionalCost: 5 })
    assert(err === null, `BS36-X01 コスト5召喚が成功すること: ${err}`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.ultimates.length === 1, "コスト5召喚では相手スピリット/アルティメットが破壊されないこと")
    assert(s.players.p1.trashCards.includes(HADRIANUS), "コスト5召喚ではトラッシュの五賢龍帝も召喚されないこと")
}

console.log("=== 6. BS36-X01 アタック時（Lv2・3）：BP6000以上の相手アルティメットを破壊／Lv1では不発 ===")
{
    const s = game("aurelius-attack-lv2")
    s.phase = "attack"
    const x01 = put(s, "p1", AURELIUS, 3) // Lv2
    put(s, "p2", ULTIMATE, 1) // BP6000
    const err = handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId })
    assert(err === null, `Lv2アタック成功: ${err}`)
    assert(s.players.p2.field.ultimates.length === 0, "BP6000の相手アルティメットが破壊されること")
}
{
    const s = game("aurelius-attack-lv1-ng")
    s.phase = "attack"
    const x01 = put(s, "p1", AURELIUS, 1) // Lv1
    put(s, "p2", ULTIMATE, 1) // BP6000
    const err = handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId })
    assert(err === null, `Lv1アタック成功: ${err}`)
    assert(s.players.p2.field.ultimates.length === 1, "Lv1ではアタック時効果が発揮しないこと")
}

console.log("=== 7. F2 & BS36-CP01（対話あり）：5枚オープンからブレイヴ1枚と神皇スピリット1枚を手札に加え残り3枚を破棄 ===")
{
    const s = game("cp01-f2-interactive", true)
    s.players.p1.hand = [PEGAS]
    // デッキの上から5枚：BRAVE1, BRAVE2, SHINOU, VANILLA, VANILLA
    s.players.p1.deck = [BRAVE1, BRAVE2, SHINOU, VANILLA, VANILLA, VANILLA]

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `BS36-CP01 召喚が成功すること: ${err}`)
    // 「オープンできる」の確認
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "オープンすることを選べること")
    // 1枠目（ブレイヴ）が2枚あるため選択待ちになる
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "reveal", "オープンしたブレイヴの選択待ちになること")
    assert(s.pendingChoice!.cardIndices?.length === 2, `ブレイヴ候補が2枚であること（実際${s.pendingChoice!.cardIndices?.length}）`)

    // BRAVE2（index 1）を選ぶ → 2枠目（神皇スピリット）は1枚なので自動で選ばれ、残り3枚が破棄される
    const errPick = handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(errPick === null, `1枠目の選択が成功すること: ${errPick}`)
    assert(s.pendingChoice === null, "選択待ちが完了していること")
    assert(s.players.p1.hand.includes(BRAVE2) && s.players.p1.hand.includes(SHINOU), "選んだブレイヴと神皇スピリットが手札に加わっていること")
    assert(s.players.p1.hand.length === 2, `手札に加わったのは2枚だけであること（実際${s.players.p1.hand.length}）`)
    assert(s.players.p1.trashCards.length === 3 && s.players.p1.trashCards.includes(BRAVE1), `残り3枚（選ばれなかったブレイヴ＋バニラ2枚）が破棄されていること（実際${s.players.p1.trashCards.length}）`)
}

console.log("=== 7b. BS36-CP01（動かない）：オープンしないを選ぶと、デッキも手札も変わらない ===")
{
    const s = game("cp01-f2-decline", true)
    s.players.p1.hand = [PEGAS]
    s.players.p1.deck = [BRAVE1, BRAVE2, SHINOU, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BS36-CP01 召喚が成功すること")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.optional === true, "オープンするかの確認が出ること")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "オープンしないを選べること")
    assert(s.pendingChoice === null, "選択待ちが残らないこと")
    assert(s.players.p1.deck.length === 6 && s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 0, `デッキも手札もトラッシュも変わらないこと（デッキ${s.players.p1.deck.length}・手札${s.players.p1.hand.length}・トラッシュ${s.players.p1.trashCards.length}）`)
}

console.log("=== 8. F2 & BS36-CP01（動かない／片方のみ）：ブレイヴ0枚・神皇1枚なら神皇だけ手札に加え残り4枚を破棄 ===")
{
    const s = game("cp01-f2-partial")
    s.players.p1.hand = [PEGAS]
    s.players.p1.deck = [VANILLA, SHINOU, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `BS36-CP01 召喚が成功すること: ${err}`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === SHINOU, "神皇スピリット1枚だけが手札に加わること（非神皇は加わらない）")
    assert(s.players.p1.trashCards.length === 4, `残り4枚が破棄されること（実際${s.players.p1.trashCards.length}）`)
}

console.log("=== 9. BS36-CP01【合体時】Lv2・3：BP10000以下のスピリットにブロックされたときライフ1減／アルティメットブロックでは不発 ===")
{
    const s = game("cp01-blocked-spirit")
    s.phase = "attack"
    const pegas = put(s, "p1", PEGAS, 2) // Lv2
    attachBrave(s, "p1", pegas, createInstance(BRAVE1, s.turn, 0))
    const blocker = put(s, "p2", MID_SPIRIT, 1) // BP5000 <= 10000
    assert(handleAction(s, "p1", { type: "attack", instanceId: pegas.instanceId }) === null, "アタック成功")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス(p1)")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック成功")
    assert(s.players.p2.life === 4, `BP10000以下のスピリットにブロックされて相手ライフが4になること（実際${s.players.p2.life}）`)
}
{
    const s = game("cp01-blocked-ult-ng")
    s.phase = "attack"
    const pegas = put(s, "p1", PEGAS, 2) // Lv2
    attachBrave(s, "p1", pegas, createInstance(BRAVE1, s.turn, 0))
    const blockerUlt = put(s, "p2", ULTIMATE, 1) // BP6000 のアルティメット
    assert(handleAction(s, "p1", { type: "attack", instanceId: pegas.instanceId }) === null, "アタック成功")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス(p1)")
    assert(handleAction(s, "p2", { type: "block", instanceId: blockerUlt.instanceId }) === null, "アルティメットでブロック")
    assert(s.players.p2.life === 5, `アルティメットにブロックされてもライフは減らないこと（実際${s.players.p2.life}）`)
}

console.log("=== 10. BS36-CP02 丁騎士ウェッジテイル：召喚時F2＋【合体時】Lv2・3 緑合体スピリットのライフ減少で追加1点／非合体では不発 ===")
{
    const s = game("cp02-summon-f2")
    s.players.p1.hand = [WEDGETAIL]
    s.players.p1.deck = [BRAVE1, SHINOU, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BS36-CP02 召喚成功")
    assert(s.players.p1.hand.includes(BRAVE1) && s.players.p1.hand.includes(SHINOU) && s.players.p1.hand.length === 2, "ブレイヴと神皇スピリット1枚ずつが手札に加わること")
    assert(s.players.p1.trashCards.length === 3, "残り3枚が破棄されること")
}
{
    const s = game("cp02-life-crush-ok")
    s.phase = "attack"
    const wedge = put(s, "p1", WEDGETAIL, 3) // Lv2
    attachBrave(s, "p1", wedge, createInstance(BRAVE1, s.turn, 0))
    assert(handleAction(s, "p1", { type: "attack", instanceId: wedge.instanceId }) === null, "アタック成功")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス(p1)")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    // アタック1点（BRAVE1はシンボル0）＋ CP02-e2 で追加1点 = 合計2点減 → ライフ3
    assert(s.players.p2.life === 3, `合体時Lv2の緑合体スピリットのアタックでライフが減り、追加1点でライフ3になること（実際${s.players.p2.life}）`)
}
{
    const s = game("cp02-not-combined-ng")
    s.phase = "attack"
    const wedge = put(s, "p1", WEDGETAIL, 3) // Lv2 だが非合体
    assert(handleAction(s, "p1", { type: "attack", instanceId: wedge.instanceId }) === null, "アタック成功")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス(p1)")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === 4, `非合体では追加1点が発揮せずライフ4のままであること（実際${s.players.p2.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1681）")
