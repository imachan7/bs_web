// smoke パート1495（BSC20_24 u27：F36 immunityGrant.condition の selfHasSoulCore＋soloPart ラベル、
// F37 選択待ちを挟んだ起動効果の解決完了後に ownKeywordActivated を出す経路、
// moveSoulCore の optional（候補1体でも断れる確認）。issue #1374）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    getCard,
    hasKeyword,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RABBY = "BSC23-001" // ［うさみみジャンプ］ラビィ・ダーリン（衣装・Lv1=1コア/Lv2=2コア）
const RABBY_SHIFUKU = "BSC16-003" // ラビィ・ダーリン（私服）
const RUN = "BSC23-002" // ［微笑み小町］ラン・ブレイセア（衣装）
const NOA = "BSC23-003" // ［神星姫］ノア・フルール（衣装）
const KASANE = "BSC23-006" // カサネ（私服）
const KASANE_COSTUME = "BSC23-007" // ［いたずら子猫］カサネ（衣装）
const SIEGFRIEDA = "BSC23-008" // ジークフリーダ（私服・Lv2=2コア）
const NEXUS = "BS01-098" // 燃えさかる戦場（ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RABBY).name.includes("ラビィ・ダーリン") && getCard(RABBY).team?.includes("シャイニーハーツ") === true, "RABBYはシャイニーハーツのラビィ・ダーリン")
    assert(getCard(KASANE_COSTUME).family.includes("衣装") && getCard(KASANE_COSTUME).name.includes("カサネ"), "KASANE_COSTUMEは衣装のカサネ")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(hasKeyword(RABBY, "soloPart"), "F36: ソロパートのラベルを持つと判定される")
    assert(!hasKeyword(KASANE, "soloPart"), "F36: ソロパートの無いカードは持たない")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p1.tegamoto = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoul(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== F36 動く: ソウルコアを置いた間、自分と私服の同名が相手の破壊効果で破壊されない ===")
{
    const s = game("f36-soul-on")
    const me = put(s, "p1", RABBY, 1)
    const shifuku = put(s, "p1", RABBY_SHIFUKU, 1)
    const opp = put(s, "p2", VANILLA, 1)
    putSoul(s, "p1", me)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ラビィ・ダーリン" } })
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === me.instanceId), "このスピリットは破壊されない")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === shifuku.instanceId), "私服の同名も破壊されない")
}

console.log("=== F36 動かない: ソウルコアが無ければ破壊される ===")
{
    const s = game("f36-soul-off")
    const me = put(s, "p1", RABBY, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ラビィ・ダーリン" } })
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === me.instanceId), "ソウルコアが無い間は破壊される")
}

console.log("=== F37 対話: 召喚カードの選択待ちを挟んだオンステージでも、完了後に相手1体を手札に戻す（BSC23-001-3） ===")
{
    const s = game("f37-interactive-return", true)
    const rabby = put(s, "p1", RABBY, 2) // Lv2
    putSoul(s, "p1", rabby)
    const kasane = put(s, "p1", KASANE, 1)
    const victim = put(s, "p2", VANILLA, 1)
    const bystander = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KASANE_COSTUME, KASANE_COSTUME] // 候補2枚でカード選択を挟む
    assert(act(s, "p1", { type: "activateAbility", instanceId: kasane.instanceId, effectId: "BSC23-006-e1" }) === null, "オンステージを使う")
    assert(s.pendingChoice !== undefined, "召喚カードの選択待ちに入る")
    // 選択待ちを1つずつ答える：カード選択→置くコア→戻す対象
    for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (answerCoreLevel(s, "p1")) continue
        if (pc.kind === "card") {
            assert(act(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "召喚する衣装を選ぶ")
        } else if (pc.candidates.includes(victim.instanceId)) {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: victim.instanceId }) === null, "手札に戻す相手を選ぶ")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(!s.pendingChoice, "選択待ちが残らない")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === KASANE_COSTUME), "衣装が召喚された")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === victim.instanceId), "選んだ相手スピリットが手札に戻った")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === bystander.instanceId), "選ばなかった相手は残る")
    assert(s.players.p2.hand.includes(VANILLA), "戻ったカードは相手の手札にある")
}

console.log("=== F37 動かない: ソウルコアが無い間はオンステージしても戻さない ===")
{
    const s = game("f37-no-soul")
    put(s, "p1", RABBY, 2)
    s.players.p1.soulCore = { zone: "reserve" }
    const kasane = put(s, "p1", KASANE, 1)
    const victim = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KASANE_COSTUME]
    assert(act(s, "p1", { type: "activateAbility", instanceId: kasane.instanceId, effectId: "BSC23-006-e1" }) === null, "オンステージを使う")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === KASANE_COSTUME), "衣装が召喚された")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === victim.instanceId), "相手は手札に戻らない")
}

