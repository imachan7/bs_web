// smoke パート2162（#2354 SD50・52・53・54 既存部品のみ21枚）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    fireFieldEventTriggers,
    fireStepTriggers,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-104" // ネクサス（紫）

// SD53のCBスピリット／ガンダムマイスター・ブレイヴは後続単位のため、テスト用カードで発火させる
CARD_DB.set("TEST-CB-SPIRIT", { ...getCard(VANILLA), cardId: "TEST-CB-SPIRIT", name: "テスト用CBスピリット", colors: ["blue"], family: ["MS", "CB"], effects: [] })
CARD_DB.set("TEST-CB-RED", { ...getCard(VANILLA), cardId: "TEST-CB-RED", name: "テスト用赤CBスピリット", colors: ["red"], family: ["MS", "CB"], effects: [] })
CARD_DB.set("TEST-MOTHERSHIP", { ...getCard(NEXUS), cardId: "TEST-MOTHERSHIP", name: "テスト用母艦", colors: ["red"], family: ["母艦"], effects: [] })
CARD_DB.set("TEST-MEISTER-BRAVE", { ...getCard(VANILLA), cardId: "TEST-MEISTER-BRAVE", name: "テスト用マイスター", type: "brave", colors: ["blue"], family: ["パイロット", "ガンダムマイスター"], effects: [], braveCondition: { colors: ["blue"] } } as never)

console.log("=== 前提: カードの機械確認 ===")
for (const [id, name] of [
    ["SD50-002", "［天の川コズミックコーデ］霧矢あおい"],
    ["SD50-X02", "［ロイヤルムーンコーデ］神崎美月"],
    ["SD52-015", "あなたを守るから"],
    ["SD53-013", "ハロ"],
    ["SD54-001", "ロト"],
    ["SD54-X02", "ユニコーンガンダム2号機バンシィ［デストロイモード］"],
] as const) assert(getCard(id).name === name, `${id} は${name}`)
assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(NEXUS).type === "nexus", "バニラとネクサス")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const f = s.players[pid].field
    if (getCard(cardId).type === "nexus") f.nexuses.push(inst)
    else if (getCard(cardId).type === "brave") f.spirits.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function soulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    enableSoulCore(s)
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}
const onField = (s: GameState, pid: PlayerId, cardId: string) => s.players[pid].field.spirits.some((x) => x.cardId === cardId)

console.log("=== SD50-002 召喚時ドロー／アピール／回復してドロー ===")
{
    const s = game("sd50-002")
    const me = put(s, "p1", "SD50-002", 3)
    const ally = put(s, "p1", "SD50-X01", 1)
    ally.isRested = true
    soulOn(s, "p1", me)
    const hand0 = s.players.p1.hand.length
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.players.p1.hand.length === hand0 + 2, "召喚時2枚ドロー")
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.soulCore?.zone === "trash", "アピールのコストでソウルコアがトラッシュへ")
    assert(!ally.isRested, "「星宮いちご」を回復した")
    assert(s.players.p1.hand.length === hand0 + 3, "回復したので1枚ドロー")
    // ソウルコアが無いとアピールは発揮しない
    const s2 = game("sd50-002-no")
    const me2 = put(s2, "p1", "SD50-002", 2)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.timedEffects.length === 0, "ソウルコア未配置ではブロックされない効果は付かない")
}

console.log("=== SD50-004 召喚時2枚まで／アピールで2体にコア ===")
{
    const s = game("sd50-004")
    const me = put(s, "p1", "SD50-004", 2)
    const ally = put(s, "p1", "SD50-002", 1)
    s.players.p1.hand = ["SD50-006", "SD50-004", VANILLA]
    fireTrigger(s, "p1", me, "onSummon")
    assert(onField(s, "p1", "SD50-006"), "コスト4以下の星麗を無償召喚")
    assert(s.players.p1.hand.includes("SD50-004"), "「有栖川おとめ」は召喚されない")
    soulOn(s, "p1", me)
    const cores0 = ally.cores
    fireTrigger(s, "p1", me, "onAttack")
    assert(ally.cores === cores0 + 1, "星麗2体にコア1個ずつ（味方側）")
}

