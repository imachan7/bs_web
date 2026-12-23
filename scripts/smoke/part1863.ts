// smoke パート1863（煌臨編 段1 u02：N3「《煌臨》したとき／重ねるとき」とターン記録、
// F1「《煌臨》を持つ」絞り込み、8枚。docs/design/KOURIN.md §1・BS40_UNITS.md N3/F1）
// 「重ねるとき」は[ソウルコア]を置く前・『煌臨時』より先、「したとき」は重ねたあとで
// 『煌臨時』と同じ列、相手の《煌臨》では働かない、記録は次のターンに残らない、
// 維持コア不足で消滅しても「重ねるとき」と記録は起き「したとき」/『煌臨時』は起きない、を確認する
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    fireFieldEventTriggers,
    getCard,
    handleAction,
    hasKeyword,
    lockedFor,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const D017 = "BS40-017" // デストーカー（紫・コスト4）
const D018 = "BS40-018" // 銀鱗竜シルヴァハート（紫・コスト5）
const D030 = "BS40-030" // マンティスレイダー（緑・コスト5）
const D032 = "BS40-032" // 煌羽鳥フキナガシー（緑・コスト8・《煌臨》持ち）
const D061 = "BS40-061" // ツインヘッドエレファント（青・コスト5）
const D069 = "BS40-069" // 忘れられし英雄の肖像（紫ネクサス・コスト4）
const D077 = "BS40-077" // 青の聖遺物（青ネクサス・コスト4）
const X03 = "BS40-X03" // 煌天凰ジオ・シルフィード（緑・コスト8・《煌臨》持ち）
const CP04 = "BS40-CP04" // 煌龍皇エグゼシードラゴン（赤・《煌臨：コスト5以上》・煌臨時ドロー1）
const XX01 = "BS39-XX01" // 起源神皇龍ダイオリジン（6色＝白を含む・《煌臨：十冠＆コスト5以上》）
const JAZZ = "BS40-019" // 魔界騎士ジャズワース（紫・《煌臨：紫＆コスト3以上》・煌臨時ドロー2）
const ANIMA = "BS40-028" // 風兎の神皇アニマ・ビット（緑・《煌臨》持ち）
const FOX = "SD37-005" // 煌炎狐サンビフォックス（赤・十冠・コスト5）
const HOST5 = "BS10-028" // マタンゴル（緑・コスト5・バニラ）
const BLUE = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・バニラ）
const RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED2 = "BS01-001" // ゴラドン（赤・コスト0・バニラ）
const COST2 = "BS01-005" // アイバーン（赤・コスト2・バニラ）
const WHITE_MAGIC = "BS01-142" // ピュアエリクサー（白マジック）
const WHITE_MAGIC2 = "BS01-143" // ディバインチェイン（白マジック）
const MAKAI = "BS09-X36" // 魔界七将ベルドゴール（紫・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(D017).name === "デストーカー" && getCard(D018).name === "銀鱗竜シルヴァハート", "017/018")
    assert(getCard(D030).name === "マンティスレイダー" && getCard(D032).name === "煌羽鳥フキナガシー", "030/032")
    assert(getCard(D061).name === "ツインヘッドエレファント" && getCard(D061).colors[0] === "blue", "061")
    assert(getCard(D069).name === "忘れられし英雄の肖像" && getCard(D069).type === "nexus", "069")
    assert(getCard(D077).name === "青の聖遺物" && getCard(D077).type === "nexus", "077")
    assert(getCard(X03).name === "煌天凰ジオ・シルフィード" && getCard(X03).colors[0] === "green", "X03")
    assert(getCard(CP04).colors[0] === "red" && getCard(XX01).colors.includes("white"), "CP04/XX01")
    assert(getCard(FOX).family.includes("十冠") && getCard(FOX).cost === 5, "FOX")
    assert(getCard(HOST5).name === "マタンゴル" && getCard(HOST5).cost === 5 && getCard(HOST5).colors[0] === "green", "HOST5")
    assert(getCard(BLUE).colors[0] === "blue" && getCard(WHITE_MAGIC).type === "magic" && getCard(WHITE_MAGIC).colors[0] === "white", "BLUE/白マジック")
    assert(getCard(MAKAI).name.includes("魔界七将"), "MAKAI")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => RED)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F1: 《煌臨》を持つ判定（カード静的・場の個体） ===")
{
    const s = game("f1")
    assert(hasKeyword(D032, "kourin") && hasKeyword(X03, "kourin"), "kind:kourin エントリを持つカードは《煌臨》を持つ")
    assert(!hasKeyword(RED, "kourin") && !hasKeyword(D017, "kourin"), "持たないカードは持たない")
    const bird = put(s, "p1", D032, 3)
    const vanilla = put(s, "p1", RED, 1)
    assert(spiritHasKeyword(s, "p1", bird, "kourin"), "場の《煌臨》持ちスピリット")
    assert(!spiritHasKeyword(s, "p1", vanilla, "kourin"), "場のバニラは持たない")
}

