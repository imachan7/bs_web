// smoke パート1855（煌臨編 段1 u01：煌臨元カードを動かす器 N1 と8枚。docs/design/KOURIN.md・BS40_UNITS.md N1）
// 破棄・手札・召喚それぞれ動く／動かない場面、2枚以上で選択、最後の1枚で【煌臨中】終了、
// 場を離れる際の未使用煌臨元カードの行き先は従来どおり、を確認する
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

const JAZZ = "BS40-019" // 魔界騎士ジャズワース
const ANIMA = "BS40-028" // 風兎の神皇アニマ・ビット
const CP04 = "BS40-CP04" // 煌龍皇エグゼシードラゴン
const SD006 = "SD38-006" // 風煌鳥ペレグリーフ
const SD010 = "SD38-010" // シムルグ煌帝
const XX02 = "BS39-XX02" // 光導神ゾディアック・ピオーズ（【煌臨中】相手の効果を受けない）
const MAKAI = "BS09-X36" // 魔界七将ベルドゴール（名前に「魔界七将」を含む）
const RED = "BS01-002" // ロクケラトプス（赤・コスト1）
const RED2 = "BS01-001" // ゴラドン（赤・コスト2）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(JAZZ).name === "魔界騎士ジャズワース" && getCard(JAZZ).type === "spirit", "JAZZ")
    assert(getCard(ANIMA).name === "風兎の神皇アニマ・ビット", "ANIMA")
    assert(getCard(CP04).name === "煌龍皇エグゼシードラゴン", "CP04")
    assert(getCard(SD006).name === "風煌鳥ペレグリーフ", "SD006")
    assert(getCard(SD010).name === "シムルグ煌帝", "SD010")
    assert(getCard(MAKAI).name.includes("魔界七将"), "MAKAI は名前に魔界七将を含む")
    assert(getCard(RED).name === "ロクケラトプス" && getCard(RED).cost === 1, "RED")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.deck = Array.from({ length: 40 }, () => RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3, origins: string[] = []): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins.length > 0) inst.kourinOrigins = [...origins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const move = (dest: string, extra: Record<string, unknown> = {}) => ({
    type: "moveKourinOrigin",
    source: { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "exact", count: 1 }, position: "choose", ...extra },
    dest: { to: dest },
}) as never

console.log("=== 1. 破棄（pay コスト）：BS40-019 名前で選ぶ煌臨元を破棄してコア2個をボイドへ ===")
{
    const s = game("n1-1")
    const jazz = put(s, "p1", JAZZ, 2, [RED, MAKAI]) // Lv2
    const opp = put(s, "p2", RED2, 4)
    const oppReserve = s.players.p2.reserve
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "attack", instanceId: jazz.instanceId }) === null, "アタック宣言が通る")
    assert(s.players.p1.trashCards.includes(MAKAI), "「魔界七将」を含む煌臨元が破棄された")
    assert(jazz.kourinOrigins?.join(",") === RED, "名前の合わない煌臨元は残る")
    assert(opp.cores === 1, `相手のコアは前段1＋後段2で4→1: ${opp.cores}`)
    assert(s.players.p2.reserve === oppReserve + 1, "前段の1個は相手のリザーブへ")
}
{
    // 動かない：煌臨元が「魔界七将」を含まなければ後段は払えず、前段だけ解決する
    const s = game("n1-1b")
    const jazz = put(s, "p1", JAZZ, 2, [RED])
    const opp = put(s, "p2", RED2, 4)
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "attack", instanceId: jazz.instanceId }) === null, "アタック宣言が通る")
    assert(jazz.kourinOrigins?.join(",") === RED, "煌臨元は破棄されない")
    assert(opp.cores === 3, `前段の1個だけ減る: ${opp.cores}`)
}