console.log("=== SD50-006 フラッシュアピール／トラッシュのソウルコアを置く ===")
{
    const s = game("sd50-006")
    const me = put(s, "p1", "SD50-006", 1)
    soulOn(s, "p1", me)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "フラッシュ窓を開くアタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "SD50-006-e1" })
    assert(err === null && s.players.p1.soulCore?.zone === "trash", `フラッシュアピールでソウルコアをトラッシュへ（${err}）`)
    assert(s.timedEffects.length >= 1, "星麗・衣装すべてに耐性が付いた")
    const s2 = game("sd50-006-no")
    const me2 = put(s2, "p1", "SD50-006", 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "SD50-006-e1" }) !== null, "ソウルコア未配置では起動できない")
    const s3 = game("sd50-006-e2")
    const me3 = put(s3, "p1", "SD50-006", 2)
    enableSoulCore(s3, { zone: "trash" })
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(s3.players.p1.soulCore?.zone === "instance", "トラッシュのソウルコアを星麗に置いた")
}

console.log("=== SD50-008 バースト／アピールでトラッシュから回収 ===")
{
    const s = game("sd50-008")
    placeBurst(s, "p1", "SD50-008")
    const ally = put(s, "p1", "SD50-006", 1)
    put(s, "p2", VANILLA, 1)
    const hand0 = s.players.p1.hand.length
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, ally.instanceId, ["red"], "spirit")
    assert(onField(s, "p1", "SD50-008"), "バースト発揮後に召喚された")
    assert(s.players.p1.hand.length === hand0 + 1, "星麗が破壊されていたので1枚ドロー")
    assert(s.players.p2.field.spirits.length === 0, "相手スピリット1体を手札に戻した")
    const s2 = game("sd50-008-e2")
    const me = put(s2, "p1", "SD50-008", 5)
    s2.players.p1.trashCards = ["SD50-006", VANILLA]
    soulOn(s2, "p1", me)
    fireTrigger(s2, "p1", me, "onAttack")
    assert(s2.players.p1.hand.includes("SD50-006"), "トラッシュの星麗を手札に戻した")
    // Q17104：星麗でないスピリットが破壊されたときは、発動できても召喚もせずトラッシュへ
    const s3 = game("sd50-008-no-seirei")
    placeBurst(s3, "p1", "SD50-008")
    const ally3 = put(s3, "p1", VANILLA, 1)
    put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, ally3.instanceId, ["red"], "spirit")
    assert(!onField(s3, "p1", "SD50-008") && s3.players.p1.trashCards.includes("SD50-008"), "星麗でなければ召喚せずトラッシュへ")
    assert(s3.players.p1.hand.length === 0, "星麗でなければドローしない")
    assert(s3.players.p2.field.spirits.length === 1, "星麗でなければ相手スピリットを手札に戻さない")
}

console.log("=== SD50-010 BP-12000／アピールでライフをリザーブへ ===")
{
    const s = game("sd50-010")
    const me = put(s, "p1", "SD50-010", 2)
    put(s, "p2", VANILLA, 1)
    soulOn(s, "p1", me)
    const life0 = s.players.p2.life
    const reserve0 = s.players.p2.reserve
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p2.field.spirits.length === 0, "BP0になった相手を破壊")
    assert(s.players.p2.life === life0 - 1 && s.players.p2.reserve === reserve0 + 2, "相手ライフのコア1個をリザーブへ（破壊分と合わせて+2）")
}