console.log("=== 2. 018-2: 「重ねるとき」は[ソウルコア]を置く前に解決する（対話） ===")
{
    const s = game("n3-018", true)
    put(s, "p1", D018, 3) // Lv2
    const host = put(s, "p1", FOX, 3) // 十冠・コスト5
    const attacker = put(s, "p2", RED, 1)
    s.players.p1.hand = [XX01] // 白を含むカードを重ねる
    s.players.p1.trashCards = [WHITE_MAGIC, WHITE_MAGIC2]
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2がアタック")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "白のカードを《煌臨》で重ねる")
    // 「重ねるとき」の選択待ち：まだ重なっておらず、[ソウルコア]も置かれていない
    assert(s.pendingChoice !== null, "トラッシュの白マジックを選ばせる")
    assert(host.cardId === FOX, "選択の時点ではまだ重なっていない")
    assert(s.players.p1.soulCore?.zone === "reserve", "選択の時点では[ソウルコア]はまだ置かれていない")
    const choice = s.pendingChoice!
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: choice.cardIndices![0]! }) === null, "白マジックを選ぶ")
    assert(s.players.p1.hand.some((id) => id === WHITE_MAGIC || id === WHITE_MAGIC2), "白マジック1枚が手札に戻った")
    assert(host.cardId === XX01, "その後で重なった")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]はトラッシュへ")
    assert((s.kourinsThisTurn?.p1?.length ?? 0) === 1, "ターンの記録が積まれた")
}
{
    // 動かない：白でないカードを重ねたとき
    const s = game("n3-018b")
    const silva = put(s, "p1", D018, 3)
    const attacker = put(s, "p2", RED, 1)
    s.players.p1.hand = [JAZZ] // 紫・《煌臨：紫＆コスト3以上》→ 018自身（紫・コスト5）に重ねる
    s.players.p1.trashCards = [WHITE_MAGIC]
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2がアタック")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: silva.instanceId }) === null, "紫のカードを重ねる")
    assert(s.players.p1.trashCards.includes(WHITE_MAGIC), "白でないので白マジックは戻らない")
}
{
    // 動かない：相手が《煌臨》したとき（自分の 018-2 は働かない）
    const s = game("n3-018c")
    put(s, "p1", D018, 3)
    const host = put(s, "p2", FOX, 3)
    const attacker = put(s, "p2", RED, 1)
    s.players.p2.hand = [XX01]
    s.players.p1.trashCards = [WHITE_MAGIC]
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2がアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1がパス")
    assert(handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "p2が白のカードを重ねる")
    assert(s.players.p1.trashCards.includes(WHITE_MAGIC), "相手の《煌臨》では戻らない")
    assert((s.kourinsThisTurn?.p1?.length ?? 0) === 0 && (s.kourinsThisTurn?.p2?.length ?? 0) === 1, "記録は《煌臨》した側だけ")
}