console.log("=== 2. 破棄（起動）：BS40-028 煌臨元2枚から選んで破棄→疲労した相手をデッキの下へ ===")
{
    const s = game("n1-2", true)
    const anima = put(s, "p1", ANIMA, 3, [RED, RED2]) // Lv2
    const opp = put(s, "p2", RED2, 2)
    opp.isRested = true
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "attack", instanceId: anima.instanceId }) === null, "アタック宣言が通る")
    // フラッシュ優先権は防御側。パスして攻撃側へ
    if (s.priorityPlayer === "p2") assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: anima.instanceId, effectId: "BS40-028-e4" })
    assert(err === null, `起動できる: ${err}`)
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 2, "煌臨元2枚なら破棄するカードを選ばせる")
    assert(
        (s.pendingChoice?.options ?? []).some((o) => o.includes(getCard(RED).name)) &&
            (s.pendingChoice?.options ?? []).some((o) => o.includes(getCard(RED2).name)),
        "選択肢にカード名が出る（公開情報 Q1068）",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "2枚目を選んで破棄")
    assert(s.players.p1.trashCards.includes(RED2) && anima.kourinOrigins?.join(",") === RED, "選んだ煌臨元だけが破棄される")
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "戻す対象を選ぶ")
    }
    assert(s.players.p2.field.spirits.length === 0, "疲労状態の相手がデッキの下へ戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === RED2, "デッキの一番下に入る")
}
{
    // 動かない：煌臨元が無ければ起動できない
    const s = game("n1-2b", true)
    const anima = put(s, "p1", ANIMA, 3) // 煌臨元なし
    const opp = put(s, "p2", RED2, 2)
    opp.isRested = true
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "attack", instanceId: anima.instanceId }) === null, "アタック宣言が通る")
    if (s.priorityPlayer === "p2") assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: anima.instanceId, effectId: "BS40-028-e4" }) !== null, "煌臨元が無ければ起動できない")
}

console.log("=== 3. 破棄（reviveOnDestroy.cost）：BS40-CP04 煌臨元2枚から選んで破棄して残る ===")
{
    const s = game("n1-3", true)
    const cp = put(s, "p1", CP04, 3, [RED, RED2]) // Lv2
    cp.isRested = true
    resolveAction(s, "p2", null, { type: "destroy", count: 1 })
    // 復活の確認 → コストの選択、の順で聞かれる（順序は実装の列に従い、聞かれたものに答える）
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && (pc.options?.length ?? 0) >= 2 && pc.options!.some((o) => o.includes(getCard(RED2).name))) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options!.find((o) => o.includes(getCard(RED2).name))! }) === null, "破棄する煌臨元を選ぶ")
        } else if (pc.kind === "option") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "復活の確認に答える")
        } else if ((pc.kind as string) === "confirm") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "確認に答える")
        } else break
    }
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp.instanceId), "破壊されずフィールドに残る")
    assert(Boolean(cp.isRested) === false, "回復状態で残る")
    assert(s.players.p1.trashCards.includes(RED2) && cp.kourinOrigins?.join(",") === RED, "選んだ煌臨元だけが破棄される")
}
{
    // 動かない：煌臨元が無ければ残れない（本体はトラッシュへ）
    const s = game("n1-3b")
    put(s, "p1", CP04, 3)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.trashCards.includes(CP04), "煌臨元が無ければ破壊される")
}

console.log("=== 4. 手札（reviveOnDestroy.cost）：SD38-006 相手による破壊で煌臨元を手札に戻して残る ===")
{
    const s = game("n1-4")
    const sd = put(s, "p1", SD006, 3, [RED]) // Lv2
    sd.isRested = true
    resolveAction(s, "p2", null, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sd.instanceId), "フィールドに残る")
    assert(sd.isRested === true, "同じ状態（疲労）のまま残る")
    assert(s.players.p1.hand.includes(RED), "煌臨元カードが手札に戻る")
    assert((sd.kourinOrigins?.length ?? 0) === 0, "煌臨元は無くなる")
}
{
    // 動かない：自分の効果で破壊されたときは残らない。未使用の煌臨元も一緒にトラッシュへ（従来どおり）
    const s = game("n1-4b")
    put(s, "p1", SD006, 3, [RED])
    resolveAction(s, "p1", null, { type: "destroy", count: 1, side: "own" })
    assert(s.players.p1.field.spirits.length === 0, "自分の効果の破壊では残らない")
    assert(s.players.p1.trashCards.includes(SD006) && s.players.p1.trashCards.includes(RED), "本体も未使用の煌臨元もトラッシュへ")
}