console.log("=== SD50-013 バースト／アタック・ブロック時アピール ===")
{
    const s = game("sd50-013")
    placeBurst(s, "p1", "SD50-013")
    const foe = put(s, "p2", VANILLA, 3)
    s.players.p1.life = 3
    const attacker = put(s, "p2", "SD54-001", 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(onField(s, "p1", "SD50-013"), "バースト発揮後に召喚された")
    assert(foe.cores + attacker.cores <= 2, "相手スピリットのコア2個をリザーブへ")
    assert(s.players.p1.life === 3, "ライフ3以下なのでボイドから1個置いて3に戻った")
    for (const ev of ["onAttack", "onBlock"] as const) {
        const s2 = game(`sd50-013-${ev}`)
        const me = put(s2, "p1", "SD50-013", 4)
        const foe2 = put(s2, "p2", VANILLA, 3)
        soulOn(s2, "p1", me)
        fireTrigger(s2, "p1", me, ev)
        assert(foe2.cores === 1 && s2.players.p2.trashCores >= 2, `${ev} アピールで相手コア2個をトラッシュへ`)
    }
    // コア1個の相手しかいなければ発揮できない（ソウルコアも置かれない）
    const s3 = game("sd50-013-no")
    const me3 = put(s3, "p1", "SD50-013", 4)
    put(s3, "p2", VANILLA, 1)
    soulOn(s3, "p1", me3)
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(s3.players.p1.soulCore?.zone === "instance", "後半が解決できなければソウルコアは置かれない")
}

console.log("=== SD50-X01 バトル終了時／アピール耐性／シンボル追加 ===")
{
    const s = game("sd50-x01")
    const me = put(s, "p1", "SD50-X01", 5)
    const ally = put(s, "p1", "SD50-002", 1)
    s.phase = "attack"
    const life0 = s.players.p2.life
    fireFieldEventTriggers(s, "p1", "ownSpiritBattleEnded", { pid: "p1", inst: ally })
    assert(s.players.p2.life === life0 - 1, "星麗・衣装のバトル終了時に相手ライフをリザーブへ")
    soulOn(s, "p1", me)
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.soulCore?.zone === "trash" && s.timedEffects.length >= 1, "アピールで相手の効果を受けない")
    assert(getCard("SD50-X01").effects.some((e) => e.id === "SD50-X01-e3" && e.kind === "symbolAddGrant"), "Lv3シンボル追加エントリがある")
}

console.log("=== SD50-X02 煌臨／召喚・煌臨時戻し／アピール使用禁止 ===")
{
    const s = game("sd50-x02")
    const me = put(s, "p1", "SD50-X02", 4)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", "SD54-001", 1)
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.players.p2.field.spirits.length === 0, "召喚時に相手スピリットをデッキの下へ")
    const s2 = game("sd50-x02-kourin")
    const me2 = put(s2, "p1", "SD50-X02", 4)
    put(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", me2, "onKourin")
    assert(s2.players.p2.field.spirits.length === 0, "煌臨時にも相手スピリットをデッキの下へ")
    assert(getCard("SD50-X02").effects.some((e) => e.id === "SD50-X02-e1" && e.kind === "kourin"), "煌臨エントリがある")
    // 煌臨中アピールは fireTrigger では whileKourin を満たさないので、煌臨元を付けてから
    const s3 = game("sd50-x02-appeal")
    const me3 = put(s3, "p1", "SD50-X02", 4)
    me3.kourinOrigins = ["SD50-002"]
    soulOn(s3, "p1", me3)
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(s3.players.p1.soulCore?.zone === "trash" && s3.timedEffects.length >= 1, "煌臨中アピールで相手の手札/手元使用禁止")
}

console.log("=== SD52-015 バーストオープン召喚／フラッシュ回復 ===")
{
    const s = game("sd52-015")
    placeBurst(s, "p1", "SD52-015")
    const ally = put(s, "p1", VANILLA, 1)
    const rested = put(s, "p1", "SD54-001", 1)
    rested.isRested = true
    s.players.p1.deck = ["SD54-003", VANILLA, ...s.players.p1.deck]
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, ally.instanceId, ["red"], "spirit")
    assert(onField(s, "p1", "SD54-003"), "オープンしたMSコスト5以下を無償召喚")
    s.players.p1.hand = ["SD52-015"]
    s.phase = "attack"
    const atk = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "フラッシュ窓を開くアタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null && !rested.isRested, `フラッシュでMS1体を回復（${err}）`)
    // 合わないカードしか無い場面
    const s2 = game("sd52-015-no")
    placeBurst(s2, "p1", "SD52-015")
    const ally2 = put(s2, "p1", VANILLA, 1)
    s2.players.p1.deck = [VANILLA, VANILLA, ...s2.players.p1.deck]
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, ally2.instanceId, ["red"], "spirit")
    assert(s2.players.p1.field.spirits.length === 0, "MSが無ければ召喚しない")
    // 「2枚オープンできる」は0枚か2枚か。確認はする／しないだけで、枚数は聞かれない。
    // 開かなくても「その後コストを支払うことで」の確認には進める
    const s3 = game("sd52-015-decline-open")
    s3.interactiveTargets = true
    placeBurst(s3, "p1", "SD52-015")
    const ally3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.deck = ["SD54-003", VANILLA, ...s3.players.p1.deck]
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, ally3.instanceId, ["red"], "spirit")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動")
    assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.options?.length === 1, "オープン確認はする／しないだけ")
    assert(handleAction(s3, "p1", { type: "resolveChoice" }) === null, "オープンを断る")
    assert(s3.players.p1.deck[0] === "SD54-003" && s3.players.p1.field.spirits.length === 0, "断ったら開かず召喚もしない")
    assert(s3.pendingChoice?.prompt.includes("コスト4を支払って") === true, "開かなくてもその後の支払い確認に進む")
    assert(handleAction(s3, "p1", { type: "resolveChoice" }) === null, "支払いも断る")
}