console.log("=== 3. 030-2: 赤を重ねるとき2枚ドロー／緑では引かない ===")
{
    const s = game("n3-030")
    const mantis = put(s, "p1", D030, 3) // Lv2
    const host = put(s, "p1", HOST5, 3)
    s.players.p1.hand = [CP04]
    assert(handleAction(s, "p1", { type: "attack", instanceId: mantis.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "赤のカードを重ねる")
    // 手札1枚→「重ねるとき」2枚ドロー→重ねたカードが手札を離れる→『煌臨時』1枚ドロー＝3枚
    assert(s.players.p1.hand.length === 3, `2+1枚ドローして手札3枚: ${s.players.p1.hand.length}`)
    assert(host.cardId === CP04, "重なった")
}
{
    const s = game("n3-030b")
    const mantis = put(s, "p1", D030, 3)
    const host = put(s, "p1", HOST5, 3)
    s.players.p1.hand = [D032] // 緑
    assert(handleAction(s, "p1", { type: "attack", instanceId: mantis.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "緑のカードを重ねる")
    assert(s.players.p1.hand.length === 0, "赤でないのでドローしない")
}

console.log("=== 4. 維持コア不足で消滅：『重ねるとき』と記録は起き、『煌臨時』は起きない ===")
{
    const s = game("n3-vanish")
    const mantis = put(s, "p1", D030, 3)
    const host = put(s, "p1", HOST5, 1) // コア1個＝[ソウルコア]だけ
    s.players.p1.soulCore = { zone: "instance", instanceId: host.instanceId }
    host.soulCoreOn = true
    s.players.p1.hand = [CP04]
    assert(handleAction(s, "p1", { type: "attack", instanceId: mantis.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "赤のカードを重ねる")
    // 「重ねるとき」の2枚ドローだけ（『煌臨時』の1枚は無い）：手札1+2-1＝2枚
    assert(s.players.p1.hand.length === 2, `消滅しても「重ねるとき」は解決済み: ${s.players.p1.hand.length}`)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === host.instanceId), "重ねたスピリットは消滅した")
    assert((s.kourinsThisTurn?.p1?.length ?? 0) === 1, "消滅してもターンの記録は残る")
}

console.log("=== 5. 「したとき」と『煌臨時』は同じ列でターンプレイヤーが順番を決める ===")
{
    // u02 のカードに「したとき」持ちは無い（BS40-070 等が後続単位）ので、列の項目を直接並べて確かめる
    const s = game("n3-stacked", true)
    const hostA = put(s, "p1", CP04, 3) // 『煌臨時』ドロー1
    const hostB = put(s, "p1", JAZZ, 2) // 『煌臨時』ドロー2
    s.players.p1.hand = []
    const item = (inst: ReturnType<typeof createInstance>) => ({
        key: `kourin:${inst.instanceId}`,
        label: `${s.players.p1.name}の${getCard(inst.cardId).name}`,
        action: { type: "resolveKourinTriggers" as const, instanceId: inst.instanceId },
        selfInstanceId: inst.instanceId,
        actorPid: "p1" as PlayerId,
        first: true as const,
    })
    fireFieldEventTriggers(s, "p1", "ownKourinStacked", { pid: "p1", inst: hostA }, undefined, hostA.instanceId, undefined, { kourinCardId: CP04 }, undefined, [item(hostA), item(hostB)])
    assert(s.pendingChoice !== null, "同じ列の2件は順番を選ばせる")
    const options = s.pendingChoice!.options ?? []
    const jazzOption = options.find((o) => o.includes(getCard(JAZZ).name))
    assert(jazzOption !== undefined, "選択肢に両方のカード名が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: jazzOption! }) === null, "ジャズワースを先に解決する順番を選ぶ")
    assert(s.players.p1.hand.length === 3, `選んだ順に両方解決してドロー3: ${s.players.p1.hand.length}`)
}

console.log("=== 6. 017: 召喚時コア除去／アタック時《煌臨》持ち回収 ===")
{
    const s = game("c017")
    s.phase = "main"
    const opp = put(s, "p2", RED2, 3)
    const oppReserve = s.players.p2.reserve
    s.players.p1.hand = [D017]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "017を召喚")
    assert(opp.cores === 2 && s.players.p2.reserve === oppReserve + 1, "相手のスピリットのコア1個が相手のリザーブへ")
}
{
    const s = game("c017b")
    const stalker = put(s, "p1", D017, 2) // Lv2
    s.players.p1.trashCards = [RED, D032]
    assert(handleAction(s, "p1", { type: "attack", instanceId: stalker.instanceId }) === null, "アタック")
    assert(s.players.p1.hand.includes(D032), "《煌臨》を持つスピリットカードが手札に戻った")
    assert(s.players.p1.trashCards.includes(RED), "《煌臨》を持たないカードは戻らない")
}

console.log("=== 7. 018-1: 相手による破壊時コア3個／030-1: 召喚時／061-1: コスト2/3/4破壊 ===")
{
    const s = game("c018")
    const silva = put(s, "p1", D018, 3)
    const opp = put(s, "p2", HOST5, 5)
    const oppReserve = s.players.p2.reserve
    const source = put(s, "p2", RED, 1)
    resolveAction(s, "p2", source, { type: "destroy", count: 1, filter: { cost: { min: 5 } } } as never)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === silva.instanceId), "018は破壊された")
    assert(opp.cores + source.cores === 3 && s.players.p2.reserve === oppReserve + 3, `相手のコア合計3個が相手のリザーブへ: ${opp.cores}+${source.cores}`)
}
{
    const s = game("c030")
    s.phase = "main"
    const opp = put(s, "p2", RED2, 2)
    const reserve = s.players.p1.reserve
    s.players.p1.hand = [D030]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "030を召喚")
    assert(s.players.p1.reserve === reserve - 5, `ボイドからコア1個がリザーブへ（コスト5＋維持1−ボイド1）: ${s.players.p1.reserve}`)
    assert(opp.isRested === true, "相手のスピリット1体が疲労した")
}
{
    const s = game("c061")
    s.phase = "main"
    const c2 = put(s, "p2", COST2, 2) // コスト2
    const c5 = put(s, "p2", HOST5, 3) // コスト5
    s.players.p1.hand = [D061]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "061を召喚")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === c2.instanceId), "コスト2の相手スピリットは破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === c5.instanceId), "コスト5は破壊されない")
}