console.log("=== 5. 手札・召喚（器そのもの）：dest hand / summonFree の動く・動かない ===")
{
    const s = game("n1-5")
    const host = put(s, "p1", CP04, 3, [RED])
    resolveAction(s, "p1", host, move("hand"))
    assert(s.players.p1.hand.includes(RED) && (host.kourinOrigins?.length ?? 0) === 0, "煌臨元が手札に戻る")
}
{
    const s = game("n1-5b")
    const host = put(s, "p1", CP04, 3, [RED])
    const reserveBefore = s.players.p1.reserve
    resolveAction(s, "p1", host, move("summonFree"))
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === RED)
    assert(summoned !== undefined, "煌臨元カードがコストを支払わずに召喚される")
    assert((host.kourinOrigins?.length ?? 0) === 0, "下から抜けてから場へ出る（二重に数えない）")
    assert((summoned?.cores ?? 0) >= 1 && s.players.p1.reserve < reserveBefore, "維持コアはリザーブから置く")
}
{
    // 動かない：マジックの煌臨元は召喚できない
    const s = game("n1-5c")
    const magic = "BS01-115" // マジック
    assert(getCard(magic).type === "magic", "magic はマジック")
    const host = put(s, "p1", CP04, 3, [magic])
    resolveAction(s, "p1", host, move("summonFree"))
    assert(host.kourinOrigins?.join(",") === magic, "マジックの煌臨元は下に残る")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === magic), "場には出ない")
}

{
    // 召喚条件を満たさないカードは選択肢に出さない（残りが1枚なら聞かずにそれを召喚する）
    const s = game("n1-5d", true)
    const uFenrir = "BS24-069" // 【召喚条件：自分の白スピリット1体以上】
    assert(getCard(uFenrir).name === "アルティメット・フェンリル", "BS24-069 はアルティメット・フェンリル")
    const host = put(s, "p1", CP04, 3, [uFenrir, RED])
    resolveAction(s, "p1", host, move("summonFree"))
    assert(!(s.pendingChoice?.options ?? []).some((o) => o.includes("フェンリル")), "召喚できないカードは選ばせない")
    assert(host.kourinOrigins?.includes(uFenrir) === true, "召喚できないカードは下に残る")
}

console.log("=== 6. 最後の1枚で【煌臨中】終了／位置・枚数の形 ===")
{
    const s = game("n1-6")
    const xx = put(s, "p1", XX02, 3, [RED]) // Lv2【煌臨中】相手の効果を受けない
    const opp = put(s, "p2", RED2, 2)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === xx.instanceId), "煌臨中は相手の効果で破壊されない")
    resolveAction(s, "p1", xx, move("trash"))
    assert((xx.kourinOrigins?.length ?? 0) === 0, "最後の煌臨元が破棄された")
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === xx.instanceId), "煌臨元0枚で【煌臨中】の耐性が消える（Q1041）")
}
{
    // 一番下（position: bottom）と、すべて（count: all）
    const s = game("n1-6b")
    const host = put(s, "p1", CP04, 3, [RED, RED2, MAKAI])
    resolveAction(s, "p1", host, move("trash", { position: "bottom" }))
    assert(s.players.p1.trashCards.includes(MAKAI) && host.kourinOrigins?.join(",") === `${RED},${RED2}`, "一番下の煌臨元が破棄される")
    resolveAction(s, "p1", host, move("trash", { count: { kind: "all" } }))
    assert((host.kourinOrigins?.length ?? 0) === 0 && s.players.p1.trashCards.includes(RED) && s.players.p1.trashCards.includes(RED2), "すべての煌臨元が破棄される")
}

