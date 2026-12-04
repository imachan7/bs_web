// smoke パート1206（宣言時の処理に続く BP+：アタックしている間ずっと効く。whileEntry の記録は発生源のエントリが有効な間だけ。2026-12-04 ユーザー確認）
import { assert, bpGainOf, createGame, createInstance, fireTrigger, getCard, giveBp, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { effectiveBp } from "../../shared/rules"

const NEXUS = "BS01-098"
const DENIS = "BS03-088"
const GOLEM = "BS04-068"
const THOR = "BS02-X07"
const MJOLNIR = "BS02-039"
const YUKIMURA = "BS13-024"
const SHEEPLE = "BS02-025"
const AMBROSE = "BS04-063"
const MATTOCK = "BS19-008"
const BRONT = "P13-20"
const ALPHA = "BS22-002"
const RYUMAN = "BS24-010"
const PALMENIO = "P14-22"
const BELUGA = "BS13-060"
const KERBEROD = "CP14-02"
const HANMYOR = "BS23-059"
const JIEG = "BS25-052"
const VANILLA = "BS01-002"
const KOUDOU = "BS10-X06" // 系統：光導（合体条件）
const COST5 = "BS02-023" // コスト5以上（合体条件）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [[NEXUS, "燃えさかる戦場"], [DENIS, "城壊しのデニス"], [GOLEM, "アイアン・ゴレム"], [THOR, "巨神機トール"], [MJOLNIR, "神機ミョルニール"], [YUKIMURA, "武神獣ディアル・ユキムラ"], [SHEEPLE, "シープル"], [AMBROSE, "二刀流のアムブローズ"], [MATTOCK, "デス・マトック"], [BRONT, "ダーク・ブロントライデント"], [ALPHA, "アルファータケラトプス"], [RYUMAN, "リューマン・ブレイド"], [PALMENIO, "重装兵長パルメニオン"], [BELUGA, "トレス・ベルーガ"], [KERBEROD, "ネオ・ケルベロード"], [HANMYOR, "ハンミョール"], [JIEG, "ジークヴルム・ノヴァ・レムナント"], [VANILLA, "ロクケラトプス"]]
    for (const [id, n] of names) assert(getCard(id).name === n || (id === JIEG && getCard(id).type === "ultimate"), `${id} は ${n}`)
    // 旧：BS19-008・P13-20 の BP+ は誘発の中ではなく aura
    assert(getCard(MATTOCK).effects.some((e) => e.kind === "aura") && getCard(BRONT).effects.some((e) => e.kind === "aura"), "BS19-008・P13-20 は BP+ を aura に分けた")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function declare(s: GameState, inst: CardInstance): void {
    s.battle = { attackerInstanceId: inst.instanceId } as never
    fireTrigger(s, "p1", inst, "onAttack")
}
function setCores(s: GameState, inst: CardInstance, n: number): void {
    inst.cores = n
    refreshLevelAsOverrides(s)
}
function combine(s: GameState, host: CardInstance, brave: string): CardInstance {
    const b = createInstance(brave, s.turn, 1)
    s.players.p1.field.combinedBraves.push(b)
    host.braveRefs = [{ slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}
function separate(s: GameState, host: CardInstance, b: CardInstance): void {
    s.players.p1.field.combinedBraves = s.players.p1.field.combinedBraves.filter((x) => x !== b)
    delete host.braveRefs
    refreshLevelAsOverrides(s)
}

console.log("=== 1. BS03-088：払うと付く／払わなければ付かない ===")
{
    const s = game("denis")
    s.players.p1.hand = [NEXUS]
    const me = put(s, "p1", DENIS, 4)
    declare(s, me)
    assert(bpGainOf(s, me) === 5000, "ネクサスを捨てて BP+5000")
    assert(s.players.p1.hand.length === 0, "ネクサスを1枚捨てた")
    const s2 = game("denis-nopay")
    s2.players.p1.hand = [VANILLA]
    const me2 = put(s2, "p1", DENIS, 4)
    declare(s2, me2)
    assert(bpGainOf(s2, me2) === 0, "手札にネクサスが無ければ払えず BP+されない")
}

console.log("=== 2. BS04-068（Lv2 のアタック時）：Lv が下がると止まり、戻ると効く ===")
{
    const s = game("golem")
    s.players.p1.hand = [NEXUS]
    const me = put(s, "p1", GOLEM, 3)
    declare(s, me)
    assert(bpGainOf(s, me) === 4000, "Lv2：BP+4000")
    setCores(s, me, 1)
    assert(bpGainOf(s, me) === 0, "Lv1 に下がると止まる")
    setCores(s, me, 3)
    assert(bpGainOf(s, me) === 4000, "Lv2 に戻ると効く（払い直しはない）")
    s.battle = null
    s.timedEffects = s.timedEffects.filter((r) => r.until !== "battle")
    assert(bpGainOf(s, me) === 0, "バトルが終われば消える")
}

console.log("=== 3. トール：疲労させた側の今の BP に合わせて増減する ===")
{
    const s = game("thor")
    const helper = put(s, "p1", MJOLNIR, 3)
    const me = put(s, "p1", THOR, 1)
    me.isRested = true
    declare(s, me)
    assert(helper.isRested === true, "疲労させたのはミョルニール")
    const bp = effectiveBp(s, "p1", helper)
    assert(bpGainOf(s, me) === bp && bp === 5000, `疲労させたスピリットの BP ぶん +${bp}`)
    giveBp(s, helper, 2000)
    assert(bpGainOf(s, me) === 7000, "疲労させた側の BP が上がるとトールの BP+ も上がる")
}

console.log("=== 4. ユキムラ：同じ形（疲労させた遊精の BP） ===")
{
    const s = game("yuki")
    const helper = put(s, "p1", SHEEPLE, 3)
    const me = put(s, "p1", YUKIMURA, 1)
    me.isRested = true
    declare(s, me)
    assert(helper.isRested === true && bpGainOf(s, me) === 3000, "疲労させたシープルの BP +3000")
    giveBp(s, helper, -1000)
    assert(bpGainOf(s, me) === 2000, "疲労させた側の BP が下がると下がる")
}

console.log("=== 5. BS04-063：数は宣言時の値で固定 ===")
{
    const s = game("ambrose")
    const me = put(s, "p1", AMBROSE, 3)
    s.lastFunsai = { spirits: 2 } as never
    declare(s, me)
    assert(bpGainOf(s, me) === 2000, "破棄したスピリットカード2枚 → +2000")
    s.lastFunsai = { spirits: 0 } as never
    assert(bpGainOf(s, me) === 2000, "後で数が変わっても固定")
    setCores(s, me, 1)
    assert(bpGainOf(s, me) === 0, "Lv1 では止まる")
}

console.log("=== 6. 【連鎖】：前半の BP+ は常時、後半は宣言時に1回 ===")
{
    const s = game("mattock")
    const me = put(s, "p1", MATTOCK, 1)
    s.battle = { attackerInstanceId: me.instanceId } as never
    assert(bpGainOf(s, me) === 5000, "宣言の処理より前から BP+5000（aura）")
    fireTrigger(s, "p1", me, "onAttack")
    assert(bpGainOf(s, me) === 5000, "誘発しても重ならない")
    assert(s.timedEffects.length === 0, "誘発は期間つき効果を残さない")
    const s2 = game("bront")
    const b1 = put(s2, "p1", BRONT, 1)
    s2.battle = { attackerInstanceId: b1.instanceId } as never
    const one = bpGainOf(s2, b1)
    put(s2, "p1", BRONT, 1)
    assert(bpGainOf(s2, b1) === one + 1000, "【連鎖】を持つスピリットの数を数え直す")
}

console.log("=== 7. BS22-002：BP+ が【連鎖】の後半。条件を満たせば以後ずっと（数は数え直す） ===")
{
    const s = game("alpha")
    assert(getCard("BS01-050").colors[0] === "green", "ビートビートルは緑")
    put(s, "p1", "BS01-050", 1) // 緑シンボルを出すためのバニラ
    const me = put(s, "p1", ALPHA, 2)
    declare(s, me)
    const g = bpGainOf(s, me)
    assert(g === 1000, `地竜1体 → +1000（実際 ${g}）`)
    put(s, "p1", MATTOCK, 1)
    assert(bpGainOf(s, me) === 2000, "地竜が増えれば増える")
    setCores(s, me, 1)
    assert(bpGainOf(s, me) === 0, "Lv1 では止まる")
    const s2 = game("alpha-nogreen")
    const me2 = put(s2, "p1", ALPHA, 2)
    declare(s2, me2)
    assert(bpGainOf(s2, me2) === 0, "緑シンボルが無ければ宣言時に条件を満たさず付かない")
}

console.log("=== 8. BS24-010：シンボル追加と BP+ はアタック中ずっと（Lv3） ===")
{
    const s = game("ryuman")
    const me = put(s, "p1", RYUMAN, 5)
    declare(s, me)
    assert(bpGainOf(s, me) === 10000, "赤シンボル追加 → シンボル2つ × 5000")
    setCores(s, me, 3)
    assert(bpGainOf(s, me) === 0, "Lv2 に下がると BP+ もシンボル追加も止まる")
    setCores(s, me, 5)
    assert(bpGainOf(s, me) === 10000, "Lv3 に戻ると効く")
    s.battle = null
    s.timedEffects = s.timedEffects.filter((r) => r.until !== "battle")
    refreshLevelAsOverrides(s)
    assert(bpGainOf(s, me) === 0, "バトルが終われば消える")
}

console.log("=== 9. パルメニオン：この効果で破壊したときだけ（固定） ===")
{
    const s = game("palm")
    put(s, "p2", VANILLA, 1)
    const me = put(s, "p1", PALMENIO, 1)
    declare(s, me)
    assert(s.players.p2.field.spirits.length === 0 && bpGainOf(s, me) === 3000, "破壊したので +3000")
    const s2 = game("palm-none")
    const me2 = put(s2, "p1", PALMENIO, 1)
    declare(s2, me2)
    assert(bpGainOf(s2, me2) === 0, "破壊する相手がいなければ +されない")
}

console.log("=== 10. 合体アタック時：トレス・ベルーガ／ネオ・ケルベロード／ハンミョール ===")
{
    const s = game("beluga")
    const host = put(s, "p1", KOUDOU, 1)
    const b = combine(s, host, BELUGA)
    s.battle = { attackerInstanceId: host.instanceId } as never
    const before = bpGainOf(s, host)
    fireTrigger(s, "p1", host, "onAttack")
    assert(bpGainOf(s, host) === before + 6000, "デッキ6枚を破棄して BP+6000")
    separate(s, host, b)
    assert(bpGainOf(s, host) === 0, "合体が外れたら止まる（ブレイヴの合体時 BP+ も外れる）")

    const s2 = game("kerberod")
    const host2 = put(s2, "p1", COST5, 1)
    const ult = put(s2, "p1", JIEG, 1)
    combine(s2, host2, KERBEROD)
    s2.battle = { attackerInstanceId: host2.instanceId } as never
    const before2 = bpGainOf(s2, host2)
    fireTrigger(s2, "p1", host2, "onAttack")
    assert(bpGainOf(s2, host2) === before2 + effectiveBp(s2, "p1", ult), "指定したアルティメットの BP ぶん")
    giveBp(s2, ult, 3000)
    assert(bpGainOf(s2, host2) === before2 + effectiveBp(s2, "p1", ult), "アルティメットの BP が変われば数え直す")

    const s3 = game("hanmyor")
    const host3 = put(s3, "p1", COST5, 3)
    combine(s3, host3, HANMYOR)
    s3.battle = { attackerInstanceId: host3.instanceId } as never
    const before3 = bpGainOf(s3, host3)
    fireTrigger(s3, "p1", host3, "onAttack")
    const gain3 = bpGainOf(s3, host3) - before3
    assert(gain3 % 3000 === 0, `置いたコア1個につき +3000（実際 +${gain3}）`)
    host3.cores += 2
    refreshLevelAsOverrides(s3)
    assert(bpGainOf(s3, host3) - before3 === gain3, "置いたコアの数は宣言時に固定")
}

console.log("すべてのチェックに合格しました 🎉（part1206）")