console.log("=== F37 対話: 別のスピリットのオンステージ完了後に相手のネクサスを破壊する（BSC23-008-3） ===")
{
    const s = game("f37-interactive-nexus", true)
    put(s, "p1", SIEGFRIEDA, 2) // Lv2
    const kasane = put(s, "p1", KASANE, 1)
    const nexus = createInstance(NEXUS, s.turn, 1)
    s.players.p2.field.nexuses.push(nexus)
    s.players.p1.hand = [KASANE_COSTUME, KASANE_COSTUME]
    assert(act(s, "p1", { type: "activateAbility", instanceId: kasane.instanceId, effectId: "BSC23-006-e1" }) === null, "オンステージを使う")
    for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (answerCoreLevel(s, "p1")) continue
        if (pc.kind === "card") {
            assert(act(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "召喚する衣装を選ぶ")
        } else if (pc.candidates.includes(nexus.instanceId)) {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: nexus.instanceId }) === null, "破壊するネクサスを選ぶ")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(!s.pendingChoice, "選択待ちが残らない")
    assert(!s.players.p2.field.nexuses.some((i) => i.instanceId === nexus.instanceId), "相手のネクサスが破壊された")
}

console.log("=== moveSoulCore optional 対話: 候補があっても移動を断れる（BSC23-007-2） ===")
{
    const s = game("msc-optional-decline", true)
    const cat = put(s, "p1", KASANE_COSTUME, 1)
    const ally = put(s, "p1", KASANE, 1)
    ally.isRested = true
    putSoul(s, "p1", ally)
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: cat.instanceId }) === null, "アタックする")
    // 発動確認（任意）→ 回復対象 → ソウルコアの置き先（断る）
    // 置き先の確認が出ること自体を assert する（cond が別の記録を読んでいると
    // 「条件を満たさなかった」で後半が無言で消え、出なくても通ってしまう）
    let soulPromptShown = false
    for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && (pc.options ?? []).includes("発動する")) {
            assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
        } else if (pc.candidates.includes(ally.instanceId) && pc.prompt.includes("回復")) {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId }) === null, "回復させる")
        } else if (pc.prompt.includes("[ソウルコア]を置く対象")) {
            soulPromptShown = true
            assert(pc.optional === true, "ソウルコアの移動は断れる")
            assert(act(s, "p1", { type: "resolveChoice" }) === null, "移動を断る")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(soulPromptShown, "回復したのでソウルコアの置き先を聞かれる（そうしたとき）")
    assert(!ally.isRested, "シャイニーハーツが回復した")
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === ally.instanceId, "断ったのでソウルコアは移らない")
}

console.log("=== BSC23-007-2: 回復状態の味方を選んだら「そうしたとき」にならずソウルコア移動は出ない ===")
{
    const s = game("msc-not-refreshed", true)
    const cat = put(s, "p1", KASANE_COSTUME, 1)
    const ally = put(s, "p1", KASANE, 1)
    putSoul(s, "p1", ally)
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: cat.instanceId }) === null, "アタックする")
    let soulPromptShown = false
    for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && (pc.options ?? []).includes("発動する")) {
            assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
        } else if (pc.candidates.includes(ally.instanceId) && pc.prompt.includes("回復")) {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId }) === null, "回復状態の味方を選ぶ")
        } else if (pc.prompt.includes("[ソウルコア]を置く対象")) {
            soulPromptShown = true
            assert(act(s, "p1", { type: "resolveChoice" }) === null, "移動を断る")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(!soulPromptShown, "実際に回復していないのでソウルコア移動は聞かれない")
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === ally.instanceId, "ソウルコアは移らない")
}

console.log("=== F36 同型: ラン・ブレイセア／ノア・フルールもソウルコアを置いた間は破壊されない ===")
for (const [cardId, name] of [[RUN, "ラン・ブレイセア"], [NOA, "ノア・フルール"]] as const) {
    const s = game(`f36-${cardId}`)
    const me = put(s, "p1", cardId, 1)
    const opp = put(s, "p2", VANILLA, 1)
    putSoul(s, "p1", me)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: name } })
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === me.instanceId), `${name}は破壊されない`)
}

console.log("すべてのチェックに合格しました 🎉（part1495）")