console.log("=== SD52-016 戻し＋ライフガード ===")
{
    const s = game("sd52-016")
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = ["SD54-001"]
    s.players.p1.hand = ["SD52-016"]
    s.phase = "attack"
    const atk = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "フラッシュ窓を開くアタック")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA), "相手スピリット1体を手札へ")
    assert(s.timedEffects.length >= 1, "トラッシュにMSがあるのでライフガード")
    const s2 = game("sd52-016-no")
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = ["SD52-016"]
    s2.phase = "attack"
    const atk2 = put(s2, "p1", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "フラッシュ窓を開くアタック")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.timedEffects.length === 0, "トラッシュにMSが無ければライフガードは付かない")
}

console.log("=== SD53-013 配置時オープン／Lv2耐性 ===")
{
    const s = game("sd53-013")
    const me = put(s, "p1", "SD53-013", 1)
    s.players.p1.deck = ["SD53-014", VANILLA, ...s.players.p1.deck]
    fireTrigger(s, "p1", me, "onDeploy")
    assert(s.players.p1.hand.includes("SD53-014"), "青の母艦カードを手札へ")
    assert(s.players.p1.trashCards.includes(VANILLA), "残りは破棄")
    const s2 = game("sd53-013-no")
    const me2 = put(s2, "p1", "SD53-013", 1)
    s2.players.p1.deck = [VANILLA, VANILLA, ...s2.players.p1.deck]
    fireTrigger(s2, "p1", me2, "onDeploy")
    assert(s2.players.p1.hand.length === 0, "合うカードが無ければ手札に加えない")
    assert(getCard("SD53-013").effects.some((e) => e.id === "SD53-013-e2" && e.kind === "constraintGrant"), "Lv2耐性エントリがある")
    // 「2枚オープンできる」は0枚か2枚か。確認はする／しないだけで、枚数は聞かれない
    const s3 = game("sd53-013-decline")
    s3.interactiveTargets = true
    const me3 = put(s3, "p1", "SD53-013", 1)
    s3.players.p1.deck = ["SD53-014", VANILLA, ...s3.players.p1.deck]
    fireTrigger(s3, "p1", me3, "onDeploy")
    assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.options?.length === 1, "オープン確認はする／しないだけ")
    assert(handleAction(s3, "p1", { type: "resolveChoice" }) === null, "オープンを断る")
    assert(s3.players.p1.deck[0] === "SD53-014" && s3.players.p1.hand.length === 0, "断ったら1枚も開かない")
}