console.log("=== 7. SD38-010 Lv3 フラッシュ：煌臨元を破棄して疲労した相手すべてをデッキの下へ ===")
{
    const s = game("n1-7")
    const sd = put(s, "p1", SD010, 4, [RED]) // Lv3
    const opp = put(s, "p2", RED2, 2)
    opp.isRested = true
    const opp2 = put(s, "p2", RED, 1) // 回復状態は戻らない
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sd.instanceId }) === null, "アタック宣言が通る")
    if (s.priorityPlayer === "p2") assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: sd.instanceId, effectId: "SD38-010-e3" })
    assert(err === null, `起動できる: ${err}`)
    assert(s.players.p1.trashCards.includes(RED), "煌臨元が破棄された")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "疲労状態の相手はデッキの下へ")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "回復状態の相手は残る")
}

console.log("=== 8. 8枚それぞれの《煌臨》の条件：合うスピリットには重なり、合わないスピリットには重ならない ===")
{
    const C3_PURPLE = "BS01-030" // グリプ・ハンズ（紫・コスト3）
    const C4_RED = "BS01-012" // トライソードン（赤・コスト4）
    const C5_RED = "BS01-016" // スケルトン・ジョウ（赤・コスト5・翼竜）
    const C3_CLAW = "BS01-059" // シダフクロウ（緑・コスト3・爪鳥）
    const C5_CLAW = "BS01-069" // 征空の翼アクィリーズ（緑・コスト5・爪鳥）
    assert(getCard(C3_PURPLE).cost === 3 && getCard(C4_RED).cost === 4 && getCard(C5_RED).cost === 5 && getCard(C3_CLAW).family.includes("爪鳥") && getCard(C5_CLAW).family.includes("爪鳥"), "前提：重ね先のコストと系統")
    const rows: [string, string, string][] = [
        // [煌臨するカード, 合うスピリット, 合わないスピリット]
        [JAZZ, C3_PURPLE, C4_RED],
        [ANIMA, C3_CLAW, C5_RED],
        [CP04, C5_RED, C4_RED],
        ["BS40-CP05", C5_RED, C4_RED],
        ["BS40-CP06", C5_RED, C4_RED],
        ["BS40-CP09", C5_RED, C4_RED],
        [SD006, C3_CLAW, C5_RED],
        [SD010, C5_CLAW, C3_CLAW],
    ]
    for (const [cardId, ok, ng] of rows) {
        for (const [hostId, expected] of [[ok, true], [ng, false]] as const) {
            const s = game(`n1-8-${cardId}-${hostId}`)
            const host = put(s, "p1", hostId, 3)
            const attacker = put(s, "p2", RED, 1)
            s.players.p1.hand = [cardId]
            s.turnPlayer = "p2"
            assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2 がアタックする")
            const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
            assert((err === null) === expected, `${cardId} を ${hostId} に重ねる：${expected ? "できる" : "できない"}（${String(err)}）`)
            assert(host.cardId === (expected ? cardId : hostId), `${cardId}：場のカードは${expected ? "重ねたカード" : "元のまま"}`)
        }
    }
}

console.log("=== 9. CP05・CP06・CP09 も煌臨元1枚を破棄して残る ===")
for (const cardId of ["BS40-CP05", "BS40-CP06", "BS40-CP09"]) {
    const s = game(`n1-9-${cardId}`)
    const sp = put(s, "p1", cardId, 4, [RED])
    sp.isRested = true
    resolveAction(s, "p2", null, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId) && !sp.isRested, `${cardId} は回復状態で残る`)
    assert(s.players.p1.trashCards.includes(RED) && sp.kourinOrigins === undefined, `${cardId} の煌臨元は破棄される`)
}

console.log("✅ part1855 全項目通過")
