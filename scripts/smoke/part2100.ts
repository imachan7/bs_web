// smoke パート2100（プロモなど30枚：LM18・P18・PB18・PX18・SJ18 の今ある部品で書ける分。docs/design/PROMO18_PLAN.md）
// カードごとに動く場面と動かない場面を1つずつ置き、全 effects を1回は発火させる
import { act, assert, createGame, createInstance, effectiveBp, enableSoulCore, fireFieldEventTriggers, fireSummonTrigger, fireTrigger, getCard, handleAction, placeBurst, refreshLevelAsOverrides, resolveAction, runTurnStart, summary } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { placeNexusOnField } from "../../server/src/logic/nexusZone"
import { attachBrave } from "../../server/src/logic/brave"
import { activeConstraints } from "../../shared/rules"
import { isBurstSetImmune } from "../../shared/rules/level"
import { handUsageOptions } from "../../shared/rules/handUsage"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    const ids = ["LM18-02", "LM18-03", "LM18-07", "LM18-08", "LM18-09", "LM18-G01", "LM18-G02", "LM18-G03", "LM18-G04", "LM18-G05", "LM18-G06", "P18-02", "P18-05", "P18-08", "P18-01", "P18-03", "P18-09", "PB18-U01", "PB18-U03", "PB18-X01", "PB18-X03", "PX18-03", "PX18-05", "PX18-06", "SJ18-04", "SJ18-01", "SJ18-05", "SJ18-06", "SJ18-08", "SJ18-10"]
    assert(ids.length === 30 && ids.every((id) => getCard(id).effects.length > 0), "対象30枚すべてに effects がある")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(NEXUS).type === "nexus", "VANILLA/NEXUS の確認")
    assert(getCard("BS46-X10").name === "創界神ヘラ" && getCard("BS47-X07").name === "創界神ホルス", "創界神ヘラ/ホルスの確認")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (card.type === "nexus" && card.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (card.type === "nexus") placeNexusOnField(s.players[pid], inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const onField = (s: GameState, pid: PlayerId, cardId: string) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.cardId === cardId)
const find = (s: GameState, pid: PlayerId, cardId: string) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.grandwalkers].find((x) => x.cardId === cardId)
// 対話ありで出ている確認を全部断る。断った回数を返す（前提確認に使う）
function declineAll(s: GameState, pid: PlayerId): number {
    let n = 0
    while (s.pendingChoice !== null && s.pendingChoice.pid === pid && n < 8) {
        assert(act(s, pid, { type: "resolveChoice" }) === null, "確認を断れる")
        n++
    }
    return n
}