console.log("=== SD53-014 メイン起動2つ ===")
{
    const s = game("sd53-014")
    const me = put(s, "p1", "SD53-014", 2)
    s.players.p1.hand = [VANILLA]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "SD53-014-e1" }) !== null, "CBスピリットがいなければ起動できない")
    put(s, "p1", "TEST-CB-SPIRIT", 1)
    const hand0 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "SD53-014-e1" }) === null, "CBスピリットがいれば起動できる")
    assert(s.players.p1.hand.length === hand0 + 1, "2枚ドローして1枚破棄")
    const s2 = game("sd53-014-e2")
    const me2 = put(s2, "p1", "SD53-014", 2)
    s2.players.p1.trashCards = ["TEST-MEISTER-BRAVE"]
    s2.phase = "main"
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "SD53-014-e2" }) === null, "トラッシュのガンダムマイスター・ブレイヴを1コストで召喚")
    assert(onField(s2, "p1", "TEST-MEISTER-BRAVE"), "ブレイヴが場に出た")
    // 系統「CB」でも青でなければ条件を満たさない
    const s3 = game("sd53-014-red-cb")
    const me3 = put(s3, "p1", "SD53-014", 2)
    put(s3, "p1", "TEST-CB-RED", 1)
    s3.players.p1.hand = [VANILLA]
    s3.phase = "main"
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "SD53-014-e1" }) !== null, "CBだが青でないスピリットだけなら使えない")
    // Q24266：デッキが1枚以下なら使えない
    const s4 = game("sd53-014-deck1")
    const me4 = put(s4, "p1", "SD53-014", 2)
    put(s4, "p1", "TEST-CB-SPIRIT", 1)
    s4.players.p1.hand = [VANILLA]
    s4.players.p1.deck = [VANILLA]
    s4.phase = "main"
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: me4.instanceId, effectId: "SD53-014-e1" }) !== null, "デッキ1枚以下なら使えない")
    // 1コストを支払えなければ、ドローも手札破棄も起きない
    const s5 = game("sd53-014-cannot-pay")
    const me5 = put(s5, "p1", "SD53-014", 0)
    put(s5, "p1", "TEST-CB-SPIRIT", 0)
    s5.players.p1.reserve = 0
    s5.players.p1.hand = [VANILLA]
    s5.phase = "main"
    const deck5 = s5.players.p1.deck.length
    assert(handleAction(s5, "p1", { type: "activateAbility", instanceId: me5.instanceId, effectId: "SD53-014-e1" }) !== null, "支払えなければ使えない")
    assert(s5.players.p1.hand.length === 1 && s5.players.p1.deck.length === deck5, "支払えなければドローも破棄もしない")
}

console.log("=== SD53-016 バースト／フラッシュ破壊 ===")
{
    const s = game("sd53-016")
    placeBurst(s, "p1", "SD53-016")
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(s.timedEffects.length >= 1, "合体していない相手のアタックでライフが減らない")
    const s2 = game("sd53-016-flash")
    put(s2, "p2", "SD54-009", 1) // コスト6
    put(s2, "p2", VANILLA, 1) // コスト1、合計7
    put(s2, "p2", "SD54-005", 1) // コスト4、合計超過
    s2.players.p1.hand = ["SD53-016"]
    s2.phase = "attack"
    const atk2 = put(s2, "p1", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "フラッシュ窓を開くアタック")
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(s2.players.p2.field.spirits.length <= 1, "コスト合計7まで破壊")
}

console.log("=== SD54-001 ロト召喚／離脱時 ===")
{
    const s = game("sd54-001")
    const me = put(s, "p1", "SD54-001", 1)
    s.players.p1.hand = ["SD54-001", VANILLA]
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === "SD54-001").length === 2, "手札のロトを無償召喚")
    const s2 = game("sd54-001-leave")
    const me2 = put(s2, "p1", "SD54-001", 1)
    put(s2, "p2", VANILLA, 1)
    const hand0 = s2.players.p1.hand.length
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, me2.instanceId, ["red"], "spirit")
    assert(s2.players.p2.field.spirits.length === 0, "相手効果で離れるときBP3000以下を破壊")
    assert(s2.players.p1.hand.length === hand0 + 1, "1枚ドロー")
}