console.log("=== 8. 032: 召喚/煌臨時／061-2: 緑を重ねるとき青2体へコア ===")
{
    const s = game("c032")
    s.phase = "main"
    const ally = put(s, "p1", RED, 1)
    const before = ally.cores
    s.players.p1.hand = [D032]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "032を召喚")
    const total = s.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(total >= before + 1 + 1, `召喚時ボイドからコア1個が自分のスピリットへ: ${total}`)
}
{
    const s = game("c061b")
    const elephant = put(s, "p1", D061, 2) // Lv2・青
    const blue = put(s, "p1", BLUE, 1)
    const host = put(s, "p1", HOST5, 3)
    s.players.p1.hand = [D032] // 緑・《煌臨：コスト5以上》
    assert(handleAction(s, "p1", { type: "attack", instanceId: elephant.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "緑のカードを重ねる")
    assert(elephant.cores >= 3 && blue.cores >= 2, `青のスピリット2体にコア1個ずつ: ${elephant.cores}/${blue.cores}`)
    assert(host.cardId === D032, "重なった（032の『煌臨時』も解決）")
}

console.log("=== 9. 032-3: 《煌臨》持ちは相手の効果でコアを取り除かれない ===")
{
    const s = game("c032b")
    put(s, "p1", D032, 3) // Lv2
    const kourinSpirit = put(s, "p1", ANIMA, 3)
    const vanilla = put(s, "p1", RED, 3)
    const source = put(s, "p2", RED2, 1)
    resolveAction(s, "p2", source, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1, filter: { nameContains: "アニマ" } } as never)
    assert(kourinSpirit.cores === 3, "《煌臨》持ちのコアは相手の効果で取り除かれない")
    resolveAction(s, "p2", source, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1, filter: { nameContains: "ロクケラトプス" } } as never)
    assert(vanilla.cores === 2, "《煌臨》を持たないスピリットのコアは取り除かれる")
}