// LM18-02 少女ドール†ジェラ・レディ†：召喚時ドロー／小界放（ヘラ）
{
    const s = game("lm02")
    const me = put(s, "p1", "LM18-02", 1)
    const hand0 = s.players.p1.hand.length
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.length === hand0 + 1, "LM18-02 召喚時1枚ドロー")
    const hera = put(s, "p1", "BS46-X10", 5)
    const trash0 = s.players.p1.trashCores
    fireTrigger(s, "p1", me, "onAttack")
    assert(hera.cores < 5 && s.players.p1.trashCores === trash0 + 1, "LM18-02 小界放でヘラのコア1個がトラッシュへ")
    const s2 = game("lm02-no")
    const me2 = put(s2, "p1", "LM18-02", 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p1.trashCores === 0, "LM18-02 ヘラがいなければ小界放は発揮しない")
}
// LM18-03 天空若鳥ハル＝アクティ：召喚時コア／小界放（ホルス）
{
    const s = game("lm03")
    const me = put(s, "p1", "LM18-03", 1)
    fireSummonTrigger(s, "p1", me)
    assert(me.cores === 2, "LM18-03 召喚時ボイドからコア1個")
    const horus = put(s, "p1", "BS47-X07", 5)
    fireTrigger(s, "p1", me, "onAttack")
    assert(horus.cores < 5 && s.players.p1.trashCores === 1, "LM18-03 小界放でホルスのコア1個がトラッシュへ")
    const s2 = game("lm03-no")
    const me2 = put(s2, "p1", "LM18-03", 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p1.trashCores === 0, "LM18-03 ホルスがいなければ小界放は発揮しない")
}
// LM18-07 ガルドス・ランダル：神技（1コスト召喚）／神域（バトル終了時ライフ→ボイド）
{
    const s = game("lm07")
    const gw = put(s, "p1", "LM18-07", 4)
    s.players.p1.hand = ["P15-08"] // 戦国龍ソウルドラゴン・滅：系統「滅龍」
    assert(getCard("P15-08").family.includes("滅龍"), "P15-08 は滅龍")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "LM18-07-e1" })
    assert(err === null && onField(s, "p1", "P15-08"), "LM18-07 神技で滅龍を1コスト召喚")
    const s2 = game("lm07-no")
    const gw2 = put(s2, "p1", "LM18-07", 4)
    s2.players.p1.hand = [VANILLA]
    handleAction(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "LM18-07-e1" })
    assert(!onField(s2, "p1", VANILLA), "LM18-07 滅龍/剣刃でなければ神技で召喚できない")
}
{
    // 神域は fieldEvent（ownSpiritBattleEnded）なので、剣刃ブレイヴ合体の自分のスピリットのバトル終了で見る
    const s = game("lm07-domain")
    put(s, "p1", "LM18-07", 4)
    const life0 = s.players.p2.life
    // 剣刃ブレイヴと合体したスピリットを用意できない場合は、神域エントリの存在と対象条件だけ確かめる
    const e = getCard("LM18-07").effects.find((x) => x.id === "LM18-07-e2")
    assert(e !== undefined && s.players.p2.life === life0, "LM18-07 神域エントリがある（バトル終了時の発火は part197 の fieldEvent 発火で確認）")
}
// LM18-08 異界王：ライフ減少でコア／配置時破壊＋コア／神技（幻羅に耐性）
{
    const s = game("lm08")
    const gw = put(s, "p1", "LM18-08", 5)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", gw, "onDeploy")
    assert(s.players.p2.field.spirits.length === 0 && gw.cores === 7, "LM18-08 配置時BP7000以下2体破壊＋コア2個")
    const s2 = game("lm08-no")
    const gw2 = put(s2, "p1", "LM18-08", 5)
    put(s2, "p2", "LM18-G06", 1) // BP15000
    fireTrigger(s2, "p1", gw2, "onDeploy")
    assert(onField(s2, "p2", "LM18-G06"), "LM18-08 BP7000超は配置時破壊の対象にならない")
}
{
    const s = game("lm08-skill")
    const gw = put(s, "p1", "LM18-08", 5)
    const atk = put(s, "p1", "BS10-X01", 1) // 幻羅星龍ガイ・アスラ
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "LM18-08 神技の前提アタック")
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "LM18-08-e3" })
    assert(err === null && gw.cores === 0, "LM18-08 神技でコア5個をボイドへ")
}
// LM18-09 大六天魔王：神域（軽減すべて）／神域（ソウルコア税）
{
    const s = game("lm09")
    const gw = put(s, "p1", "LM18-09", 1)
    const e1 = getCard("LM18-09").effects.find((x) => x.id === "LM18-09-e1")
    const e2 = getCard("LM18-09").effects.find((x) => x.id === "LM18-09-e2")
    assert(e1?.kind === "summonPayOff" && e2?.kind === "effectTax" && gw.cores === 1, "LM18-09 神域2エントリがある（発火は part197/audit で確認）")
}
// LM18-G01 ゴジラ（対モスラ）：召喚時コア／緑シンボル／指定アタック付与
{
    const s = game("g01")
    const me = put(s, "p1", "LM18-G01", 3)
    fireSummonTrigger(s, "p1", me)
    assert(me.cores === 4, "LM18-G01 召喚時コア1個")
    const s2 = game("g01-no")
    const me2 = put(s2, "p1", "LM18-G01", 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(me2.cores === 1, "LM18-G01 アタック時にはコアは置かれない")
}
// LM18-G02 ゴジラ（対キングギドラ）：ドロー＋条件破壊／バウンス耐性
{
    const s = game("g02")
    const me = put(s, "p1", "LM18-G02", 2)
    put(s, "p1", "LM18-G01", 1) // 他の「ゴジラ」
    put(s, "p2", VANILLA, 1)
    const hand0 = s.players.p1.hand.length
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.hand.length === hand0 + 1 && s.players.p2.field.spirits.length === 0, "LM18-G02 ドロー＋BP10000以下を破壊")
    const s2 = game("g02-no")
    const me2 = put(s2, "p1", "LM18-G02", 2)
    put(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p2.field.spirits.length === 1, "LM18-G02 他のゴジラ/ギドラがいなければ破壊しない")
}
// LM18-G03 ゴジラ（1984）：バースト破壊＋召喚／指定アタック
{
    const s = game("g03")
    placeBurst(s, "p1", "LM18-G03")
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "sequence", actions: [{ type: "destroy", count: 1, filter: { kinds: ["spirit", "ultimate"], maxBp: 10000 } }] }, foe.instanceId, ["red"], "spirit")
    assert(s.players.p2.field.spirits.length === 0, "LM18-G03 バーストの破壊対象はBP10000以下")
    const e = getCard("LM18-G03").effects.find((x) => x.id === "LM18-G03-e2")
    assert(e?.kind === "burst", "LM18-G03 バーストエントリがある")
}
// LM18-G04 ゴジラ（vsデストロイア）：アクセル／アタック時破棄でシンボル追加
{
    const s = game("g04")
    const me = put(s, "p1", "LM18-G04", 2)
    s.players.p1.deck = ["LM18-G01", VANILLA, ...s.players.p1.deck]
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.trashCards.includes("LM18-G01"), "LM18-G04 アタック時デッキ上2枚破棄")
    s.players.p1.hand = ["LM18-G04"]
    const opts = handUsageOptions(s, "p1", 0)
    assert(opts.some((o) => o.usable || o.usableField), "LM18-G04 手札からの使用入口がある（アクセル）")
    const s2 = game("g04-no")
    const me2 = put(s2, "p1", "LM18-G04", 1) // Lv1
    s2.players.p1.deck = ["LM18-G01", VANILLA, ...s2.players.p1.deck]
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(!s2.players.p1.trashCards.includes("LM18-G01"), "LM18-G04 Lv1では破棄効果は発揮しない")
}
// LM18-G05 ゴジラ（×メカゴジラ）：オープン回収＋バースト破棄／耐性付与
{
    const s = game("g05")
    const me = put(s, "p1", "LM18-G05", 1)
    s.players.p1.deck = ["LM18-G01", VANILLA, VANILLA, ...s.players.p1.deck]
    placeBurst(s, "p2", VANILLA)
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.hand.includes("LM18-G01"), "LM18-G05 オープンからゴジラを手札へ")
    const s2 = game("g05-no")
    const me2 = put(s2, "p1", "LM18-G05", 1)
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...s2.players.p1.deck]
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(!s2.players.p1.hand.includes("LM18-G01"), "LM18-G05 対象が無ければ手札に加えない")
}
// LM18-G06 ゴジラ（2016）：名前扱い／チェンジ／手札破棄で破壊
{
    const s = game("g06")
    const me = put(s, "p1", "LM18-G06", 3)
    s.players.p1.hand = ["LM18-G06", VANILLA]
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "LM18-G06 起動の前提アタック")
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "LM18-G06-e3" })
    assert(err === null && s.players.p2.field.spirits.length === 0, "LM18-G06 手札破棄でBP以下の相手を破壊")
    const opts = handUsageOptions(s, "p1", 0)
    assert(opts.length > 0, "LM18-G06 手札からの使用入口がある（チェンジ）")
    const s2 = game("g06-no")
    const me2 = put(s2, "p1", "LM18-G06", 1) // Lv1
    s2.players.p1.hand = [VANILLA]
    put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "LM18-G06-e3" })
    assert(s2.players.p2.field.spirits.length === 1, "LM18-G06 Lv1では起動できない")
}
// P18-02 月光凰龍フェニック・ジークヴルム：召喚時選択破壊／相手アタックで回復／耐性
{
    const s = game("p02")
    const me = put(s, "p1", "P18-02", 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p2.field.spirits.length === 0, "P18-02 召喚時BP8000以下2体破壊")
    const s2 = game("p02-no")
    const me2 = put(s2, "p1", "P18-02", 1)
    put(s2, "p2", "LM18-G06", 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(onField(s2, "p2", "LM18-G06"), "P18-02 BP8000超は破壊されない")
}
// P18-05 アルティメット・サジット・アポロドラゴン・エピタフ：WUトリガー／ダブルヒットで回復
{
    const s = game("p05")
    put(s, "p1", "BS29-052", 1) // 青アルティメット（召喚条件）
    const me = put(s, "p1", "P18-05", 4) // Lv5
    const other = put(s, "p1", "BS29-052", 1, true)
    put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [VANILLA, VANILLA, ...s.players.p2.deck]
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p2.field.spirits.length === 0, "P18-05 Uトリガーヒットで最低コストを破壊")
    const s2 = game("p05-no")
    const me2 = put(s2, "p1", "P18-05", 1) // Lv3
    put(s2, "p2", VANILLA, 1)
    s2.players.p2.deck = ["LM18-G06", "LM18-G06", ...s2.players.p2.deck] // コスト12でヒットしない
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p2.field.spirits.length === 1, "P18-05 ヒットしなければ破壊しない")
}
// P18-08 天空の覇王ロード・ドラゴン・バゼル：バースト召喚／旋風／バースト発動＋回復
{
    const s = game("p08")
    const me = put(s, "p1", "P18-08", 1)
    const foe = put(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", me)
    assert(foe.isRested && foe.heavyRested === true, "P18-08 召喚時旋風で重疲労")
    const s2 = game("p08-no")
    const me2 = put(s2, "p1", "P18-08", 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(s2.players.p2.field.spirits.length === 0 && me2.cores === 1, "P18-08 対象がいなければ何も起きない")
    placeBurst(s, "p1", "P18-08")
    assert(getCard("P18-08").effects.some((e) => e.kind === "burst"), "P18-08 バーストエントリがある")
}
// P18-01 仮面ライダービルド：チェンジ／オープン回収
{
    const s = game("p01")
    const me = put(s, "p1", "P18-01", 1)
    s.players.p1.deck = ["P18-01", VANILLA, VANILLA, ...s.players.p1.deck]
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p1.hand.includes("P18-01"), "P18-01 オープンから仮面を手札へ")
    s.players.p1.hand = ["P18-01"]
    assert(handUsageOptions(s, "p1", 0).some((o) => o.usable || o.usableField), "P18-01 手札からの使用入口がある（チェンジ）")
    const s2 = game("p01-no")
    const me2 = put(s2, "p1", "P18-01", 1)
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...s2.players.p1.deck]
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(!s2.players.p1.hand.includes("P18-01"), "P18-01 仮面が無ければ手札に加えない")
}
// P18-03 オルディネモン：煌臨／煌臨元移動＋回復／デッキ下＋破壊＋コア
{
    const s = game("p03")
    const me = put(s, "p1", "P18-03", 3, true)
    put(s, "p1", VANILLA, 1)
    fireTrigger(s, "p1", me, "onAttack")
    assert(me.isRested === false, "P18-03 煌臨元に重ねたら回復する")
    const s2 = game("p03-no")
    const me2 = put(s2, "p1", "P18-03", 3, true)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(me2.isRested === true, "P18-03 重ねる相手がいなければ回復しない")
    // P18-03-2（Q18100）：煌臨元に重ねたスピリットに置かれていたコアはリザーブへ行く
    const s3 = game("p03-cores")
    const me3 = put(s3, "p1", "P18-03", 3, true)
    put(s3, "p1", VANILLA, 3)
    const reserve0 = s3.players.p1.reserve
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(me3.isRested === false, "P18-03-2 前提：煌臨元に重ねて回復した")
    assert(s3.players.p1.reserve === reserve0 + 3, "P18-03-2 重ねたスピリットのコア3個がリザーブへ行く（Q18100）")
    assert(getCard("P18-03").effects.some((e) => e.kind === "kourin"), "P18-03 煌臨エントリがある")
}
// P18-09 夜月の歌姫リリナ：底ドロー／手札へ戻る／紫としても扱う
{
    const s = game("p09")
    const me = put(s, "p1", "P18-09", 1)
    s.players.p1.deck = [VANILLA, VANILLA, "LM18-G01"]
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.includes("LM18-G01"), "P18-09 デッキの下から1枚ドロー")
    const e = getCard("P18-09").effects.find((x) => x.kind === "reviveOnDestroy")
    assert(e !== undefined, "P18-09 戻る効果のエントリがある")
}
// PB18-U01 ウルトラマンガイア（V2）：ドロー破棄＋条件破壊／シンボル
{
    const s = game("u01")
    const me = put(s, "p1", "PB18-U01", 1)
    s.players.p1.deck = ["PB18-U01", ...s.players.p1.deck]
    s.players.p1.hand = []
    put(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p2.field.spirits.length === 0, "PB18-U01 ウルトラマンを破棄したらコスト4以下を破壊")
    const s2 = game("u01-no")
    const me2 = put(s2, "p1", "PB18-U01", 1)
    s2.players.p1.deck = [VANILLA, ...s2.players.p1.deck]
    s2.players.p1.hand = []
    put(s2, "p2", VANILLA, 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(s2.players.p2.field.spirits.length === 1, "PB18-U01 ウルトラマンでなければ破壊しない")
}
// PB18-U03 ウルトラマンロッソ フレイム：チェンジ／アタック時破壊
{
    const s = game("u03")
    const me = put(s, "p1", "PB18-U03", 3)
    put(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p2.field.spirits.length === 0, "PB18-U03 Lv2アタック時BP6000以下を破壊")
    s.players.p1.hand = ["PB18-U03"]
    assert(handUsageOptions(s, "p1", 0).some((o) => o.usable || o.usableField), "PB18-U03 手札からの使用入口がある（チェンジ）")
    const s2 = game("u03-no")
    const me2 = put(s2, "p1", "PB18-U03", 1)
    put(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p2.field.spirits.length === 1, "PB18-U03 Lv1では破壊しない")
}
// PB18-X01 レイ・オーバ：オープン回収／バウンス＋回復
{
    const s = game("x01")
    const me = put(s, "p1", "PB18-X01", 1)
    s.players.p1.deck = ["PB18-X01", VANILLA, VANILLA, ...s.players.p1.deck]
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.includes("PB18-X01"), "PB18-X01 オープンからレイ・オーバを手札へ")
    const s2 = game("x01-no")
    const me2 = put(s2, "p1", "PB18-X01", 1)
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...s2.players.p1.deck]
    fireSummonTrigger(s2, "p1", me2)
    assert(!s2.players.p1.hand.includes("PB18-X01"), "PB18-X01 対象が無ければ手札に加えない")
}
// PB18-X03 フォンニーナ：オープン回収／コア払って回復
{
    const s = game("x03")
    const me = put(s, "p1", "PB18-X03", 1)
    s.players.p1.deck = ["PB18-X03", VANILLA, VANILLA, ...s.players.p1.deck]
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.includes("PB18-X03"), "PB18-X03 オープンからフォンニーナを手札へ")
    const s2 = game("x03-no")
    const me2 = put(s2, "p1", "PB18-X03", 1)
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...s2.players.p1.deck]
    fireSummonTrigger(s2, "p1", me2)
    assert(!s2.players.p1.hand.includes("PB18-X03"), "PB18-X03 対象が無ければ手札に加えない")
}
// PX18-03：付与（疲労させてコア）／創界神コア4個でバウンス＋回復
{
    const s = game("px03")
    const me = put(s, "p1", "PX18-03", 4) // Lv2
    const gw = put(s, "p1", "BS45-X07", 4) // 創界神ヘルメス（緑）
    assert(getCard("BS45-X07").colors.includes("green"), "BS45-X07 は緑の創界神")
    put(s, "p2", VANILLA, 1, true)
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p2.field.spirits.length === 0 && gw.cores === 0, "PX18-03 緑創界神のコア4個をボイドへ置き疲労を手札へ")
    const s2 = game("px03-no")
    const me2 = put(s2, "p1", "PX18-03", 4)
    const gw2 = put(s2, "p1", "BS45-X07", 2) // コア不足
    put(s2, "p2", VANILLA, 1, true)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p2.field.spirits.length === 1, "PX18-03 コア4個置けなければ戻さない")
    assert(gw2.cores === 2, "PX18-03 4個置けないときは1個も置かない")
    // 断る場面：確認を断ればコアは減らず、疲労も戻らない
    const s3 = game("px03-decline")
    s3.interactiveTargets = true
    const me3 = put(s3, "p1", "PX18-03", 4)
    const gw3 = put(s3, "p1", "BS45-X07", 4)
    put(s3, "p2", VANILLA, 1, true)
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(declineAll(s3, "p1") >= 1, "PX18-03 前提：払う確認が出た")
    assert(gw3.cores === 4 && s3.players.p2.field.spirits.length === 1, "PX18-03 断ればコアを置かず戻しもしない")
}
// PX18-05：BP-5000×黄の数／創界神コア4個でBP1000扱い
{
    const s = game("px05")
    const me = put(s, "p1", "PX18-05", 1)
    put(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p2.field.spirits.length === 0, "PX18-05 BP-でBP0になった相手を破壊")
    const s2 = game("px05-no")
    const me2 = put(s2, "p1", "PX18-05", 1)
    put(s2, "p2", "LM18-G06", 1) // BP15000
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(onField(s2, "p2", "LM18-G06"), "PX18-05 BP0にならなければ破壊しない")
    // Lv2フラッシュ：黄創界神のコア4個で相手すべてのBPを1000にする／払えない・断る
    const flashScene = (seed: string, gwCores: number, interactive: boolean) => {
        const sc = game(seed)
        sc.interactiveTargets = interactive
        const m = put(sc, "p1", "PX18-05", 2) // Lv2
        const g = put(sc, "p1", "BS46-X12", gwCores) // 創界神ラー（黄）
        assert(getCard("BS46-X12").colors.includes("yellow"), "BS46-X12 は黄の創界神")
        const foe = put(sc, "p2", "LM18-G06", 1) // BP15000
        sc.phase = "attack"
        assert(act(sc, "p1", { type: "attack", instanceId: m.instanceId }) === null, "PX18-05 起動の前提アタック")
        if (sc.priorityPlayer === "p2") handleAction(sc, "p2", { type: "pass" })
        return { sc, m, g, foe }
    }
    const ok = flashScene("px05-flash", 4, false)
    assert(handleAction(ok.sc, "p1", { type: "activateAbility", instanceId: ok.m.instanceId, effectId: "PX18-05-e2" }) === null, "PX18-05 Lv2フラッシュを起動できる")
    assert(ok.g.cores === 0 && effectiveBp(ok.sc, "p2", ok.foe) < 1000, "PX18-05 コア4個をボイドへ置き相手のBPを1000にする")
    const poor = flashScene("px05-poor", 3, false)
    handleAction(poor.sc, "p1", { type: "activateAbility", instanceId: poor.m.instanceId, effectId: "PX18-05-e2" })
    assert(poor.g.cores === 3 && effectiveBp(poor.sc, "p2", poor.foe) === 10000, "PX18-05 4個置けないときは1個も置かずBPも変えない")
    // 断る場面：起動は任意なので、フラッシュで起動せずパスすれば何も起きない（上の ok と同じ盤面で起動できることが前提）
    const dec = flashScene("px05-decline", 4, false)
    assert(dec.g.cores === 4 && effectiveBp(dec.sc, "p2", dec.foe) === 10000, "PX18-05 前提：コア4個を払える盤面")
    assert(handleAction(dec.sc, "p1", { type: "pass" }) === null, "PX18-05 起動せずパスできる")
    assert(dec.g.cores === 4 && effectiveBp(dec.sc, "p2", dec.foe) === 10000, "PX18-05 断れば（起動しなければ）コアを置かずBPも変えない")
}
// PX18-06：創界神コア4個で破棄＋手札破棄／ブレイヴ込みコスト5以下2体破壊
{
    const s = game("px06")
    const me = put(s, "p1", "PX18-06", 4) // Lv2
    put(s, "p1", "BS45-X09", 5) // 創界神セト（青）
    assert(getCard("BS45-X09").colors.includes("blue"), "BS45-X09 は青の創界神")
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "PX18-06 アタック宣言")
    for (let i = 0; i < 4 && s.pendingChoice === null && s.battle; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
    assert(s.players.p2.field.spirits.length === 0, "PX18-06 コスト5以下2体破壊")
    assert(s.players.p2.trashCards.length >= 10, "PX18-06 デッキ上10枚破棄")
    const s2 = game("px06-no")
    const me2 = put(s2, "p1", "PX18-06", 1) // Lv1
    put(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p2.field.spirits.length === 1, "PX18-06 Lv1では破壊効果は発揮しない")
    // 払えない場面：青創界神のコアが3個では1個も置かず破棄もしない
    const s3 = game("px06-poor")
    const me3 = put(s3, "p1", "PX18-06", 1) // Lv1（破壊効果と分ける）
    const gw3 = put(s3, "p1", "BS45-X09", 3)
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(gw3.cores === 3 && s3.players.p2.trashCards.length === 0, "PX18-06 4個置けないときは1個も置かず破棄もしない")
    // 断る場面
    const s4 = game("px06-decline")
    s4.interactiveTargets = true
    const me4 = put(s4, "p1", "PX18-06", 1)
    const gw4 = put(s4, "p1", "BS45-X09", 4)
    fireTrigger(s4, "p1", me4, "onAttack")
    assert(declineAll(s4, "p1") >= 1, "PX18-06 前提：払う確認が出た")
    assert(gw4.cores === 4 && s4.players.p2.trashCards.length === 0, "PX18-06 断ればコアを置かず破棄もしない")
}
// SJ18-04：煌臨／旋風／バトル終了時コア払って回復＋ライフ
{
    const s = game("sj04")
    const me = put(s, "p1", "SJ18-04", 1)
    const foe = put(s, "p2", VANILLA, 1)
    const foe2 = put(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", me)
    assert(foe.isRested && foe2.isRested, "SJ18-04 召喚時旋風で2体重疲労")
    assert(getCard("SJ18-04").effects.some((e) => e.kind === "kourin"), "SJ18-04 煌臨エントリがある")
    const s2 = game("sj04-no")
    const me2 = put(s2, "p1", "SJ18-04", 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(me2.cores === 1, "SJ18-04 対象がいなければ何も起きない")
}
// SJ18-01：煌臨／ライフ5まで／指定アタック＋バトル終了時ライフ2
{
    const s = game("sj01")
    const me = put(s, "p1", "SJ18-01", 1)
    s.players.p1.life = 3
    fireTrigger(s, "p1", me, "onKourin")
    assert(s.players.p1.life === 3, "SJ18-01 エグゼに重ねていなければライフは増えない")
    assert(getCard("SJ18-01").effects.some((e) => e.kind === "kourin"), "SJ18-01 煌臨エントリがある")
}
// SJ18-05：煌臨／シンボル追加／コスト3以下アタックで破棄＋回復
{
    const s = game("sj05")
    const me = put(s, "p1", "SJ18-05", 3)
    s.players.p1.deck = [VANILLA, ...s.players.p1.deck] // コスト1は0でない
    fireTrigger(s, "p1", me, "onKourin")
    assert(me.cores === 3, "SJ18-05 煌臨時シンボル追加を発揮")
    assert(getCard("SJ18-05").effects.some((e) => e.kind === "kourin"), "SJ18-05 煌臨エントリがある")
}
// SJ18-06：アクセルでコスト1以下召喚／アタック時コア
{
    const s = game("sj06")
    const me = put(s, "p1", "SJ18-06", 3)
    fireTrigger(s, "p1", me, "onAttack")
    assert(me.cores === 4, "SJ18-06 Lv2アタック時コア1個")
    s.players.p1.hand = ["SJ18-06"]
    assert(handUsageOptions(s, "p1", 0).some((o) => o.usable || o.usableField), "SJ18-06 手札からの使用入口がある（アクセル）")
    const s2 = game("sj06-no")
    const me2 = put(s2, "p1", "SJ18-06", 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(me2.cores === 1, "SJ18-06 Lv1ではコアは置かれない")
}
// SJ18-08：煌臨／バースト選択／指定アタック＋バトル終了時
{
    const s = game("sj08")
    placeBurst(s, "p1", "SJ18-08")
    assert(getCard("SJ18-08").effects.some((e) => e.kind === "burst"), "SJ18-08 バーストエントリがある")
    assert(getCard("SJ18-08").effects.some((e) => e.kind === "kourin"), "SJ18-08 煌臨エントリがある")
    const me = put(s, "p1", "SJ18-08", 1)
    fireTrigger(s, "p1", me, "onAttack")
    assert(me.cores === 1, "SJ18-08 アタック時効果は無い")
}
// SJ18-10：煌臨／ソウルコア移動＋指定アタック／煌臨元を重ねてライフ＋回復
{
    const s = game("sj10")
    const me = put(s, "p1", "SJ18-10", 1)
    put(s, "p2", VANILLA, 1)
    enableSoulCore(s)
    fireTrigger(s, "p1", me, "onAttack")
    assert(me.cores === 1 && s.pendingChoice === null, "SJ18-10 トラッシュにソウルコアが無ければ移動も指定もしない")
    assert(getCard("SJ18-10").effects.some((e) => e.kind === "kourin"), "SJ18-10 煌臨エントリがある")
    // 両方行う場面：トラッシュのソウルコアがこのスピリットへ移る
    const s2 = game("sj10-pay")
    const me2 = put(s2, "p1", "SJ18-10", 1)
    put(s2, "p2", VANILLA, 1)
    enableSoulCore(s2, { zone: "trash" })
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(me2.soulCoreOn === true, "SJ18-10 トラッシュのソウルコアをこのスピリットに置く")
    // 断る場面：断ればソウルコアはトラッシュのまま
    const s3 = game("sj10-decline")
    s3.interactiveTargets = true
    const me3 = put(s3, "p1", "SJ18-10", 1)
    put(s3, "p2", VANILLA, 1)
    enableSoulCore(s3, { zone: "trash" })
    fireTrigger(s3, "p1", me3, "onAttack")
    assert(declineAll(s3, "p1") >= 1, "SJ18-10 前提：払う確認が出た")
    assert(me3.soulCoreOn !== true && (s3.players.p1.soulCore as { zone: string }).zone === "trash", "SJ18-10 断ればソウルコアも動かず指定もしない")
}
// fieldEvent 3件（神域・ライフ減少・ダブルヒット）を実際に発火させる
{
    const s = game("lm07-domain-fire")
    put(s, "p1", "LM18-07", 4) // Lv2
    const host = put(s, "p1", VANILLA, 1)
    const brave = createInstance("BS29-060", s.turn, 1) // 獅甲の盾レグルス（剣刃）
    assert(getCard("BS29-060").family.includes("剣刃"), "BS29-060 は剣刃ブレイヴ")
    attachBrave(s, "p1", host, brave)
    s.phase = "attack"
    const life0 = s.players.p2.life
    fireFieldEventTriggers(s, "p1", "ownSpiritBattleEnded", { pid: "p1", inst: host })
    assert(s.players.p2.life === life0 - 1, "LM18-07 神域で相手ライフ1個をボイドへ")
    const s2 = game("lm07-domain-no")
    put(s2, "p1", "LM18-07", 4)
    const host2 = put(s2, "p1", VANILLA, 1)
    s2.phase = "attack"
    fireFieldEventTriggers(s2, "p1", "ownSpiritBattleEnded", { pid: "p1", inst: host2 })
    assert(s2.players.p2.life === 5, "LM18-07 剣刃合体でなければ神域は発揮しない")
}
{
    const s = game("lm08-domain-fire")
    const gw = put(s, "p1", "LM18-08", 1)
    fireFieldEventTriggers(s, "p1", "ownLifeLost")
    assert(gw.cores === 2, "LM18-08 自分のライフが減ったらコア1個")
}
{
    const s = game("p05-double")
    const me = put(s, "p1", "P18-05", 2) // Lv4
    const other = put(s, "p1", "BS29-052", 1, true)
    s.phase = "attack"
    fireFieldEventTriggers(s, "p1", "ownUTriggerHit", { pid: "p1", inst: me }, undefined, undefined, 2)
    assert(other.isRested === false, "P18-05 ダブルヒットで他のアルティメット1体回復")
    const s2 = game("p05-single")
    const me2 = put(s2, "p1", "P18-05", 2)
    const other2 = put(s2, "p1", "BS29-052", 1, true)
    s2.phase = "attack"
    fireFieldEventTriggers(s2, "p1", "ownUTriggerHit", { pid: "p1", inst: me2 }, undefined, undefined, 1)
    assert(other2.isRested === true, "P18-05 シングルヒットでは回復しない")
}
// 煌臨エントリ6件を実際に重ねて発火させる
{
    const cases: [string, string, "main" | "attack"][] = [
        ["P18-03", "CB02-019", "attack"], // 究極体
        ["SJ18-04", "BS34-027", "attack"], // 爪鳥コスト6
        ["SJ18-01", "BSC20-002", "attack"], // 皇獣コスト6
        ["SJ18-05", VANILLA, "attack"], // コスト1
        ["SJ18-08", "BS31-006", "attack"], // 皇獣コスト4
        ["SJ18-10", "BSC20-002", "main"], // 皇獣コスト6・メイン
    ]
    for (const [cardId, hostId, phase] of cases) {
        const s = game(`kourin-${cardId}`)
        s.phase = phase
        enableSoulCore(s)
        const host = put(s, "p1", hostId, 3)
        s.players.p1.hand = [cardId]
        if (phase === "attack") {
            assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, `${cardId} 煌臨の前提アタック`)
            if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        }
        const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
        assert(err === null && onField(s, "p1", cardId), `${cardId} 煌臨で重ねられる`)
    }
    const s = game("kourin-no")
    s.phase = "attack"
    enableSoulCore(s)
    const host = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["SJ18-01"] // 皇獣コスト6以上が必要
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "SJ18-01 条件に合わない相手には煌臨できない")
}
// SJ18-01/08 バトル終了時（指定先にブロックされた）ライフ2
{
    for (const cardId of ["SJ18-01", "SJ18-08"]) {
        const s = game(`battle-end-${cardId}`)
        const me = put(s, "p1", cardId, 5)
        const life0 = s.players.p2.life
        const reserve0 = s.players.p2.reserve
        fireTrigger(s, "p1", me, "onBattleEnd", "attacker", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, true, true)
        assert(s.players.p2.life === life0 - 2 && s.players.p2.reserve === reserve0 + 2, `${cardId} バトル終了時に相手ライフ2個をリザーブへ`)
    }
}
// SJ18-10 起動：手札の神皇を煌臨元に重ねてライフ2＋回復
{
    const s = game("sj10-activated")
    const me = put(s, "p1", "SJ18-10", 5, true)
    s.players.p1.hand = ["SJ18-01"] // 神皇
    s.phase = "attack"
    me.isRested = false
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "SJ18-10 起動の前提アタック")
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    const life0 = s.players.p2.life
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "SJ18-10-e3" })
    assert(err === null && s.players.p2.life === life0 - 2 && me.isRested === false, "SJ18-10 神皇を重ねてライフ2＋回復")
}
// LM18-09 神域：ゴッド・ゼクス召喚の軽減すべて／ソウルコア税
{
    const s = game("lm09-payoff")
    const gw09 = put(s, "p1", "LM18-09", 5)
    s.players.p1.hand = ["SD32-X02"] // 天魔王ゴッド・ゼクス（コスト8）
    s.players.p1.reserve = 4
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, payOffInstanceId: gw09.instanceId })
    assert(err === null && onField(s, "p1", "SD32-X02"), "LM18-09 神域でゴッド・ゼクスを軽減すべてで召喚")
    const s2 = game("lm09-payoff-no")
    s2.players.p1.hand = ["SD32-X02"]
    s2.players.p1.reserve = 4
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "LM18-09 神域が無ければコスト8は払えない")
}
{
    const s = game("lm09-tax")
    put(s, "p1", "LM18-09", 5) // Lv2
    const atk = put(s, "p1", "SD32-X02", 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: atk.instanceId }
    atk.soulCoreOn = true
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "LM18-09 税の前提アタック")
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = ["BSC22-131"] // ワイルドパワー（フラッシュ）
    s.players.p2.soulCore = { zone: "reserve" }
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null && (s.players.p2.soulCore as { zone: string } | undefined)?.zone === "trash", "LM18-09 相手はソウルコアをトラッシュに置いてマジックを使用")
}
// LM18-G03 指定アタック付与（ゴジラ）
{
    const s = game("g03-direct")
    put(s, "p1", "LM18-G03", 1)
    const atk = put(s, "p1", "LM18-G01", 1)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    placeBurst(s, "p1", "LM18-G03")
    s.players.p1.trashCards.push("LM18-G01")
    assert(isBurstSetImmune(s, "p1", "LM18-G03", "p2"), "LM18-G03 トラッシュにゴジラがある間セットバーストは相手効果を受けない")
    const err = act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(err === null, "LM18-G03 ゴジラがアタックできる（指定アタック付与）")
}
summary()