console.log("=== SD54-003 オープン／ジェガンアタックでドロー ===")
{
    const s = game("sd54-003")
    const me = put(s, "p1", "SD54-003", 3)
    s.players.p1.deck = ["TEST-MOTHERSHIP", "SD54-X01", VANILLA, ...s.players.p1.deck]
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.players.p1.hand.includes("TEST-MOTHERSHIP") && s.players.p1.hand.includes("SD54-X01"), "母艦ネクサスとユニコーンガンダムを手札へ")
    s.phase = "attack"
    const hand0 = s.players.p1.hand.length
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: put(s, "p1", "SD54-004", 1) })
    assert(s.players.p1.hand.length === hand0 + 1, "ジェガンがアタックしたとき1枚ドロー")
    // 「3枚オープンできる」は0枚か3枚か。確認はする／しないだけで、枚数は聞かれない
    const s2 = game("sd54-003-decline")
    s2.interactiveTargets = true
    const me2 = put(s2, "p1", "SD54-003", 3)
    s2.players.p1.deck = ["TEST-MOTHERSHIP", "SD54-X01", VANILLA, ...s2.players.p1.deck]
    fireTrigger(s2, "p1", me2, "onSummon")
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.length === 1, "オープン確認はする／しないだけ")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "オープンを断る")
    assert(s2.players.p1.deck[0] === "TEST-MOTHERSHIP" && s2.players.p1.hand.length === 0, "断ったら1枚も開かない")
}

console.log("=== SD54-004 何枚でも／アタック時ジェガン召喚 ===")
{
    const s = game("sd54-004")
    const me = put(s, "p1", "SD54-004", 1)
    s.players.p1.hand = ["SD54-004", "SD54-003", VANILLA]
    fireTrigger(s, "p1", me, "onAttack")
    assert(onField(s, "p1", "SD54-003") && s.players.p1.field.spirits.filter((x) => x.cardId === "SD54-004").length === 2, "手札のジェガンを好きなだけ無償召喚")
    assert(s.players.p1.hand.includes(VANILLA), "ジェガンでないカードは召喚されない")
    assert(getCard("SD54-004").effects.some((e) => e.id === "SD54-004-e1" && e.kind === "deckRule"), "何枚でも入れるエントリがある")
}

console.log("=== SD54-005 ドロー／ブロックされない／破壊 ===")
{
    const s = game("sd54-005")
    const me = put(s, "p1", "SD54-005", 3)
    put(s, "p2", VANILLA, 1)
    const hand0 = s.players.p1.hand.length
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.hand.length === hand0 + 1, "アタック時1枚ドロー")
    assert(s.players.p2.field.spirits.length === 0, "Lv2でBP5000以下を破壊")
    assert(getCard("SD54-005").effects.some((e) => e.id === "SD54-005-e2" && e.kind === "constraint"), "パイロット合体中ブロックされないエントリがある")
}

console.log("=== SD54-009 ステップ開始時／フラッシュ起動2つ ===")
{
    const s = game("sd54-009")
    const me = put(s, "p1", "SD54-009", 1)
    s.players.p1.trashCores = 3
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    assert(me.cores > 1, "アタックステップ開始時にトラッシュのコアを置いた")
    const s2 = game("sd54-009-e2")
    const me2 = put(s2, "p1", "SD54-009", 3)
    put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "フラッシュ窓を開くアタック")
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "SD54-009-e2" }) === null, "コア1個を置いて起動")
    assert(s2.players.p2.field.spirits.length === 0, "BP4000以下を破壊")
    const s3 = game("sd54-009-e3")
    const me3 = put(s3, "p1", "SD54-009", 4)
    put(s3, "p2", NEXUS, 0)
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "フラッシュ窓を開くアタック")
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "SD54-009-e3" }) === null, "コア3個を置いて起動")
    assert(s3.players.p2.field.nexuses.length === 0, "相手ネクサス1つを破壊")
}

console.log("=== SD54-012 配置時オープン／ステップ開始時コア ===")
{
    const s = game("sd54-012")
    const me = put(s, "p1", "SD54-012", 1)
    s.players.p1.deck = ["SD54-001", VANILLA, ...s.players.p1.deck]
    fireTrigger(s, "p1", me, "onDeploy")
    assert(s.players.p1.hand.includes("SD54-001"), "赤のMSカードを手札へ")
    const ally = put(s, "p1", "SD54-004", 1)
    s.players.p1.trashCores = 3
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    assert(ally.cores > 1, "トラッシュのコアを赤のMSに置いた")
    // 「2枚オープンできる」は0枚か2枚か。確認はする／しないだけで、枚数は聞かれない
    const s2 = game("sd54-012-decline")
    s2.interactiveTargets = true
    const me2 = put(s2, "p1", "SD54-012", 1)
    s2.players.p1.deck = ["SD54-001", VANILLA, ...s2.players.p1.deck]
    fireTrigger(s2, "p1", me2, "onDeploy")
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.length === 1, "オープン確認はする／しないだけ")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "オープンを断る")
    assert(s2.players.p1.deck[0] === "SD54-001" && s2.players.p1.hand.length === 0, "断ったら1枚も開かない")
}