console.log("=== 10. 069: ターン記録でエンドステップ／魔界七将召喚時（ターン1回） ===")
{
    const s = game("c069")
    put(s, "p1", D069, 0) // Lv1
    const mantis = put(s, "p1", D030, 3)
    const host = put(s, "p1", HOST5, 3)
    s.players.p1.hand = [CP04]
    assert(handleAction(s, "p1", { type: "attack", instanceId: mantis.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "《煌臨》する（[ソウルコア]はトラッシュへ）")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]はトラッシュにある")
    const handBefore = s.players.p1.hand.length
    endTurn(s)
    assert(s.players.p1.soulCore?.zone === "reserve", "エンドステップに[ソウルコア]がリザーブへ戻った")
    assert(s.players.p1.hand.length === handBefore + 1, "そうしたとき1枚ドロー")
    assert(s.kourinsThisTurn === undefined, "ターンの記録は次のターンに残らない")
}
{
    // 動かない：《煌臨》していないターン
    const s = game("c069b")
    put(s, "p1", D069, 0)
    s.players.p1.soulCore = { zone: "trash" }
    const handBefore = s.players.p1.hand.length
    endTurn(s)
    assert(s.players.p1.soulCore?.zone === "trash", "《煌臨》していないので戻らない")
    assert(s.players.p1.hand.length === handBefore, "ドローもしない")
}
{
    const s = game("c069c")
    s.phase = "main"
    put(s, "p1", D069, 2) // Lv2
    const opp = put(s, "p2", HOST5, 5)
    const oppReserve = s.players.p2.reserve
    s.players.p1.hand = [MAKAI, MAKAI]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "魔界七将を召喚")
    assert(opp.cores === 4 && s.players.p2.reserve === oppReserve, `相手のコア1個がボイドへ: ${opp.cores}`)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "2体目を召喚")
    assert(opp.cores === 4, "この効果はターンに1回だけ")
}

console.log("=== 11. 077: 召喚時効果は発揮されない／エンドステップでデッキ破棄 ===")
{
    const s = game("c077")
    s.phase = "main"
    put(s, "p1", D077, 0) // Lv1
    const opp = put(s, "p2", RED2, 3)
    s.players.p1.hand = [D017]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "017を召喚")
    assert(opp.cores === 3, "『召喚時』効果は発揮されない")
}
{
    const s = game("c077b")
    put(s, "p1", D077, 1) // Lv2
    const mantis = put(s, "p1", D030, 3)
    const host = put(s, "p1", HOST5, 3)
    s.players.p1.hand = [CP04]
    assert(handleAction(s, "p1", { type: "attack", instanceId: mantis.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "《煌臨》する")
    const oppTrash = s.players.p2.trashCards.length
    endTurn(s)
    assert(s.players.p1.soulCore?.zone === "reserve", "[ソウルコア]がリザーブへ戻った")
    assert(s.players.p2.trashCards.length === oppTrash + 3, `相手のデッキ上3枚を破棄: ${s.players.p2.trashCards.length}`)
}

console.log("=== 12. X03: 煌臨時に《煌臨》持ちを召喚して残りを破棄／アタック中バースト不可 ===")
{
    const s = game("cx03")
    const attacker = put(s, "p1", RED, 1)
    const host = put(s, "p1", HOST5, 3) // 緑・コスト5
    s.players.p1.hand = [X03, D032, ANIMA, RED2]
    s.players.p2.hand = [RED, RED]
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "X03を重ねる")
    const fieldIds = s.players.p1.field.spirits.map((x) => x.cardId)
    assert(fieldIds.includes(X03) && fieldIds.includes(D032) && fieldIds.includes(ANIMA), `手札の《煌臨》持ち2枚を無償召喚: ${fieldIds.join(",")}`)
    assert(s.players.p1.trashCards.includes(RED2), "残りの手札は破棄された")
    assert(s.players.p1.hand.length === 2, `相手の手札2枚ぶんドロー: ${s.players.p1.hand.length}`)
}
{
    const s = game("cx03b")
    const phoenix = put(s, "p1", X03, 3) // Lv2・《煌臨》持ち
    assert(handleAction(s, "p1", { type: "attack", instanceId: phoenix.instanceId }) === null, "X03がアタック")
    assert(lockedFor(s, "p2", "burst"), "《煌臨》持ちのアタック中、相手はバーストを発動できない")
}
{
    const s = game("cx03c")
    put(s, "p1", X03, 3)
    const vanilla = put(s, "p1", RED, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: vanilla.instanceId }) === null, "《煌臨》を持たないスピリットがアタック")
    assert(!lockedFor(s, "p2", "burst"), "その間はバーストを発動できる")
}

console.log("すべてのチェックに合格しました 🎉（part1863）")