console.log("=== SD54-X01 アタック時3節 ===")
{
    const s = game("sd54-x01")
    const me = put(s, "p1", "SD54-X01", 3)
    put(s, "p2", "SD50-X01", 1) // シンボル1
    const two = put(s, "p2", "SD54-009", 1)
    fireTrigger(s, "p1", me, "onAttack")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === two.instanceId) || s.players.p2.field.spirits.length < 2, "シンボル2つ以上／最もBPが高い相手を破壊")
    assert(getCard("SD54-X01").effects.some((e) => e.id === "SD54-X01-e2" && e.kind === "globalConstraint"), "アタックステップ終了禁止エントリがある")
}

console.log("=== SD54-X02 バースト／召喚時／アタック時 ===")
{
    const s = game("sd54-x02")
    placeBurst(s, "p1", "SD54-X02")
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(onField(s, "p1", "SD54-X02"), "ライフ減少後バーストで召喚")
    const s2 = game("sd54-x02-summon")
    const me = put(s2, "p1", "SD54-X02", 4)
    put(s2, "p2", VANILLA, 1)
    put(s2, "p2", "SD54-001", 2)
    put(s2, "p2", "SD54-009", 3)
    fireTrigger(s2, "p1", me, "onSummon")
    assert(s2.players.p2.field.spirits.length === 1, "コア2個以下3体まで破壊（コア3は残る）")
    fireTrigger(s2, "p1", me, "onAttack")
    assert(s2.players.p2.field.spirits.length === 0, "Lv3アタック時コア5個以下を破壊")
}


console.log("=== 常時効果・煌臨の発火 ===")
{
    // SD50-X02-e1 煌臨：神崎美月に手札から重ねる
    const s = game("kourin-x02")
    const host = put(s, "p1", "SD50-X02", 4)
    s.players.p1.hand = ["SD50-X02"]
    enableSoulCore(s, { zone: "reserve" })
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "煌臨前提アタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `神崎美月に煌臨できる（${err}）`)
}
{
    // SD53-013-e2 Lv2耐性：ソウルコア付きデュナメスは相手スピリットの効果を受けない
    CARD_DB.set("TEST-DYNAMES", { ...getCard(VANILLA), cardId: "TEST-DYNAMES", name: "ガンダムデュナメス", colors: ["blue"], family: ["MS", "CB"], effects: [] })
    const s = game("sd53-013-e2")
    put(s, "p1", "SD53-013", 1)
    const ally = put(s, "p1", "TEST-DYNAMES", 1)
    soulOn(s, "p1", ally)
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, ally.instanceId, ["red"], "spirit")
    assert(onField(s, "p1", "TEST-DYNAMES"), "相手スピリットの効果で破壊されない")
}
{
    // SD54-005-e2 パイロット合体中はBP10000以下からブロックされない
    CARD_DB.set("TEST-PILOT-BRAVE", { ...getCard(VANILLA), cardId: "TEST-PILOT-BRAVE", name: "テスト用パイロット", type: "brave", colors: ["red"], family: ["パイロット"], effects: [], braveCondition: { colors: ["red"] } } as never)
    const s = game("sd54-005-e2")
    const me = put(s, "p1", "SD54-005", 3)
    const brave = put(s, "p1", "TEST-PILOT-BRAVE", 1)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: me.instanceId }) === null, "パイロットブレイヴと合体")
    const blocker = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "BP10000以下の相手はブロックできない")
}
{
    // SD54-X01-e2 アタック中は相手が効果でアタックステップを終了できない
    const s = game("sd54-x01-e2")
    const me = put(s, "p1", "SD54-X01", 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    resolveAction(s, "p2", null, { type: "endAttackStep" })
    assert(s.phase === "attack" && s.battle !== null, "効果でアタックステップを終了できない")
}

console.log("すべてのチェックに合格しました 🎉（part2162）")
